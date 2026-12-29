# Trusted Circle Wallet Services

## Production configuration

**Wallet Google Sheet**

Spreadsheet ID:
`1Q5-xDelfCBiYldQAnToDTuQRy4c_rZlHoDvtsaP1mNI`

**Wallet Apps Script Web App**

`https://script.google.com/macros/s/AKfycbwQ11gxZCWCwT0_MGmBErUKmqdNVBUToVMo7IZ2nt2wtzUK2tyT4iHNf4Q2L8ZcLXwC/exec`

The Wallet system is completely independent from Shopping.

## Script Properties

Set in the Wallet Apps Script project:

- `SPREADSHEET_ID` = `1Q5-xDelfCBiYldQAnToDTuQRy4c_rZlHoDvtsaP1mNI`
- `ADMIN_EMAIL` = `trustedcircle2026@gmail.com`
- `WALLET_ADMIN_KEY` = private admin key

Never put `WALLET_ADMIN_KEY` in GitHub or frontend code.

## First-time setup

1. Paste the latest `backend/wallet-app-script/Code.gs` into the Wallet Apps Script project.
2. Save.
3. Set the three Script Properties.
4. Run `setupBackend()` manually once.
5. Confirm these tabs exist:
   - WalletUsers
   - WalletOTP
   - WalletSessions
   - Wallets
   - WalletTransactions
   - WalletPaymentLinks
   - WalletAdminActions
   - WalletAuditLogs
6. Deploy a new Web App version using the same deployment URL.
7. Test:
   `?action=health`

## Customer flow

1. Shopping home → Wallet Services.
2. Wallet email login.
3. OTP sent by Wallet Apps Script.
4. OTP verification creates an independent Wallet session.
5. Wallet Home loads balance and transactions.
6. Add Money offers ₹500 / ₹1,000 / ₹1,500 / ₹2,000.
7. Backend reserves a matching WalletPaymentLinks record for 15 minutes.
8. Payment link opens separately.
9. Wallet Home polls the transaction status.
10. Admin email provides Received / Not Received / Rejected.
11. Received consumes the payment link and credits the wallet.
12. Not Received releases the link and allows Retry.
13. Rejected releases the link and requires a new Add Money transaction.
14. Withdraw reserves the amount and sends an admin approval/rejection email.
15. Wallet Orders shows the full transaction ledger.
16. Download exports the visible transaction ledger as CSV.

## Wallet payment-link stock

Supported denominations:

- ₹500
- ₹1,000
- ₹1,500
- ₹2,000

Lifecycle:

`AVAILABLE → RESERVED → USED`

`AVAILABLE → RESERVED → AVAILABLE` on Not Received or reservation expiry.

`AVAILABLE → REMOVED` for unused links removed by Wallet Admin.

Admin page:

`WalletAdminaddlink.html`

The page supports:
- single link
- bulk links
- stock summary
- available/reserved/used/removed status
- remove available link

## Frontend

Wallet Services route:

`#/wallet-services`

Wallet session key:

`tc_wallet_session`

Frontend API client:

`src/wallet-services-api.js`

Wallet UI:

`src/pages/WalletServicesPage.jsx`

The existing Shopping Cashback Wallet page is not reused or overwritten.


## Trusted Circle Core — read-only Wallet connector

The Core owner workspace can read live wallet balances, wallet transactions, payment-link stock, admin action records, user sessions and audit history through a server-to-server bridge.

### Activate the bridge

1. Copy the latest `backend/wallet-app-script/Code.gs` from this repository into the existing Wallet Apps Script project.
2. **Do not run `resetWalletBackend()`**. This integration is non-destructive and does not require resetting the Wallet database.
3. Save and deploy the existing Wallet Web App as a **new version**, keeping its current deployment URL and access settings.
4. Confirm the Wallet endpoint health check responds with `status:"ok"`.

The new `coreAdminRead` action is protected by the existing `WALLET_ADMIN_KEY` and only permits the named read-only Wallet datasets. Token hashes and OTP/password fields are excluded from its response.

### Configure the Core Apps Script project

In the **Trusted Circle Core API** Apps Script project, open Project Settings → Script Properties and add:

- `CORE_WALLET_API_URL` = the active Wallet Apps Script Web App `/exec` URL
- `CORE_WALLET_ADMIN_KEY` = the exact existing `WALLET_ADMIN_KEY` value from the Wallet Apps Script project

The key must be copied directly between the two Apps Script property stores. Do not put it in GitHub, frontend environment variables, HTML, or browser storage.

Save the Core project and deploy a **new Web App version**. The Core Apps Script owner must authorise external requests (UrlFetchApp) when prompted.

### Core data views

- Wallet balances: `Wallets`
- Transactions, deposits and withdrawals: `WalletTransactions`
- Payment-link stock: `WalletPaymentLinks`
- Admin email action records: `WalletAdminActions`
- Audit history: `WalletAuditLogs`
- Session overview: `WalletSessions`

The Core integration is read-only. Payment verification, wallet credits, withdrawals, payment-link creation/removal and other financial mutations remain controlled by the existing Wallet backend. Core reads the latest 1,000 records per dataset and records each read in Core's own audit log.

### URL verification note

The repository has historically contained more than one Wallet Web App URL in its documentation/source defaults. Use the URL shown under Apps Script → Deploy → Manage deployments for the currently active Wallet Web App; do not assume a URL from an old source constant.
