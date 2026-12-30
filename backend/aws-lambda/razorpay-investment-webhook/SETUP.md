# Trusted Circle Investment Razorpay webhook setup

This is an isolated Investment payment path. It does not call or modify the Wallet webhook.

## What is committed

- `backend/core/Setup.gs`: adds `InvestmentPayments` and `InvestmentWebhookEvents` sheets.
- `backend/core/InvestmentService.gs`: creates pending requests and credits the Investment Ledger only after strict webhook validation.
- `backend/core/Code.gs`: exposes the investor request action and internal webhook action.
- `backend/aws-lambda/razorpay-investment-webhook/index.mjs`: validates Razorpay's raw-body HMAC signature and forwards events to Core Apps Script.

## Payment Button IDs configured in Core

| Amount (INR) | Button ID |
|---:|---|
| 1,000 | pl_U3CGJEPZ8hyjJu |
| 2,000 | pl_U3E9UYnKxtPVtl |
| 3,000 | pl_UI9HeDdOVJdoYP |
| 4,000 | pl_UI9K2QZSmdYJ6k |
| 5,000 | pl_U3C2KDYnDEMEL9 |

## Important activation condition

A pending request is created with a unique `RequestID`. Automatic credit requires Razorpay's `payment.captured` payload to contain this exact value at:

`payload.payment.entity.notes.tc_investment_request_id`

The Core handler also checks captured status, INR currency, exact amount, matching investor email, event idempotency and payment idempotency. If the request note is missing or any check fails, it does **not** credit holdings; it logs a review-required event.

A static Payment Button ID alone is not a unique per-investment request reference. Razorpay's Payment Button documentation says custom-field values are available in the Transaction Details report; it does not establish that a dynamically entered custom field is copied into `payment.entity.notes`. Therefore do not assume that adding a custom field will satisfy this webhook's `notes.tc_investment_request_id` check. Do not enable checkout or automatic credits until a Test Mode webhook payload proves that the exact request ID appears at `payload.payment.entity.notes.tc_investment_request_id`. If it does not, the safe alternative is a dynamic server-side Order/Payment Link flow, which requires Razorpay API credentials. The webhook signing secret is not an API credential and cannot create Orders or Payment Links. Never match only by email and amount.

## Apps Script setup

1. Open the existing Core Apps Script project (the one deployed at the URL configured as `VITE_CORE_API_URL`).
2. Replace/update the project files with the repository versions of `backend/core/Code.gs`, `backend/core/Setup.gs`, and `backend/core/InvestmentService.gs`. Preserve the other existing Core files.
3. In **Project Settings → Script Properties**, add:
   - `INVESTMENT_RAZORPAY_INTERNAL_SECRET` = a newly generated random secret (at least 32 random bytes). Do not reuse the Wallet internal secret.
   - Keep the existing `CORE_SPREADSHEET_ID` unchanged.
4. Run `setupCore()` once. It adds the two Investment sheets/headers without deleting existing records.
5. Deploy a **new version** of the existing Core Web App. Execute as the project owner; grant access according to the existing Core API deployment policy. Copy the deployed Web App URL for Lambda.
6. Confirm the existing investor API still responds and investor dashboard works.

## AWS Lambda setup

Create a new Lambda function (do not modify the Wallet Lambda):

- Runtime: Node.js 20.x or newer.
- Handler: `index.handler`.
- Code: upload `backend/aws-lambda/razorpay-investment-webhook/index.mjs` (for a single-file ZIP, rename/copy to `index.mjs`; set handler to `index.handler`).
- Environment variables:
  - `RAZORPAY_WEBHOOK_SECRET` = the webhook signing secret configured for this Razorpay webhook endpoint.
  - `INVESTMENT_RAZORPAY_INTERNAL_SECRET` = exactly the Apps Script property above.
  - `CORE_APPS_SCRIPT_URL` = deployed Core Web App URL.
- Put the function behind an HTTPS API Gateway endpoint (port 443) and use the resulting HTTPS URL as the Razorpay webhook URL.
- Do not copy the Wallet Lambda environment variables or point this endpoint at Wallet Apps Script.

## Razorpay setup

1. In the Razorpay Dashboard, create a separate webhook endpoint for Investment, using the Lambda HTTPS URL.
2. Configure the same webhook signing secret in Lambda's `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe to `payment.captured` and `payment.failed`.
4. First use Test Mode. Inspect a delivered `payment.captured` JSON payload and verify that `payment.entity.notes.tc_investment_request_id` equals the pending Core request ID.
5. If the field is absent, **do not switch to Live Mode and do not expect automatic holdings credit**. The current five static Payment Buttons cannot be assumed to transport a dynamically generated request ID. Configure a dynamic order/payment flow that can attach the reference, then test again.
6. Only after test-mode end-to-end success should the endpoint be enabled for Live Mode.

## Investor request API

After Apps Script is deployed, an authenticated investor can create a pending request by POSTing to the Core API:

```json
{
  "action": "investmentCreatePaymentRequest",
  "token": "<investor session token>",
  "product": "FD",
  "tenure": 3,
  "amount": 1000,
  "payout": "Quarterly",
  "startDate": "YYYY-MM-DD"
}
```

The response contains `requestId`, `paymentButtonId`, and the required payment note. The investor portal checkout remains intentionally blocked until the request ID is proven to reach `payment.entity.notes` in a real Test Mode webhook. The planner and backend currently restrict amounts to ₹1,000–₹5,000 because only those five fixed Payment Button IDs are configured. Do not manually mark requests confirmed.

## Verification checklist

- [ ] Core Apps Script deployed with the new version.
- [ ] `setupCore()` completed; both Investment sheets exist in the existing Core spreadsheet.
- [ ] Separate internal secret set in Script Properties and Lambda.
- [ ] Separate Investment Lambda deployed and HTTPS endpoint responds.
- [ ] Razorpay Test Mode webhook signature validates.
- [ ] Test payment includes the exact request note.
- [ ] Exactly one confirmed Investment Ledger entry is created for the matching request.
- [ ] Re-delivering the same event does not create another ledger entry.
- [ ] Missing note, wrong email, wrong amount, wrong currency and failed payment never credit holdings.
- [ ] Wallet test payment still follows only the existing Wallet webhook and Wallet ledger.

**Production status:** code committed to GitHub, but Apps Script, Lambda, Razorpay Dashboard and frontend checkout are not deployed/configured by this repository commit.