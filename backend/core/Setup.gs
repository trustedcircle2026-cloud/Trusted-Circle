/** Run setupCore() once after setting CORE_SPREADSHEET_ID. */
var CORE_HEADERS = {};
CORE_HEADERS[CORE_CONFIG.SHEETS.USERS] = ['CoreUserID','Email','DisplayName','Role','Status','CreatedAt','LastLoginAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.SESSIONS] = ['SessionID','CoreUserID','TokenHash','ExpiresAt','CreatedAt','LastSeenAt','RevokedAt','Status'];
CORE_HEADERS.CoreLoginChallenges = ['ChallengeID','Email','DisplayName','OTPHash','ExpiresAt','Attempts','Status','CreatedAt','UsedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.BUSINESSES] = ['BusinessID','BusinessName','BusinessType','Status','Owner','Notes','CreatedAt','UpdatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.INTEGRATIONS] = ['IntegrationID','BusinessID','IntegrationName','EndpointReference','AuthMode','Status','LastHealthCheckAt','LastSyncAt','LastError','CreatedAt','UpdatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.PERMISSIONS] = ['PermissionID','Role','Resource','Action','Allowed','UpdatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.AUDIT] = ['AuditID','ActorEmail','ActorRole','Action','EntityType','EntityID','Source','Result','MetadataJSON','CreatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.APPROVALS] = ['ApprovalID','ActionType','BusinessID','SourceRecordID','Amount','Currency','Summary','RiskLevel','Status','RequestedBy','RequestedAt','ExpiresAt','ExecutedAt','ExecutionReference'];
CORE_HEADERS[CORE_CONFIG.SHEETS.APPROVAL_HISTORY] = ['HistoryID','ApprovalID','Decision','DecisionBy','Reason','CreatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.SYNC_LOGS] = ['SyncID','BusinessID','IntegrationID','StartedAt','CompletedAt','Result','RecordsRead','RecordsWritten','ErrorMessage'];
CORE_HEADERS[CORE_CONFIG.SHEETS.FINANCIAL_SNAPSHOTS] = ['SnapshotID','BusinessID','PeriodStart','PeriodEnd','Currency','Category','Amount','SourceRecordRefsJSON','ReconciliationStatus','SourceUpdatedAt','SyncedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.NOTIFICATIONS] = ['NotificationID','Priority','Title','Message','BusinessID','RelatedRecordID','ReadAt','CreatedAt'];
CORE_HEADERS[CORE_CONFIG.SHEETS.SETTINGS] = ['SettingKey','SettingValue','Description','UpdatedAt'];


// Trusted Circle Invest: investor records and private portal security.
CORE_HEADERS.Investors = ['InvestorID','FullName','Mobile','Email','PANLast4','AadhaarLast4','BankName','BankAccountLast4','IFSC','UPIId','PhotoFileId','PANFileId','AadhaarFileId','AddressProofFileId','KYCStatus','AgreementVersion','AgreementAcceptedAt','AgreementName','Status','CreatedAt','UpdatedAt'];
CORE_HEADERS.InvestorOtpChallenges = ['ChallengeID','Email','Purpose','OTPHash','ExpiresAt','Attempts','Status','CreatedAt','UsedAt','InvestorID','TargetValue'];
CORE_HEADERS.InvestorSessions = ['SessionID','InvestorID','TokenHash','ExpiresAt','CreatedAt','LastSeenAt','Status'];
CORE_HEADERS.InvestmentLedger = ['LedgerID','InvestorID','EntryType','ProductType','Amount','Currency','Status','Reference','Description','EffectiveAt','CreatedAt','CreatedBy'];
CORE_HEADERS.InvestmentRequests = ['RequestID','InvestorID','RequestType','Amount','Status','Notes','CreatedAt','UpdatedAt'];
CORE_HEADERS.InvestmentPayments = ['RequestID','InvestorID','ProductType','TenureMonths','PayoutFrequency','Amount','Currency','PaymentButtonID','PaymentID','EventID','Status','InvestorEmail','InvestorMobile','CreatedAt','UpdatedAt','FailureReason'];
CORE_HEADERS.InvestmentWebhookEvents = ['EventID','PaymentID','EventName','RequestID','ProcessingStatus','PayloadJSON','CreatedAt'];
CORE_HEADERS.InvestmentAccounts = ['AccountID','InvestorID','RequestID','PaymentID','ProductType','TenureMonths','PayoutFrequency','AmountReceived','Currency','RatePercent','StartDate','MaturityDate','Status','CreatedAt'];
CORE_HEADERS.InvestmentPaymentsV2 = ['RequestID','InvestorID','ProductType','TenureMonths','PayoutFrequency','Amount','Currency','OrderID','PaymentID','EventID','Status','InvestorEmail','InvestorMobile','StartDate','MaturityDate','RatePercent','CreatedAt','UpdatedAt','FailureReason','AmountReceived'];
CORE_HEADERS.InvestmentWebhookEventsV2 = ['EventID','PaymentID','OrderID','EventName','RequestID','ProcessingStatus','FailureReason','PayloadJSON','CreatedAt'];
CORE_HEADERS.InvestmentAccountsV2 = ['AccountID','InvestorID','RequestID','PaymentID','ProductType','TenureMonths','PayoutFrequency','AmountReceived','Currency','RatePercent','StartDate','MaturityDate','Status','CreatedAt'];

function setupCore() {
  var ss = coreSpreadsheet_();
  Object.keys(CORE_HEADERS).forEach(function(name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    var headers = CORE_HEADERS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      var existing = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(String);
      headers.forEach(function(header) {
        if (existing.indexOf(header) < 0) {
          sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
          existing.push(header);
        }
      });
      sheet.setFrozenRows(1);
    }
  });
  coreSeedBusinesses_();
  coreSeedPermissions_();
  coreAppendAudit_('SYSTEM', 'SETUP_CORE', 'SYSTEM', 'CORE_DATABASE', 'SUCCESS', {version: CORE_CONFIG.VERSION});
  return {ok:true, spreadsheetName:ss.getName(), sheets:Object.keys(CORE_HEADERS), businesses:coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES).length};
}

function coreSeedBusinesses_() {
  var existing = coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES);
  var known = {};
  existing.forEach(function(row) { known[String(row.BusinessID)] = true; });
  var now = new Date().toISOString();
  // Register approved business workspaces without deleting existing records.
  var units = [
    ['SHOPPING','Shopping & Gift Vouchers','Commerce'],
    ['INSURANCE','Insurance Business','Insurance'],
    ['INVESTMENT','Trusted Circle Invest','Investment']
  ];
  units.forEach(function(unit) {
    if (!known[unit[0]]) coreAppendObject_(CORE_CONFIG.SHEETS.BUSINESSES, {
      BusinessID:unit[0],BusinessName:unit[1],BusinessType:unit[2],Status:'REGISTERED',
      Owner:coreOwnerEmail_(),Notes:'Registry created. Live connector is not configured yet.',CreatedAt:now,UpdatedAt:now
    });
    var integrations = coreReadRows_(CORE_CONFIG.SHEETS.INTEGRATIONS);
    var exists = integrations.some(function(row) { return String(row.BusinessID) === unit[0]; });
    if (!exists) coreAppendObject_(CORE_CONFIG.SHEETS.INTEGRATIONS, {
      IntegrationID:'INT_'+unit[0],BusinessID:unit[0],IntegrationName:unit[1]+' connector',
      EndpointReference:'',AuthMode:'SERVER_TO_SERVER',Status:'NOT_CONFIGURED',
      LastHealthCheckAt:'',LastSyncAt:'',LastError:'Awaiting approved connector setup.',CreatedAt:now,UpdatedAt:now
    });
  });
}

function coreSeedPermissions_() {
  var rows = coreReadRows_(CORE_CONFIG.SHEETS.PERMISSIONS);
  if (rows.length) return;
  var now = new Date().toISOString();
  ['DASHBOARD','BUSINESSES','FINANCE','PEOPLE','OPERATIONS','APPROVALS','ANALYTICS','COMPLIANCE','INTEGRATIONS','SETTINGS'].forEach(function(resource) {
    ['READ','MANAGE','APPROVE'].forEach(function(action) {
      coreAppendObject_(CORE_CONFIG.SHEETS.PERMISSIONS,{
        PermissionID:'OWNER_'+resource+'_'+action,Role:'SUPER_OWNER',Resource:resource,Action:action,Allowed:'TRUE',UpdatedAt:now
      });
    });
  });
}
