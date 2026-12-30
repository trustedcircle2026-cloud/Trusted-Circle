# Trusted Circle Core — Stage 1 backend

This folder is the standalone Apps Script backend source for the Core executive workspace.

## What this backend does

- Creates a dedicated Core spreadsheet schema, separate from the Shopping/ERP operational spreadsheet.
- Uses the existing Trusted Circle Admin API to verify the existing Admin email/password. Do not copy the Admin password into this project.
- Requires the existing Admin password plus a one-time email verification code before issuing a separate Core session.
- Stores only a SHA-256 hash of each Core session token.
- Restricts sign-in to the configured Super Owner email.
- Applies a five-failed-attempt / 15-minute sign-in throttle.
- Seeds the initial business registry and owner permissions.
- Provides Core dashboard, registry, audit, session and health API actions.

## 1. Create the Core spreadsheet

Create a new Google Sheet named **Trusted Circle Core Database**. Copy its spreadsheet ID from its URL.

## 2. Create a standalone Apps Script project

1. Open https://script.google.com/.
2. Create a new standalone project named **Trusted Circle Core API**.
3. Add every .gs file from this folder to the same Apps Script project.
4. In Project Settings → Script Properties, add:

| Property | Value |
|---|---|
| CORE_SPREADSHEET_ID | ID of the new Core spreadsheet |
| CORE_AUTH_API_URL | Existing Trusted Circle Admin Apps Script Web App URL ending in /exec |
| CORE_OWNER_EMAIL | The same administrator email already configured in the Admin backend |
| CORE_SESSION_TTL_SECONDS | 3600 |

The existing Admin API URL is the API_BASE value in src/api.js. Do not put the Admin password in Core Script Properties.

## 3. Initialize the Core database

1. In the Apps Script editor, select and run setupCore.
2. Approve the requested Google Sheets permissions.
3. Confirm that the Core spreadsheet contains these tabs:

- CoreUsers
- CoreSessions
- CoreLoginChallenges
- BusinessRegistry
- IntegrationRegistry
- CorePermissions
- CoreAuditLogs
- CoreApprovals
- CoreApprovalHistory
- CoreSyncLogs
- CoreFinancialSnapshots
- CoreNotifications
- CoreSettings

The setup seeds seven business areas and marks their connectors NOT_CONFIGURED. It does not invent financial balances or claim that external systems are connected.

## 4. Deploy the Core API

1. Select Deploy → New deployment → Web app.
2. Execute as Me.
3. Set access to Anyone so the public web-app endpoint can receive the login request. Access to data is still gated by the existing Admin credential verification and the Core owner session.
4. Deploy and copy the Web App URL ending in /exec.

The first sign-in request validates the existing Admin password and emails a six-digit code to the configured Super Owner address. The browser then submits that code to coreVerifyOtp. The code expires after five minutes and allows up to five attempts. Authorize the Mail service when prompted during the first OTP send. The endpoint supports POST JSON actions: coreLogin, coreVerifyOtp, coreMe, coreDashboard, coreRegistry, coreRecordAudit, and coreLogout. GET ?action=health returns a non-sensitive health response.

## 5. Connect the Core frontend

In the GitHub repository settings:

1. Open Settings → Secrets and variables → Actions → Variables.
2. Add repository variable VITE_CORE_API_URL with the deployed Core Web App URL.
3. Push any small follow-up commit or manually run the Deploy Trusted Circle to GitHub Pages workflow.

The deployment workflow injects this public endpoint URL at build time. It is not a password or secret. If the variable is empty, the frontend temporarily uses the existing Admin API login/session route without the Core email OTP step. Once configured, it uses the dedicated Core backend, Admin-password verification, email OTP second factor and Core-owned sessions.

## Security and operational notes

- Never commit spreadsheet IDs, credentials, API keys, or session tokens.
- The Core backend calls the existing Admin API server-to-server for password verification. The delegated Admin session token remains server-side and is not sent to the browser; Core issues its own browser session. The delegated Admin session expires under the existing Admin session policy. Core additionally requires an email OTP second factor.
- Keep the Core spreadsheet restricted to the Super Owner and trusted maintainers. Apps Script web-app access does not grant spreadsheet access.
- Core audit logs are append-only through this application, but Google Sheets is not tamper-proof immutable storage. Use a dedicated audit datastore if regulatory-grade immutability is required.
- This stage provisions registry and management foundations only. Business connectors, financial synchronization, approval execution and source-system write operations are later stages.
- After changing Apps Script code, deploy a new version of the Core Web App.

