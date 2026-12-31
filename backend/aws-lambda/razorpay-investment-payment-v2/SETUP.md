# Trusted Circle Investment Payment V2 — isolated setup

V2 is a separate payment path. It does not change the existing V1 Lambda, V1 webhook, Wallet payment flow, or existing V1 secrets. Do not point V1 Razorpay buttons at this endpoint.

## V2 flow

1. Investor portal sends an authenticated FD request to the V2 Lambda `POST /orders`.
2. Lambda asks Core Apps Script to validate the investor session/KYC and create a pending `InvestmentPaymentsV2` record.
3. Lambda creates a Razorpay Order using the server-side Razorpay API key and secret. The order carries the unique Trusted Circle request ID in its notes.
4. Lambda attaches the Razorpay order ID to the V2 request in Core.
5. The portal opens Razorpay Checkout using the returned `keyId` and `order_id`.
6. Razorpay sends `payment.captured` or `payment.failed` to the separate V2 webhook endpoint.
7. Lambda validates the raw-body HMAC using the V2 webhook secret and forwards the event to Core using the separate V2 internal secret.
8. Core matches by the stored Razorpay Order ID, validates exact amount/currency/investor email, enforces event/payment idempotency, then creates the V2 account and confirmed Investment Ledger entry. A V2 account is never created from the browser success callback.

## New Core Apps Script files/actions

Add `backend/core/InvestmentPaymentV2.gs` to the existing Core Apps Script project. Update `Code.gs` and `Setup.gs` from this branch. Run `setupCore()` once; it creates only these new sheets (it does not delete existing data):

- `InvestmentPaymentsV2`
- `InvestmentWebhookEventsV2`
- `InvestmentAccountsV2`

Add this Script Property (do not reuse the V1 secret):

- `INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2` = a newly generated random secret with at least 32 random bytes.

Deploy a new version of the existing Core Web App after adding the files. Keep its existing spreadsheet ID and existing V1 properties unchanged. Copy the deployed Core Web App URL for the Lambda environment variable below.

## New AWS Lambda

Create a new Lambda function, for example `trusted-circle-investment-payment-v2`:

- Runtime: Node.js 20.x or newer
- Handler: `index.handler`
- Code: upload this folder's `index.mjs` as the Lambda source (for a ZIP deployment, put `index.mjs` at the ZIP root)
- Create a separate API Gateway HTTP API with routes:
  - `POST /orders` → Lambda integration
  - `POST /webhook` → same Lambda integration
  - `GET /health` → same Lambda integration
  - `OPTIONS /{proxy+}` → same Lambda integration (or configure API Gateway CORS)
- Set API Gateway payload format version 2.0.

Set these Lambda environment variables:

| Variable | Value |
|---|---|
| `RAZORPAY_KEY_ID_V2` | Razorpay Live/Test API Key ID for the environment being tested |
| `RAZORPAY_KEY_SECRET_V2` | Matching Razorpay API Key Secret |
| `RAZORPAY_WEBHOOK_SECRET_V2` | New webhook signing secret created for the V2 webhook endpoint |
| `INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2` | Exact same new secret stored in Core Script Properties |
| `CORE_APPS_SCRIPT_URL_V2` | Newly deployed Core Apps Script Web App URL |
| `CORS_ORIGIN_V2` | `https://www.trustedcircle.shop` |

Keep the API Key Secret and webhook secret only in AWS Lambda environment configuration / secret storage. Never place them in GitHub, frontend variables, screenshots, or browser code. The API Key ID is returned to the browser for Razorpay Checkout; it is not the API Key Secret. V2 Checkout pre-fills the investor's registered email and mobile number. If either value is missing, Razorpay Checkout asks the investor to enter it before proceeding. The investor can review the details in Checkout; the captured payer email is checked against the registered investor email before ledger credit.

## New Razorpay webhook

In the Razorpay Dashboard, create a separate webhook using the V2 API Gateway `POST /webhook` URL. Set a newly generated webhook secret and subscribe to:

- `payment.captured`
- `payment.failed`

The webhook secret configured in Razorpay must exactly match `RAZORPAY_WEBHOOK_SECRET_V2`. Do not reuse the V1 webhook secret. Keep the endpoint in Test Mode for validation first.

## Frontend configuration still required

The investor frontend must call the V2 `POST /orders` endpoint and use Razorpay Checkout with the returned `order_id`. Configure the Amplify build environment variable:

- `VITE_INVESTMENT_PAYMENT_API_URL_V2` = the new API Gateway base URL (without `/orders`)

Then deploy the frontend V2 integration. Until this environment variable and the frontend Checkout code are configured, the existing Investor page continues to use V1 and must not be considered migrated.

## Security and acceptance tests

- A valid investor session and verified KYC are required to create a request.
- Only FD is accepted by the current quote service.
- Captured amount must exactly equal the request amount (Razorpay paise to INR conversion).
- Currency must be INR; payer email must match the investor account.
- Webhook must be HMAC-valid; order ID must match the saved V2 request.
- Duplicate webhook event IDs and reused payment IDs must not create duplicate accounts/ledger rows.
- Browser callbacks never credit an account.
- Failed, missing, mismatched or unverified payments never create an Investment Account.
- Wallet and V1 investment webhook paths remain unchanged.

## Deployment status

This branch contains the V2 Lambda and Core Apps Script V2 implementation. It is not live until the new Core Apps Script version, Lambda, API Gateway routes, Razorpay webhook, secrets and frontend environment variable are configured and tested. Do not merge to the production branch or switch the investor portal until Test Mode end-to-end tests pass.
