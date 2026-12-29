function coreDashboard_(input) {
  var owner=coreAuthenticate_(input.token);
  var businesses=coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES);
  var integrations=coreReadRows_(CORE_CONFIG.SHEETS.INTEGRATIONS);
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
  if(name==='AUDIT'||name==='SYNC_LOGS') rows=rows.slice(-250).reverse();
  return {registry:name,rows:rows};
}

function coreSetupChecklist_() {
  var props=coreProperties_();
  var items=[
    {id:'CORE_SPREADSHEET_ID',label:'Core database spreadsheet',description:'Dedicated Google Sheet connected to this Apps Script project.',status:props.getProperty('CORE_SPREADSHEET_ID')?'COMPLETE':'PENDING'},
    {id:'CORE_AUTH_API_URL',label:'Existing Admin authentication API',description:'Server-to-server verification endpoint ending in /exec.',status:props.getProperty('CORE_AUTH_API_URL')?'COMPLETE':'PENDING'},
    {id:'CORE_OWNER_EMAIL',label:'Super Owner email',description:'Authorized owner identity for Core access.',status:props.getProperty('CORE_OWNER_EMAIL')?'COMPLETE':'PENDING'},
    {id:'CORE_SESSION_TTL_SECONDS',label:'Session lifetime',description:'Core session expiry policy.',status:'COMPLETE'}
  ];
  var businesses=coreReadRows_(CORE_CONFIG.SHEETS.BUSINESSES);
  var integrations=coreReadRows_(CORE_CONFIG.SHEETS.INTEGRATIONS);
  items.push({id:'BUSINESS_REGISTRY',label:'Seven business areas registered',description:'Business registry records in Core.',status:businesses.length>=7?'COMPLETE':'PENDING'});
  items.push({id:'BUSINESS_CONNECTORS',label:'Business connectors configured',description:'Each source system requires a reviewed, server-side adapter and authorization.',status:integrations.length>0&&integrations.every(function(x){return String(x.Status).toUpperCase()==='HEALTHY';})?'COMPLETE':'PENDING'});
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
