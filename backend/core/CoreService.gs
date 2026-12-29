function coreDashboard_(input) {
  var owner=coreAuthenticate_(input.token);
  var visibleIds={SHOPPING:true,MONEY_WALLET:true};
  var businesses=coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES).filter(function(row){return !!visibleIds[String(row.BusinessID||'')];});
  var integrations=coreReadRows_(CORE_CONFIG.SHEETS.INTEGRATIONS).filter(function(row){return !!visibleIds[String(row.BusinessID||'')];});
  var approvals=coreReadRows_(CORE_CONFIG.SHEETS.APPROVALS);
  var notifications=coreReadRows_(CORE_CONFIG.SHEETS.NOTIFICATIONS);
  var snapshots=coreReadRows_(CORE_CONFIG.SHEETS.FINANCIAL_SNAPSHOTS);
  var pending=approvals.filter(function(row){return String(row.Status).toUpperCase()==='PENDING';});
  var unread=notifications.filter(function(row){return !row.ReadAt;});
  var active=integrations.filter(function(row){return String(row.Status).toUpperCase()==='HEALTHY';});
  return {
    owner:{email:owner.Email,name:owner.DisplayName,role:'SUPER_OWNER'},
    metrics:{
      registeredBusinesses:businesses.length,
      healthyIntegrations:active.length,
      configuredIntegrations:integrations.filter(function(row){return String(row.Status).toUpperCase()!=='NOT_CONFIGURED';}).length,
      pendingApprovals:pending.length,
      unreadNotifications:unread.length,
      financialSnapshots:snapshots.length,
      setupItemsPending:coreSetupChecklist_().filter(function(item){return item.status!=='COMPLETE';}).length
    },
    businesses:businesses,integrations:integrations,
    pendingApprovals:pending.slice(0,50),notifications:unread.slice(0,50),
    lastUpdated:new Date().toISOString()
  };
}

function coreRegistry_(input) {
  coreAuthenticate_(input.token);
  var name=String(input.registry||'BUSINESSES').toUpperCase();
  var map={
    BUSINESSES:CORE_CONFIG.SHEETS.BUSINESSES,
    INTEGRATIONS:CORE_CONFIG.SHEETS.INTEGRATIONS,
    APPROVALS:CORE_CONFIG.SHEETS.APPROVALS,
    FINANCIAL_SNAPSHOTS:CORE_CONFIG.SHEETS.FINANCIAL_SNAPSHOTS,
    AUDIT:CORE_CONFIG.SHEETS.AUDIT,
    SYNC_LOGS:CORE_CONFIG.SHEETS.SYNC_LOGS,
    NOTIFICATIONS:CORE_CONFIG.SHEETS.NOTIFICATIONS,
    PERMISSIONS:CORE_CONFIG.SHEETS.PERMISSIONS
  };
  var sheet=map[name];
  if(!sheet) throw new Error('Unsupported Core registry.');
  var rows=coreReadRows_(sheet);
  if(name==='BUSINESSES'||name==='INTEGRATIONS'){
    var visible={SHOPPING:true,MONEY_WALLET:true};
    rows=rows.filter(function(row){return !!visible[String(row.BusinessID||'')];});
  }
  if(name==='AUDIT'||name==='SYNC_LOGS') rows=rows.slice(-250).reverse();
  return {registry:name,rows:rows};
}

