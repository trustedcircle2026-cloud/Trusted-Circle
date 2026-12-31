# Trusted Circle Investment Payment Verification V2

## Scope

V2 replaces only the Investment payment-verification and webhook path.

It intentionally reuses the existing:
- Investor portal and payment review UI.
- Investor login/session and Core Apps Script deployment.
- `InvestmentPayments` sheet and pending payment request creation.
- `InvestmentAccounts` sheet.
- `InvestmentLedger` sheet.
- FD calculator, tenure, payout and existing Razorpay Payment Button integration.

Wallet payment handling and the existing V1 webhook endpoint are unchanged.

## Apps Script

Deploy the updated existing Core Apps Script project from the main branch. No new spreadsheet or database sheet is required.

In Apps Script → Project Settings → Script Properties, add:

- `INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2` = a new random secret (at least 32 random bytes).

This value must match the Lambda environment variable with the same name. Do not reuse the V1 or Wallet internal secret.

The V2 route actions are:
- `investmentPaymentStatusV2`: investor-authenticated read of the existing pending/confirmed payment request.
- `investmentRazorpayWebhookV2`: webhook-only processing authenticated by the V2 internal secret.

The V2 webhook handler writes to the existing Investment payment, account, webhook event and ledger data model. It does not create a second ledger or duplicate investment database.

Deploy a new version of the existing Core Web App after updating `Code.gs` and `InvestmentService.gs`. Set the deployed URL as `CORE_APPS_SCRIPT_URL_V2` in Lambda. It can be the same URL used by the existing Core API.

## AWS Lambda V2

Create a separate Lambda function, for example `trusted-circle-investment-webhook-v2`.

- Runtime: Node.js 20.x or newer.
- Handler: `index.handler`.
- Upload `index.mjs` from this folder (single-file ZIP may contain `index.mjs`).
- Put it behind a new HTTPS API Gateway endpoint.

Environment variables:

| Variable | Value |
|---|---|
| `RAZORPAY_WEBHOOK_SECRET_V2` | New webhook signing secret configured on the new Razorpay webhook |
| `INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2` | Same new secret stored in Apps Script |
| `CORE_APPS_SCRIPT_URL_V2` | Newly deployed existing Core Web App URL |

## Razorpay

Create a separate webhook endpoint using the new API Gateway URL.

Subscribe to:
- `payment.captured`
- `payment.failed`

Generate a new webhook signing secret and set it as `RAZORPAY_WEBHOOK_SECRET_V2` in Lambda.

Start in Test Mode. Inspect a real captured payment webhook and confirm it contains the exact pending request reference at:

`payload.payment.entity.notes.tc_investment_request_id`

The existing static Payment Button integration is retained in this scope. Do not assume a custom prefill field is copied into `payment.entity.notes`. If the real webhook payload does not contain the exact request ID, the handler will refuse to credit the payment and the event will require review. Do not weaken matching to email + amount alone. A dynamic Razorpay Order/Checkout integration would be a separate future change if the Payment Button cannot carry this reference.

## Frontend

The existing Investor portal UI and payment-button flow are retained. The only frontend change routes payment-status polling through `investmentPaymentStatusV2`, which reads the same existing InvestmentPayments record.

No Amplify payment API URL is required for this webhook-only V2 scope.

## Test checklist

- [ ] Existing Investor portal and login work unchanged.
- [ ] Existing payment request is created in `InvestmentPayments`.
- [ ] Razorpay Test Mode payment is completed.
- [ ] V2 webhook signature validates with the new V2 webhook secret.
- [ ] Lambda forwards to the same Core Apps Script URL.
- [ ] Core validates the V2 internal secret.
- [ ] Captured payload contains the exact request ID note.
- [ ] Amount, currency, investor email, payment ID and event ID checks pass.
- [ ] Exactly one account and one confirmed Investment Ledger entry are created.
- [ ] Duplicate webhook delivery does not duplicate ledger credit.
- [ ] Failed payment is not credited.
- [ ] Investor portal V2 status polling displays the confirmed state.
- [ ] Wallet payments and V1 webhook remain unaffected.

Do not enable the new Live Mode webhook until the Test Mode checklist passes.
