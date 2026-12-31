import crypto from "node:crypto";

const json = (statusCode, body) => ({
  statusCode,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": process.env.CORS_ORIGIN_V2 || "https://www.trustedcircle.shop",
    "access-control-allow-methods": "POST,OPTIONS,GET",
    "access-control-allow-headers": "content-type,x-razorpay-signature,x-razorpay-event-id",
  },
  body: JSON.stringify(body),
});

const rawBody = (event) => {
  const body = event?.body ?? "";
  return event?.isBase64Encoded ? Buffer.from(body, "base64") : Buffer.from(body, "utf8");
};
const safeHex = (actual, expected) => {
  if (!/^[a-f0-9]{64}$/i.test(actual || "")) return false;
  const a = Buffer.from(actual, "hex"), b = Buffer.from(expected || "", "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const headersOf = (event) => Object.fromEntries(
  Object.entries(event?.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
);
const pathOf = (event) => String(event?.rawPath || event?.requestContext?.http?.path || event?.path || "/");
const methodOf = (event) => String(event?.requestContext?.http?.method || event?.httpMethod || "GET").toUpperCase();
const parseBody = (event) => {
  try { return JSON.parse(rawBody(event).toString("utf8") || "{}"); }
  catch { throw new Error("Request body must be valid JSON."); }
};
const requiredEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new Error("Payment V2 service is not configured: " + name);
  return value;
};
async function coreCall(action, payload) {
  const url = requiredEnv("CORE_APPS_SCRIPT_URL_V2");
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ action, ...payload }),
    redirect: "follow",
  });
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch { throw new Error("Core V2 returned a non-JSON response."); }
  if (!response.ok || result?.ok === false || result?.success === false) {
    throw new Error(result?.error?.message || result?.message || "Core V2 rejected the request.");
  }
  return result.data ?? result;
}
async function createOrder(event) {
  const input = parseBody(event);
  if (!input.token) return json(401, { ok: false, error: "Investor session token is required." });
  const created = await coreCall("investmentV2CreateRequest", {
    token: String(input.token),
    product: String(input.product || "FD"),
    tenure: Number(input.tenure),
    amount: Number(input.amount),
    payout: String(input.payout || "Quarterly"),
    startDate: String(input.startDate || ""),
  });
  const keyId = requiredEnv("RAZORPAY_KEY_ID_V2");
  const keySecret = requiredEnv("RAZORPAY_KEY_SECRET_V2");
  const auth = Buffer.from(keyId + ":" + keySecret).toString("base64");
  const orderResponse = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { authorization: "Basic " + auth, "content-type": "application/json" },
    body: JSON.stringify({
      amount: Math.round(Number(created.amount) * 100),
      currency: "INR",
      receipt: String(created.requestId).slice(0, 40),
      notes: { tc_investment_request_id: created.requestId, tc_payment_flow: "INVESTMENT_V2" },
    }),
  });
  const order = await orderResponse.json();
  if (!orderResponse.ok || !order.id) {
    console.error("Razorpay V2 order creation failed", { status: orderResponse.status, code: order?.error?.code });
    return json(502, { ok: false, error: "Razorpay could not create the payment order. No payment was started." });
  }
  await coreCall("investmentV2AttachOrder", {
    webhookSecret: requiredEnv("INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2"),
    requestId: created.requestId,
    orderId: order.id,
  });
  const investorPrefill = created.prefill && typeof created.prefill === "object" ? created.prefill : {};
  const prefill = {
    name: String(investorPrefill.name || "").trim(),
    email: String(investorPrefill.email || "").trim(),
    contact: String(investorPrefill.contact || "").trim().replace(/[^0-9+]/g, ""),
  };
  // Razorpay Checkout displays its required email/mobile inputs when a value is absent.
  // Never fabricate customer details; use the verified investor profile where available.
  return json(200, {
    ok: true,
    requestId: created.requestId,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId,
    name: "Trusted Circle",
    description: "Fixed Deposit investment",
    prefill,
  });
}
async function receiveWebhook(event) {
  const secret = requiredEnv("RAZORPAY_WEBHOOK_SECRET_V2");
  const headers = headersOf(event);
  const signature = String(headers["x-razorpay-signature"] || "");
  const body = rawBody(event);
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  if (!safeHex(signature, expected)) return json(401, { ok: false, error: "Invalid Razorpay webhook signature." });
  let payload;
  try { payload = JSON.parse(body.toString("utf8")); }
  catch { return json(400, { ok: false, error: "Invalid webhook JSON." }); }
  const eventName = String(payload?.event || "").toLowerCase();
  if (!["payment.captured", "payment.failed"].includes(eventName)) {
    return json(200, { ok: true, ignored: true, event: eventName });
  }
  const payment = payload?.payload?.payment?.entity || {};
  if (!payment.id || !payment.order_id) return json(400, { ok: false, error: "Payment or order ID missing." });
  const result = await coreCall("investmentV2RazorpayWebhook", {
    webhookSecret: requiredEnv("INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2"),
    eventId: String(headers["x-razorpay-event-id"] || payload?.id || ""),
    event: eventName,
    payment: {
      id: String(payment.id),
      orderId: String(payment.order_id),
      amount: Number(payment.amount || 0),
      currency: String(payment.currency || ""),
      status: String(payment.status || ""),
      email: String(payment.email || ""),
      notes: payment.notes && typeof payment.notes === "object" ? payment.notes : {},
    },
  });
  return json(200, { ok: true, result });
}
export const handler = async (event) => {
  const method = methodOf(event), path = pathOf(event).replace(/\/$/, "") || "/";
  if (method === "OPTIONS") return json(204, {});
  if (method === "GET" && path.endsWith("/health")) {
    return json(200, { ok: true, service: "trusted-circle-investment-payment-v2" });
  }
  try {
    if (method === "POST" && path.endsWith("/orders")) return await createOrder(event);
    if (method === "POST" && (path.endsWith("/webhook") || path.endsWith("/"))) return await receiveWebhook(event);
    return json(404, { ok: false, error: "Route not found." });
  } catch (error) {
    console.error("Investment Payment V2 request failed", String(error?.message || error));
    return json(502, { ok: false, error: String(error?.message || "Payment V2 request failed.") });
  }
};