function coreSetupChecklist_() {
  var props=coreProperties_();
  var items=[
    {id:'CORE_SPREADSHEET_ID',label:'Core database spreadsheet',description:'Dedicated Google Sheet connected to this Apps Script project.',status:props.getProperty('CORE_SPREADSHEET_ID')?'COMPLETE':'PENDING'},
    {id:'CORE_AUTH_API_URL',label:'Existing Admin authentication API',description:'Server-to-server verification endpoint ending in /exec.',status:props.getProperty('CORE_AUTH_API_URL')?'COMPLETE':'PENDING'},
    {id:'CORE_OWNER_EMAIL',label:'Super Owner email',description:'Authorized owner identity for Core access.',status:props.getProperty('CORE_OWNER_EMAIL')?'COMPLETE':'PENDING'},
    {id:'CORE_WALLET_API_URL',label:'Money Wallet Web App URL',description:'Active Wallet Apps Script /exec URL used by the server-side connector.',status:props.getProperty('CORE_WALLET_API_URL')?'COMPLETE':'PENDING'},
    {id:'CORE_WALLET_ADMIN_KEY',label:'Money Wallet connector credential',description:'Wallet Admin Key stored only in Core Script Properties.',status:props.getProperty('CORE_WALLET_ADMIN_KEY')?'COMPLETE':'PENDING'},
    {id:'CORE_SESSION_TTL_SECONDS',label:'Session lifetime',description:'Core session expiry policy.',status:'COMPLETE'}
  ];
  var visible={SHOPPING:true,MONEY_WALLET:true};
  var businesses=coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES).filter(function(row){return !!visible[String(row.BusinessID||'')];});
  var integrations=coreReadRows_(CORE_CONFIG.SHEETS.INTEGRATIONS).filter(function(row){return !!visible[String(row.BusinessID||'')];});
  items.push({id:'BUSINESS_REGISTRY',label:'Two approved business areas registered',description:'Shopping and Money Wallet are the active Core workspaces.',status:businesses.length>=2?'COMPLETE':'PENDING'});
  items.push({id:'BUSINESS_CONNECTORS',label:'Shopping and Money Wallet connectors configured',description:'Both approved source systems require a reviewed, server-side adapter and authorization.',status:integrations.length===2&&integrations.every(function(x){return String(x.Status).toUpperCase()==='HEALTHY';})?'COMPLETE':'PENDING'});
  return items;
}
function coreSetupChecklist() {
  return coreSetupChecklist_();
}
function coreUpdateBusiness_(input) {
  var owner=coreAuthenticate_(input.token);
  var id=String(input.businessId||'').trim();
  var row=coreFindById_(CORE_CONFIG.SHEETS.BUSINESSES,'BusinessID',id);
  if(!row) throw new Error('Business record not found.');
  var patch={};
  ['BusinessName','BusinessType','Status','Notes'].forEach(function(k){if(input[k]!==undefined)patch[k]=String(input[k]).trim().slice(0,500);});
  patch.UpdatedAt=new Date().toISOString();
  coreUpdateById_(CORE_CONFIG.SHEETS.BUSINESSES,'BusinessID',id,patch);
  coreAppendAudit_(owner.Email,'BUSINESS_PROFILE_UPDATED','BUSINESS',id,'SUCCESS',{fields:Object.keys(patch)});
  return coreFindById_(CORE_CONFIG.SHEETS.BUSINESSES,'BusinessID',id);
}
function coreReviewApproval_(input) {
  var owner=coreAuthenticate_(input.token);
  var id=String(input.approvalId||'').trim();
  var decision=String(input.decision||'').toUpperCase();
  var reason=String(input.reason||'').trim().slice(0,500);
  if(['APPROVED','REJECTED'].indexOf(decision)<0) throw new Error('Decision must be APPROVED or REJECTED.');
  if(!reason) throw new Error('Enter a decision reason for the audit trail.');
  var row=coreFindById_(CORE_CONFIG.SHEETS.APPROVALS,'ApprovalID',id);
  if(!row) throw new Error('Approval request not found.');
  if(String(row.Status).toUpperCase()!=='PENDING') throw new Error('This request is no longer pending.');
  var lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    row=coreFindById_(CORE_CONFIG.SHEETS.APPROVALS,'ApprovalID',id);
    if(String(row.Status).toUpperCase()!=='PENDING') throw new Error('This request has already been reviewed.');
    coreUpdateById_(CORE_CONFIG.SHEETS.APPROVALS,'ApprovalID',id,{Status:decision,ExecutedAt:'',ExecutionReference:'',Summary:String(row.Summary||'')});
    coreAppendObject_(CORE_CONFIG.SHEETS.APPROVAL_HISTORY,{HistoryID:'TCH_'+Utilities.getUuid(),ApprovalID:id,Decision:decision,DecisionBy:owner.Email,Reason:reason,CreatedAt:new Date().toISOString()});
    coreAppendAudit_(owner.Email,'APPROVAL_'+decision,'APPROVAL',id,'RECORDED',{reason:reason,execution:'NOT_EXECUTED'});
  }finally{lock.releaseLock();}
  return {approvalId:id,status:decision,executionStatus:'NOT_EXECUTED'};
}
function coreMarkNotificationRead_(input) {
  var owner=coreAuthenticate_(input.token),id=String(input.notificationId||'');
  if(!coreFindById_(CORE_CONFIG.SHEETS.NOTIFICATIONS,'NotificationID',id)) throw new Error('Notification not found.');
  coreUpdateById_(CORE_CONFIG.SHEETS.NOTIFICATIONS,'NotificationID',id,{ReadAt:new Date().toISOString()});
  coreAppendAudit_(owner.Email,'NOTIFICATION_READ','NOTIFICATION',id,'SUCCESS',{});
  return {notificationId:id,read:true};
}
function coreRecordAudit_(input) {
  var owner=coreAuthenticate_(input.token);
  var action=String(input.actionName||'').trim();
  if(!action || action.length>80) throw new Error('A valid audit action is required.');
  coreAppendAudit_(owner.Email,action,String(input.entityType||'CORE'),String(input.entityId||''),'RECORDED',{note:String(input.note||'').slice(0,500)});
  return {recorded:true};
}