## Stage 2 management functions added

The current Core source now includes authenticated management endpoints:

- `coreSetupChecklist`: reports which Core prerequisites and connector setup steps remain pending.
- `coreUpdateBusiness`: updates business registry metadata and records an audit event.
- `coreReviewApproval`: records an owner approval/rejection decision with a mandatory reason and approval-history/audit entries. This is a governance decision only; it does **not** execute the underlying payment, wallet or source-system action.
- `coreMarkNotificationRead`: marks a Core notification as read and records an audit event.
- `coreRegistry`: supports business, integration, approval, financial snapshot, audit, sync log, notification and permission registries.

### Apply the backend update

If a Core Apps Script deployment already exists, copy the updated `.gs` files from this folder into that Apps Script project, save, then Deploy → Manage deployments → Edit → New version → Deploy. Keep the same Web App URL if editing the existing deployment. The frontend cannot use these new actions until the updated Apps Script version is deployed.

### Connector activation boundary

The configuration checklist can show pending prerequisites, but it does not magically connect the seven source applications. Each connector needs its own verified source API contract, authentication method, read/write permissions, field mapping, idempotency strategy, timeout/retry policy and test evidence. Until that adapter is built and tested, its status must remain `NOT_CONFIGURED` and Core must not display fabricated balances or execute external transactions.


## Shopping connector — first integration

The first source adapter is read-only and reuses the existing Shopping Admin API. On successful Core owner login, the Core backend validates the Admin credentials and issues an existing Admin session. The short-lived delegated token is held only in Apps Script Script Cache (not in the browser or Core spreadsheet), keyed to the Core session. It is discarded on Core logout or cache expiry. If the cache entry expires early, the owner must sign in again.

The new `coreShoppingSnapshot` action calls the Shopping `adminDashboard` endpoint server-to-server and returns only aggregate metrics and a restricted recent-order summary. Customer contact details, voucher codes/PINs and raw payment identifiers are not returned to the Core browser. Successful source reads update the Shopping integration health timestamps.

### Required Apps Script update for Shopping connector

After pulling the latest repository changes, update these files in the existing **Trusted Circle Core API** Apps Script project:

- `AuthService.gs`
- `CoreService.gs`
- `Code.gs`

Save, then Deploy → Manage deployments → Edit the active Web App → select **New version** → Deploy. Keep the existing `/exec` URL. The Shopping connector is not available in the current deployed version until this code update is published.

After redeploying, sign out of Core and sign in again so a fresh delegated Admin session is cached. Open Business Management → select Shopping & Gift Vouchers. A successful live snapshot marks the connector HEALTHY.

This first connector is read-only. No orders, payments, vouchers, cashback or wallet balances can be modified through this adapter. Money Wallet and Cashback Wallet will be added as separate read-only adapters and tested before any write workflow is enabled.


## Shopping Core administration workspace

The standalone owner-only Shopping administration UI is built at `/Core/Shoppingcore.html`. It uses horizontal header menus and dropdown submenus and reads the Shopping source database through the Core API. The UI includes Commerce, Customers, Catalogue, Wallets, Security & Activity, record detail popups, filters, CSV export, work queue actions, product/customer editing where the existing Admin API permits it, payment verification and voucher fulfilment.

### Additional source Apps Script update required

The Shopping source project must also receive the latest `backend/apps-script/AdminService.gs` file so the Admin table registry includes Money Wallet, Money Wallet Transactions, Money Wallet Actions and Email Queue tables. Import that file into the existing Shopping Apps Script project, save, then deploy a **New version** of the Shopping Web App. Keep the existing Shopping `/exec` URL.

The Core Apps Script project must be updated with the latest `AuthService.gs`, `CoreService.gs` and `Code.gs`, then redeployed as a new version. No Script Properties or spreadsheet IDs need to change.

