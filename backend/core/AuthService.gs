/** Core delegates password verification to the existing Admin API.
 * The Core project never stores or copies the administrator password.
 */
/** First factor: validate the existing Admin password, then send an email OTP. */
function coreLogin_(input) {
  var email=String(input.email||'').trim().toLowerCase();
  var password=String(input.password||'');
  if(!email||!password) throw new Error('Admin email and password are required.');
  if(email!==coreOwnerEmail_()) throw new Error('Core access is restricted to the configured Super Owner.');
  var cache=CacheService.getScriptCache(),rateKey='core_login_fail_'+coreHash_(email);
  var failures=Number(cache.get(rateKey)||0);
  if(failures>=5) throw new Error('Too many unsuccessful sign-in attempts. Wait 15 minutes and try again.');
  var response=UrlFetchApp.fetch(coreAuthApiUrl_(),{
    method:'post',contentType:'text/plain;charset=UTF-8',
    payload:JSON.stringify({action:'adminLogin',email:email,password:password}),
    followRedirects:true,muteHttpExceptions:true
  });
  var parsed;
  try{parsed=JSON.parse(response.getContentText());}catch(e){throw new Error('The existing Admin authentication service returned an unreadable response.');}
  var admin=parsed&&parsed.data&&parsed.data.user||{};
  var delegatedToken=parsed&&parsed.data&&parsed.data.session&&parsed.data.session.token||'';
  if(response.getResponseCode()<200||response.getResponseCode()>=300||!parsed||parsed.ok!==true||!delegatedToken||String(admin.email||'').toLowerCase()!==email||String(admin.role||'').toUpperCase()!=='ADMIN'){
    cache.put(rateKey,String(failures+1),900);
    throw new Error(parsed&&parsed.error&&parsed.error.message||'Invalid administrator credentials.');
  }
  cache.remove(rateKey);
  var otpDigits='';
  while(otpDigits.length<6) otpDigits+=Utilities.getUuid().replace(/[^0-9]/g,'');
  var otp=otpDigits.substring(0,6);
  var otpCooldownKey='core_otp_cooldown_'+coreHash_(email);
  if(cache.get(otpCooldownKey)) throw new Error('A verification code was just sent. Wait one minute before requesting another.');
  var challengeId='TC_CORE_CH_'+Utilities.getUuid();
  var expires=new Date(Date.now()+5*60*1000).toISOString();
  coreAppendObject_('CoreLoginChallenges',{
    ChallengeID:challengeId,Email:email,DisplayName:admin.name||'Super Owner',
    OTPHash:coreHash_(challengeId+':'+otp),ExpiresAt:expires,Attempts:0,
    Status:'PENDING',CreatedAt:new Date().toISOString(),UsedAt:''
  });
  MailApp.sendEmail({
    to:email,
    subject:'Trusted Circle Core · Sign-in verification',
    body:'Your Trusted Circle Core verification code is '+otp+'. It expires in 5 minutes. If you did not request this code, ignore this email.',
    name:'Trusted Circle'
  });
  cache.put(otpCooldownKey,'1',60);
  CacheService.getScriptCache().put('core_admin_challenge_'+coreHash_(challengeId),String(delegatedToken),300);
  coreAppendAudit_(email,'CORE_LOGIN_CHALLENGE','SESSION',challengeId,'OTP_SENT',{expiresAt:expires});
  return {requiresOtp:true,challengeId:challengeId,email:email,expiresInSeconds:300};
}

/** Second factor: consume a one-time email OTP and issue the Core-only session. */
function coreVerifyOtp_(input) {
  var challengeId=String(input.challengeId||'').trim();
  var otp=String(input.otp||'').trim();
  if(!challengeId||!/^\d{6}$/.test(otp)) throw new Error('Enter the six-digit verification code.');
  var lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var row=coreFindById_('CoreLoginChallenges','ChallengeID',challengeId);
    if(!row||row.Status!=='PENDING') throw new Error('This verification request is no longer active. Sign in again.');
    if(String(row.Email).toLowerCase()!==coreOwnerEmail_()) throw new Error('Verification request is not authorized.');
    if(new Date(row.ExpiresAt).getTime()<=Date.now()) {
      coreUpdateById_('CoreLoginChallenges','ChallengeID',challengeId,{Status:'EXPIRED'});
      throw new Error('Verification code expired. Sign in again.');
    }
    var attempts=Number(row.Attempts||0);
    if(attempts>=5) throw new Error('Too many incorrect codes. Sign in again.');
    if(coreHash_(challengeId+':'+otp)!==String(row.OTPHash)) {
      coreUpdateById_('CoreLoginChallenges','ChallengeID',challengeId,{Attempts:attempts+1});
      throw new Error('The verification code is incorrect.');
    }
    coreUpdateById_('CoreLoginChallenges','ChallengeID',challengeId,{Status:'USED',UsedAt:new Date().toISOString()});
    var delegatedToken=CacheService.getScriptCache().get('core_admin_challenge_'+coreHash_(challengeId));
    if(!delegatedToken) throw new Error('The linked Admin session expired. Please sign in again.');
    CacheService.getScriptCache().remove('core_admin_challenge_'+coreHash_(challengeId));
    var user=coreUpsertOwner_({email:row.Email,name:row.DisplayName});
    var session=coreIssueSession_(user);
    var ttl=Math.max(60,Math.min(coreSessionTtl_(),3600,21600));
    CacheService.getScriptCache().put('core_admin_session_'+coreHash_(session.sessionId),String(delegatedToken),ttl);
    coreAppendAudit_(user.Email,'CORE_LOGIN','SESSION',session.sessionId,'SUCCESS',{mfa:'EMAIL_OTP'});
    return {user:{email:user.Email,name:user.DisplayName,role:'SUPER_OWNER'},session:session};
  } finally {
    lock.releaseLock();
  }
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
    var sessionId=rows[i].SessionID;
    var delegated=CacheService.getScriptCache().get('core_admin_session_'+coreHash_(sessionId));
    CacheService.getScriptCache().remove('core_admin_session_'+coreHash_(sessionId));
    if(delegated) { try { coreCallAdminApi_({action:'logout',token:delegated}); } catch(ignore) {} }
    coreUpdateById_(CORE_CONFIG.SHEETS.SESSIONS,'SessionID',sessionId,{Status:'REVOKED',RevokedAt:new Date().toISOString()});
    coreAppendAudit_(coreOwnerEmail_(),'CORE_LOGOUT','SESSION',sessionId,'SUCCESS',{delegatedSessionRevoked:!!delegated});
    break;
  }
  return {loggedOut:true};
}