/** Server-side call to the existing Shopping/Admin Apps Script. Tokens stay in Script Cache. */
function coreCallAdminApi_(payload) {
  var response=UrlFetchApp.fetch(coreAuthApiUrl_(),{
    method:'post',contentType:'text/plain;charset=UTF-8',payload:JSON.stringify(payload),
    followRedirects:true,muteHttpExceptions:true
  });
  var parsed;
  try{parsed=JSON.parse(response.getContentText());}catch(e){throw new Error('Shopping source returned an unreadable response.');}
  if(response.getResponseCode()<200||response.getResponseCode()>=300||!parsed||parsed.ok!==true){
    throw new Error(parsed&&parsed.error&&parsed.error.message||'Shopping source request failed.');
  }
  return parsed.data||{};
}
function coreAdminTokenForSession_(token) {
  if(!token) throw new Error('Core authentication required.');
  var hash=coreHash_(String(token)),rows=coreReadRows_(CORE_CONFIG.SHEETS.SESSIONS);
  for(var i=rows.length-1;i>=0;i--){
    var row=rows[i];
    if(row.Status==='ACTIVE'&&row.TokenHash===hash&&new Date(row.ExpiresAt).getTime()>Date.now()){
      var delegated=CacheService.getScriptCache().get('core_admin_session_'+coreHash_(row.SessionID));
      if(!delegated) throw new Error('Shopping connector session expired. Sign out and sign in again to renew it.');
      return delegated;
    }
  }
  throw new Error('Core session expired. Sign in again.');
}
/** Read-only Shopping connector: exposes safe aggregates and order summaries only. */
function coreShoppingSnapshot_(input) {
  var owner=coreAuthenticate_(input.token),adminToken=coreAdminTokenForSession_(input.token);
  var data=coreCallAdminApi_({action:'adminDashboard',token:adminToken});
  var tables=data.tables||{},orders=(tables.Orders&&tables.Orders.rows)||[],payments=(tables.Payments&&tables.Payments.rows)||[];
  var users=(tables.Users&&tables.Users.rows)||[],products=(tables.Products&&tables.Products.rows)||[];
  var vouchers=(tables.Vouchers&&tables.Vouchers.rows)||[],redemptions=(tables.WalletRedemptions&&tables.WalletRedemptions.rows)||[];
  var now=new Date().toISOString(),integration=coreFindById_(CORE_CONFIG.SHEETS.INTEGRATIONS,'IntegrationID','INT_SHOPPING');
  if(integration) coreUpdateById_(CORE_CONFIG.SHEETS.INTEGRATIONS,'IntegrationID','INT_SHOPPING',{Status:'HEALTHY',LastHealthCheckAt:now,LastSyncAt:now,LastError:''});
  var voucherStatus={};vouchers.forEach(function(v){var status=String(v.Status||'UNKNOWN').toUpperCase();voucherStatus[status]=(voucherStatus[status]||0)+1;});
  var orderStatuses={};orders.forEach(function(o){var status=String(o.Status||'UNKNOWN').toUpperCase();orderStatuses[status]=(orderStatuses[status]||0)+1;});
  var result={
    businessId:'SHOPPING',status:'HEALTHY',lastSyncedAt:now,
    metrics:data.metrics||{},
    counts:{orders:orders.length,customers:users.filter(function(u){return String(u.Role||'').toUpperCase()!=='ADMIN';}).length,products:products.length,vouchers:vouchers.length,payments:payments.length,pendingRedemptions:redemptions.filter(function(r){return ['REQUESTED','PROCESSING'].indexOf(String(r.Status||'').toUpperCase())>=0;}).length},
    orderStatuses:orderStatuses,voucherStatuses:voucherStatus,
    recentOrders:orders.slice(-30).reverse().map(function(o){return{
      orderId:String(o.OrderID||''),orderNumber:String(o.OrderNumber||''),status:String(o.Status||'UNKNOWN'),
      total:Number(o.Total||0),currency:String(o.Currency||'INR'),createdAt:o.CreatedAt||'',updatedAt:o.UpdatedAt||''
    };}),
    paymentSummary:{count:payments.length,verifiedAmount:payments.filter(function(p){return ['VERIFIED','PAID','CAPTURED'].indexOf(String(p.Status||'').toUpperCase())>=0;}).reduce(function(sum,p){return sum+Number(p.Amount||0);},0),
      pendingCount:payments.filter(function(p){return ['PENDING','PENDING_PAYMENT','PROCESSING'].indexOf(String(p.Status||'').toUpperCase())>=0;}).length}
  };
  coreAppendAudit_(owner.Email,'CONNECTOR_READ','BUSINESS','SHOPPING','SUCCESS',{orders:orders.length,payments:payments.length});
  return result;
}


