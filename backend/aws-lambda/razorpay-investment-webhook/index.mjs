import crypto from "node:crypto";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});

function rawRequestBody(event) {
  const body = event?.body ?? "";
  return event?.isBase64Encoded
    ? Buffer.from(body, "base64")
    : Buffer.from(body, "utf8");
}

function safeEqualHex(actual, expected) {
  if (!/^[a-f0-9]{64}$/i.test(actual || "")) return false;
  const a = Buffer.from(actual, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Dedicated Investment webhook. Never forwards events to Wallet.
 *
 * Required environment:
 * RAZORPAY_WEBHOOK_SECRET
 * INVESTMENT_RAZORPAY_INTERNAL_SECRET
 * CORE_APPS_SCRIPT_URL
 */
export const handler = async (event) => {
  const razorpaySecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const internalSecret = process.env.INVESTMENT_RAZORPAY_INTERNAL_SECRET;
  const appsScriptUrl = process.env.CORE_APPS_SCRIPT_URL;

  if (!razorpaySecret || !internalSecret || !appsScriptUrl) {
    console.error("Missing Investment webhook environment configuration.");
    return json(500, { ok: false, error: "Investment webhook is not configured." });
  }

  const rawBody = rawRequestBody(event);
  const headers = Object.fromEntries(
    Object.entries(event?.headers || {}).map(([key, value]) => [key.toLowerCase(), value])
  );
  const suppliedSignature = String(headers["x-razorpay-signature"] || "");
  const expectedSignature = crypto
    .createHmac("sha256", razorpaySecret)
    .update(rawBody)
    .digest("hex");

  if (!safeEqualHex(suppliedSignature, expectedSignature)) {
    return json(401, { ok: false, error: "Invalid webhook signature." });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return json(400, { ok: false, error: "Invalid JSON payload." });
  }

  const eventName = String(payload?.event || "").toLowerCase();
  if (!["payment.captured", "payment.failed"].includes(eventName)) {
    return json(200, { ok: true, ignored: true, event: eventName });
  }

  const payment = payload?.payload?.payment?.entity || {};
  if (!payment.id) return json(400, { ok: false, error: "Payment ID missing." });

  const request = {
    action: "investmentRazorpayWebhook",
    webhookSecret: internalSecret,
    eventId: String(headers["x-razorpay-event-id"] || payload?.id || ""),
    event: eventName,
    payment: {
      id: String(payment.id),
      orderId: String(payment.order_id || ""),
      email: String(payment.email || ""),
      contact: String(payment.contact || ""),
      amount: Number(payment.amount || 0),
      currency: String(payment.currency || ""),
      status: String(payment.status || ""),
      createdAt: Number(payment.created_at || 0),
      notes: payment.notes && typeof payment.notes === "object" ? payment.notes : {},
    },
  };

  try {
    const response = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      redirect: "follow",
    });
    const responseText = await response.text();
    let result;
    try { result = JSON.parse(responseText); }
    catch { throw new Error("Core Apps Script returned a non-JSON response."); }

    if (!response.ok || result?.ok === false || result?.success === false) {
      console.error("Core Investment webhook processing failed.", {
        status: response.status,
        result,
      });
      return json(502, { ok: false, error: "Investment webhook processing failed." });
    }
    return json(200, { ok: true, result: result.data || result });
  } catch (error) {
    console.error("Investment webhook forwarding failed.", String(error?.message || error));
    return json(502, { ok: false, error: "Could not update Investment records." });
  }
};
