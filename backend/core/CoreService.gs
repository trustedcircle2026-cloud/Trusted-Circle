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
      financialSnapshots:snapshots.length
    },
    businesses:businesses,
    integrations:integrations,
    pendingApprovals:pending.slice(0,50),
    notifications:unread.slice(0,50),
    lastUpdated:new Date().toISOString()
  };
}

function coreRegistry_(input) {
  coreAuthenticate_(input.token);
  var name=String(input.registry||'BUSINESSES').toUpperCase();
  var sheet=name==='INTEGRATIONS'?CORE_CONFIG.SHEETS.INTEGRATIONS:
    name==='APPROVALS'?CORE_CONFIG.SHEETS.APPROVALS:
    name==='FINANCIAL_SNAPSHOTS'?CORE_CONFIG.SHEETS.FINANCIAL_SNAPSHOTS:
    name==='AUDIT'?CORE_CONFIG.SHEETS.AUDIT:null;
  if(!sheet) throw new Error('Unsupported Core registry.');
  var rows=coreReadRows_(sheet);
  if(name==='AUDIT') rows=rows.slice(-250).reverse();
  return {registry:name,rows:rows};
}

function coreRecordAudit_(input) {
  var owner=coreAuthenticate_(input.token);
  var action=String(input.actionName||'').trim();
  if(!action || action.length>80) throw new Error('A valid audit action is required.');
  coreAppendAudit_(owner.Email,action,String(input.entityType||'CORE'),String(input.entityId||''),'RECORDED',{note:String(input.note||'').slice(0,500)});
  return {recorded:true};
}