/** Full Shopping administration bridge. Every call is owner-authenticated; delegated tokens never leave Apps Script. */
var CORE_SHOPPING_READ_ACTIONS_=['adminDashboard','adminTable','adminWorklist'];
var CORE_SHOPPING_WRITE_ACTIONS_=['adminUpdateRow','adminEditAnyRow','adminWorklistAction','adminAddPaymentLinkStock','adminAddPaymentLinkStockBulk','adminVerifyPayment','adminConfirmPayment','adminSendVoucher','adminUpdateOrder','adminPaymentLinkRequest','adminFindUserForRemoval','adminRemoveUser'];
function coreShoppingAdmin_(input) {
  var owner=coreAuthenticate_(input.token),adminToken=coreAdminTokenForSession_(input.token);
  var operation=String(input.operation||'');
  if(CORE_SHOPPING_READ_ACTIONS_.indexOf(operation)<0&&CORE_SHOPPING_WRITE_ACTIONS_.indexOf(operation)<0)throw new Error('Shopping action is not permitted.');
  if(operation==='adminRemoveUser')throw new Error('Permanent customer removal is disabled from Core. Use the dedicated audited removal workflow.');
  var args=input.args&&typeof input.args==='object'?input.args:{};
  var payload={action:operation,token:adminToken};
  Object.keys(args).forEach(function(k){if(k!=='token'&&k!=='password'&&k!=='otp')payload[k]=args[k];});
  var data=coreCallAdminApi_(payload);
  if(operation==='adminTable'&&data.table){
    data.table.rows=(data.table.rows||[]).map(coreShoppingSafeRow_);
    data.table.columns=(data.table.columns||[]).filter(function(k){return !coreShoppingSensitiveField_(k);});
  }
  if(operation==='adminDashboard'){
    if(data.tables)Object.keys(data.tables).forEach(function(name){
      var table=data.tables[name];if(!table)return;
      table.rows=(table.rows||[]).map(coreShoppingSafeRow_);
      table.columns=(table.columns||[]).filter(function(k){return !coreShoppingSensitiveField_(k);});
    });
  }
  data=coreShoppingSanitize_(data);
  coreAppendAudit_(owner.Email,'SHOPPING_'+operation.toUpperCase(),'BUSINESS','SHOPPING', 'SUCCESS',{operation:operation,sheet:args.sheet||'',recordId:args.id||args.recordId||args.orderId||''});
  return data;
}
function coreShoppingSensitiveField_(key) {
  return /^(tokenhash|otphash|password|passwordhash|secret|webhooksecret|pin|code|authorization|accesstoken|refreshtoken)$/i.test(String(key||'').replace(/[^a-z]/gi,''));
}
function coreShoppingSafeRow_(row) {
  var out={};Object.keys(row||{}).forEach(function(k){if(!coreShoppingSensitiveField_(k))out[k]=row[k];});return out;
}

