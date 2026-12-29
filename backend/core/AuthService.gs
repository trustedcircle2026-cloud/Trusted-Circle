/** Core delegates password verification to the existing Admin API.
 * The Core project never stores or copies the administrator password.
 */
function coreLogin_(input) {
  var email = String(input.email || '').trim().toLowerCase();
  var password = String(input.password || '');
  if (!email || !password) throw new Error('Admin email and password are required.');
  if (email !== coreOwnerEmail_()) throw new Error('Core access is restricted to the configured Super Owner.');
  var cache = CacheService.getScriptCache();
  var rateKey = 'core_login_fail_' + coreHash_(email);
  var failures = Number(cache.get(rateKey) || 0);
  if (failures >= 5) throw new Error('Too many unsuccessful sign-in attempts. Wait 15 minutes and try again.');

  var response = UrlFetchApp.fetch(coreAuthApiUrl_(), {
    method:'post', contentType:'text/plain;charset=UTF-8',
    payload:JSON.stringify({action:'adminLogin',email:email,password:password}),
    followRedirects:true, muteHttpExceptions:true
  });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var parsed;
  try { parsed = JSON.parse(body); } catch (e) { throw new Error('The existing Admin authentication service returned an unreadable response.'); }
  if (status < 200 || status >= 300 || !parsed || parsed.ok !== true || !parsed.data) {
    cache.put(rateKey, String(failures + 1), 900);
    throw new Error(parsed && parsed.error && parsed.error.message ? parsed.error.message : 'Invalid administrator credentials.');
  }
  var admin = parsed.data.user || {};
  if (String(admin.email || '').toLowerCase() !== email || String(admin.role || '').toUpperCase() !== 'ADMIN') {
    cache.put(rateKey, String(failures + 1), 900);
    throw new Error('The existing Admin account is not authorized for Core.');
  }
  cache.remove(rateKey);
  // The delegated Admin API login creates its normal session as part of its
  // established authentication flow. Revoke that temporary session: Core
  // issues and owns the only session used by the Core browser.
  try {
    if (parsed.data.session && parsed.data.session.token) {
      UrlFetchApp.fetch(coreAuthApiUrl_(), {
        method:'post', contentType:'text/plain;charset=UTF-8',
        payload:JSON.stringify({action:'logout',token:parsed.data.session.token}),
        followRedirects:true, muteHttpExceptions:true
      });
    }
  } catch (revokeError) {
    console.warn('Could not revoke delegated Admin session: '+String(revokeError));
  }
  var user = coreUpsertOwner_(admin);
  var session = coreIssueSession_(user);
  coreAppendAudit_(email,'CORE_LOGIN','SESSION',session.sessionId,'SUCCESS',{authProvider:'TRUSTED_CIRCLE_ADMIN'});
  return {user:{email:user.Email,name:user.DisplayName,role:'SUPER_OWNER'},session:session};
}

function coreUpsertOwner_(admin) {
  var email = String(admin.email || '').toLowerCase();
  var rows = coreReadRows_(CORE_CONFIG.SHEETS.USERS);
  var found = rows.filter(function(row){return String(row.Email).toLowerCase()===email;})[0];
  var now = new Date().toISOString();
  if (found) {
    coreUpdateById_(CORE_CONFIG.SHEETS.USERS,'CoreUserID',found.CoreUserID,{DisplayName:admin.name||found.DisplayName,Role:'SUPER_OWNER',Status:'ACTIVE',LastLoginAt:now});
    return coreFindById_(CORE_CONFIG.SHEETS.USERS,'CoreUserID',found.CoreUserID);
  }
  var id = 'TC_CORE_USER_'+Utilities.getUuid();
  coreAppendObject_(CORE_CONFIG.SHEETS.USERS,{CoreUserID:id,Email:email,DisplayName:admin.name||'Super Owner',Role:'SUPER_OWNER',Status:'ACTIVE',CreatedAt:now,LastLoginAt:now});
  return coreFindById_(CORE_CONFIG.SHEETS.USERS,'CoreUserID',id);
}

function coreIssueSession_(user) {
  var token = Utilities.getUuid()+'.'+Utilities.getUuid();
  var id = 'TC_CORE_SESSION_'+Utilities.getUuid();
  var now = new Date();
  var expires = new Date(now.getTime()+coreSessionTtl_()*1000);
  coreAppendObject_(CORE_CONFIG.SHEETS.SESSIONS,{
    SessionID:id,CoreUserID:user.CoreUserID,TokenHash:coreHash_(token),ExpiresAt:expires.toISOString(),
    CreatedAt:now.toISOString(),LastSeenAt:now.toISOString(),RevokedAt:'',Status:'ACTIVE'
  });
  return {token:token,sessionId:id,expiresAt:expires.toISOString()};
}

function coreAuthenticate_(token) {
  if (!token) throw new Error('Core authentication required.');
  var hash = coreHash_(String(token));
  var rows = coreReadRows_(CORE_CONFIG.SHEETS.SESSIONS);
  for (var i=rows.length-1;i>=0;i--) {
    var row=rows[i];
    if (row.Status==='ACTIVE' && row.TokenHash===hash) {
      if (new Date(row.ExpiresAt).getTime()<=Date.now()) throw new Error('Core session expired.');
      var user=coreFindById_(CORE_CONFIG.SHEETS.USERS,'CoreUserID',row.CoreUserID);
      if (!user || user.Status!=='ACTIVE' || String(user.Email).toLowerCase()!==coreOwnerEmail_()) throw new Error('Core owner access is inactive.');
      coreUpdateById_(CORE_CONFIG.SHEETS.SESSIONS,'SessionID',row.SessionID,{LastSeenAt:new Date().toISOString()});
      return user;
    }
  }
  throw new Error('Invalid Core session.');
}

function coreLogout_(token) {
  if (!token) return {loggedOut:true};
  var hash=coreHash_(String(token)),rows=coreReadRows_(CORE_CONFIG.SHEETS.SESSIONS);
  for (var i=rows.length-1;i>=0;i--) if(rows[i].TokenHash===hash && rows[i].Status==='ACTIVE') {
    coreUpdateById_(CORE_CONFIG.SHEETS.SESSIONS,'SessionID',rows[i].SessionID,{Status:'REVOKED',RevokedAt:new Date().toISOString()});
    coreAppendAudit_(coreOwnerEmail_(),'CORE_LOGOUT','SESSION',rows[i].SessionID,'SUCCESS',{});
    break;
  }
  return {loggedOut:true};
}