The Core API filters authentication hashes, OTP hashes, passwords, voucher codes/PINs and similar secrets from browser responses. Permanent customer deletion is intentionally blocked in this first Core workspace. Sensitive and irreversible actions should remain behind dedicated audited workflows.


## Money Wallet connector (Stage 1 integration)

The Money Wallet workspace now has a read-only live data connector. It retrieves wallet balances, transactions, payment-link stock, admin actions, sessions and audit history from the independent Wallet Apps Script. It does not write to the Wallet ledger or approve payments.

1. Update the existing Wallet Apps Script with the latest `backend/wallet-app-script/Code.gs` and deploy a new version. Do not reset the Wallet spreadsheet.
2. In the Core Apps Script project's Script Properties, add:
   - `CORE_WALLET_API_URL`: the currently active Wallet Web App `/exec` URL from Apps Script → Deploy → Manage deployments.
   - `CORE_WALLET_ADMIN_KEY`: the exact `WALLET_ADMIN_KEY` value already stored in the Wallet Apps Script properties.
3. Save the Core project, authorise UrlFetchApp if prompted, and deploy a new Core Web App version.
4. Sign out and back in to Core, then open Money Wallet and refresh.

The Wallet key remains in Apps Script Script Properties and is only used by the Core server-side proxy. Never add it to GitHub or browser code. The connector's read-only action is `coreAdminRead`, with an explicit dataset allowlist and sensitive token/OTP fields removed.

**Important:** The source repository has historically listed two different Wallet Web App URLs. Use the active URL shown in the Wallet Apps Script deployment manager, not an old README or source default.


## Trusted Circle Invest — investor portal and KYC foundation

The Investment module uses the **same Core spreadsheet** configured by `CORE_SPREADSHEET_ID` and the same Core Apps Script Web App. It adds these sheets when `setupCore()` is run:

- `Investors` — investor profile, masked identity/bank references, KYC status and agreement acknowledgement.
- `InvestorOtpChallenges` — hashed, expiring email OTP challenges.
- `InvestorSessions` — hashed investor session tokens and expiry.
- `InvestmentLedger` — investor-wise confirmed ledger entries (schema only; no public write route).
- `InvestmentRequests` — future investor requests (schema only).

### Deployment and authorization

1. Copy the latest `backend/core/*.gs` files into the existing Core Apps Script project, including `InvestmentService.gs`.
2. Confirm `CORE_SPREADSHEET_ID` points to the existing Core database spreadsheet.
3. Run `setupCore()` once. It adds missing sheets and columns without clearing existing records.
4. Deploy a **new version** of the Core Apps Script Web App, execute as the owner account, and retain the existing web app URL.
5. Authorize the requested Google Sheets, Drive and Mail scopes when prompted. The first investor registration creates a private Drive folder named `Trusted Circle Invest - Private KYC` and stores its ID in `INVESTOR_KYC_FOLDER_ID`. Do not make this folder public.
6. Confirm the frontend build environment variable `VITE_CORE_API_URL` is the active Core Apps Script `/exec` URL. The investor portal and admin dashboard use this same endpoint.
7. Open `/Investor.html` for investor registration/login and `/Core/Investmentcore.html` for owner administration.

### Current capabilities and safeguards

- Email OTP registration and login; OTP expiry and attempt limits.
- KYC submission with photo, PAN and Aadhaar image/PDF files (2.5 MB maximum each).
- KYC files are stored in the private Drive folder; the Sheet stores file IDs and only the last four characters of PAN, Aadhaar and bank account number.
- Investor sessions are stored as token hashes with expiry.
- Owner-only investor directory, KYC review and audit records.
- Investor dashboard reads confirmed entries from `InvestmentLedger`.

### Not enabled yet

No Razorpay investment order, payment webhook credit, income posting, investment withdrawal, sale/exit or return calculation is enabled. The existing Money Wallet Razorpay webhook must not credit an investment ledger. Investment-specific order references, payment purpose validation, webhook idempotency and accounting rules must be designed and tested separately after the investment product terms are approved.

The agreement acknowledgement currently records the investor's typed legal name, consent, timestamp and agreement version. It is not represented as a legally certified electronic signature.