function coreShoppingSanitize_(value) {
  if(Array.isArray(value)) return value.map(coreShoppingSanitize_);
  if(value&&typeof value==='object') {
    var out={};
    Object.keys(value).forEach(function(key) {
      if(!coreShoppingSensitiveField_(key)) out[key]=coreShoppingSanitize_(value[key]);
    });
    return out;
  }
  return value;
}

/** Secure server-side bridge to the independent Money Wallet Apps Script. */
function coreMoneyWalletData_(input){
  var owner=coreAuthenticate_(input.token);
  var props=coreProperties_();
  var url=String(props.getProperty('CORE_WALLET_API_URL')||'').trim();
  var key=String(props.getProperty('CORE_WALLET_ADMIN_KEY')||'').trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)) throw new Error('Configure CORE_WALLET_API_URL in Core Apps Script properties with the active Wallet /exec URL.');
  if(!key) throw new Error('Configure CORE_WALLET_ADMIN_KEY in Core Apps Script properties. Use the existing Wallet Admin Key; never put it in GitHub or the browser.');
  var table=String(input.table||'').trim();
  var allowed=['wallets','transactions','paymentLinks','adminActions','audit','users','sessions'];
  if(allowed.indexOf(table)<0) throw new Error('Unsupported Money Wallet dataset.');
  var response=UrlFetchApp.fetch(url,{method:'post',contentType:'text/plain;charset=UTF-8',payload:JSON.stringify({action:'coreAdminRead',adminKey:key,table:table}),followRedirects:true,muteHttpExceptions:true});
  var parsed;
  try{parsed=JSON.parse(response.getContentText());}catch(e){throw new Error('Wallet source returned an unreadable response. Confirm its latest Web App deployment.');}
  if(response.getResponseCode()<200||response.getResponseCode()>=300||!parsed||parsed.ok!==true) throw new Error(parsed&&parsed.error||'Wallet source rejected the Core data request.');
  var integration=coreFindById_(CORE_CONFIG.SHEETS.INTEGRATIONS,'IntegrationID','INT_MONEY_WALLET');
  if(integration) coreUpdateById_(CORE_CONFIG.SHEETS.INTEGRATIONS,'IntegrationID','INT_MONEY_WALLET',{Status:'HEALTHY',LastHealthCheckAt:new Date().toISOString(),LastError:'',UpdatedAt:new Date().toISOString()});
  coreAppendAudit_(owner.Email,'MONEY_WALLET_DATA_READ','MONEY_WALLET',table,'SUCCESS',{returned:parsed.data&&parsed.data.returned||0});
  return parsed.data||{};
}
