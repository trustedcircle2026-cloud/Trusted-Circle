/** Trusted Circle Core backend configuration.
 * Configure all values in Apps Script > Project Settings > Script Properties.
 * Never place spreadsheet IDs, passwords, or API secrets in source control.
 */
var CORE_CONFIG = Object.freeze({
  APP_NAME: 'Trusted Circle Core',
  VERSION: '1.0.0',
  TIMEZONE: 'Asia/Kolkata',
  SESSION_TTL_SECONDS: 3600,
  OWNER_EMAIL: 'trustedcircle2026@gmail.com',
  PROPERTIES: {
    SPREADSHEET_ID: 'CORE_SPREADSHEET_ID',
    AUTH_API_URL: 'CORE_AUTH_API_URL',
    OWNER_EMAIL: 'CORE_OWNER_EMAIL',
    SESSION_TTL: 'CORE_SESSION_TTL_SECONDS'
  },
  SHEETS: {
    USERS: 'CoreUsers',
    SESSIONS: 'CoreSessions',
    BUSINESSES: 'BusinessRegistry',
    INTEGRATIONS: 'IntegrationRegistry',
    PERMISSIONS: 'CorePermissions',
    AUDIT: 'CoreAuditLogs',
    APPROVALS: 'CoreApprovals',
    APPROVAL_HISTORY: 'CoreApprovalHistory',
    SYNC_LOGS: 'CoreSyncLogs',
    FINANCIAL_SNAPSHOTS: 'CoreFinancialSnapshots',
    NOTIFICATIONS: 'CoreNotifications',
    SETTINGS: 'CoreSettings'
  }
});

function coreProperties_() { return PropertiesService.getScriptProperties(); }
function coreSpreadsheet_() {
  var id = coreProperties_().getProperty(CORE_CONFIG.PROPERTIES.SPREADSHEET_ID);
  if (!id) throw new Error('Set CORE_SPREADSHEET_ID in Script Properties.');
  return SpreadsheetApp.openById(id);
}
function coreOwnerEmail_() {
  return String(coreProperties_().getProperty(CORE_CONFIG.PROPERTIES.OWNER_EMAIL) || CORE_CONFIG.OWNER_EMAIL).trim().toLowerCase();
}
function coreAuthApiUrl_() {
  var url = String(coreProperties_().getProperty(CORE_CONFIG.PROPERTIES.AUTH_API_URL) || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)) {
    throw new Error('Set CORE_AUTH_API_URL to the existing Trusted Circle Admin Apps Script Web App /exec URL.');
  }
  return url;
}
function coreSessionTtl_() {
  var value = Number(coreProperties_().getProperty(CORE_CONFIG.PROPERTIES.SESSION_TTL) || CORE_CONFIG.SESSION_TTL_SECONDS);
  return value > 0 ? Math.min(value, 86400) : CORE_CONFIG.SESSION_TTL_SECONDS;
}
