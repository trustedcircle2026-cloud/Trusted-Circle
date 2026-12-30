/** Trusted Circle Invest - investor onboarding and read-only investor portal.
 * KYC files are stored in a private Drive folder. Do not share that folder publicly.
 * Full PAN/Aadhaar/bank account numbers are deliberately not written to Sheets.
 */
var INVEST_CONFIG={OTP_TTL:300,SESSION_TTL:43200,AGREEMENT_VERSION:'TCI-2026-01',MAX_FILE_BYTES:2500000};
function investNow_(){return new Date().toISOString();}
function investEmail_(v){return String(v||'').trim().toLowerCase();}
function investId_(prefix){return prefix+'_'+Utilities.getUuid();}
function investSafeText_(value){var text=String(value===undefined||value===null?'':value).trim();return /^[=+@\\-\\t\\r]/.test(text)?"'"+text:text;}
function investOtp_(){var digits='';while(digits.length<6)digits+=Utilities.getUuid().replace(/[^0-9]/g,'');return digits.slice(0,6);}
function investSheetReady_(){['Investors','InvestorOtpChallenges','InvestorSessions','InvestmentLedger','InvestmentRequests','InvestmentPayments','InvestmentAccounts'].forEach(function(n){if(!coreSpreadsheet_().getSheetByName(n))throw new Error('Investment database is not initialized. Run setupCore() first.');});}
function investorRequestOtp_(input){
 investSheetReady_();var email=investEmail_(input.email),purpose=String(input.purpose||'REGISTER').toUpperCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email address.');
 if(['REGISTER','LOGIN'].indexOf(purpose)<0)throw new Error('Unsupported verification purpose.');
 var existing=coreReadRows_('Investors').filter(function(x){return investEmail_(x.Email)===email;})[0];
 if(purpose==='LOGIN'&&(!existing||existing.Status!=='ACTIVE'))throw new Error('Investor account not found or inactive.');
 if(purpose==='REGISTER'&&existing)throw new Error('An investor account already exists for this email. Please sign in.');
 var cache=CacheService.getScriptCache(),key='invest_otp_cd_'+coreHash_(purpose+':'+email);
 if(cache.get(key))throw new Error('A verification code was recently sent. Please wait before requesting another.');
 var otp=investOtp_(),id=investId_('TCI_OTP'),now=investNow_(),expires=new Date(Date.now()+INVEST_CONFIG.OTP_TTL*1000).toISOString();
 coreAppendObject_('InvestorOtpChallenges',{ChallengeID:id,Email:email,Purpose:purpose,OTPHash:coreHash_(id+':'+otp),ExpiresAt:expires,Attempts:0,Status:'PENDING',CreatedAt:now,UsedAt:''});
 MailApp.sendEmail({to:email,subject:'Trusted Circle Invest · Email verification',name:'Trusted Circle Invest',body:'Your Trusted Circle Invest verification code is '+otp+'. It expires in five minutes. If you did not request this code, ignore this email.'});
 cache.put(key,'1',60);return{challengeId:id,email:email,purpose:purpose,expiresInSeconds:INVEST_CONFIG.OTP_TTL};
}
function investorVerifyOtp_(input){
 var id=String(input.challengeId||''),otp=String(input.otp||'').trim();if(!/^\d{6}$/.test(otp))throw new Error('Enter the six-digit verification code.');
 var lock=LockService.getScriptLock();lock.waitLock(10000);
 try{
  var row=coreFindById_('InvestorOtpChallenges','ChallengeID',id);
  if(!row||row.Status!=='PENDING')throw new Error('Verification request is no longer active.');
  if(new Date(row.ExpiresAt).getTime()<Date.now())throw new Error('Verification code expired. Request a new code.');
  var attempts=Number(row.Attempts||0);if(attempts>=5)throw new Error('Too many incorrect attempts. Request a new code.');
  if(coreHash_(id+':'+otp)!==String(row.OTPHash)){coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Attempts:attempts+1});throw new Error('Incorrect verification code.');}
  coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Status:'USED',UsedAt:investNow_()});
  var grant=Utilities.getUuid()+'.'+Utilities.getUuid();CacheService.getScriptCache().put('invest_grant_'+coreHash_(grant),JSON.stringify({email:row.Email,purpose:row.Purpose}),600);
  return{verified:true,grant:grant,email:row.Email,purpose:row.Purpose,expiresInSeconds:600};
 }finally{lock.releaseLock();}
}
function investorGrant_(grant,purpose){
 if(!grant)throw new Error('Email verification is required.');
 var key='invest_grant_'+coreHash_(String(grant)),raw=CacheService.getScriptCache().get(key);if(!raw)throw new Error('Verification expired. Please verify your email again.');
 var data=JSON.parse(raw);if(data.purpose!==purpose)throw new Error('Verification purpose mismatch.');return{key:key,email:data.email};
}
function investorRegister_(input){
 investSheetReady_();var grant=investorGrant_(input.grant,'REGISTER'),email=grant.email;
 var name=String(input.fullName||'').trim(),mobile=String(input.mobile||'').replace(/\D/g,'');
 var pan=String(input.pan||'').trim().toUpperCase(),aadhaar=String(input.aadhaar||'').replace(/\D/g,'');
 var bank=String(input.bankName||'').trim(),account=String(input.bankAccount||'').replace(/\s/g,''),ifsc=String(input.ifsc||'').trim().toUpperCase(),upi=String(input.upiId||'').trim();
 if(name.length<2||name.length>100)throw new Error('Enter the investor full name.');
 if(!/^[6-9]\d{9}$/.test(mobile))throw new Error('Enter a valid 10-digit Indian mobile number.');
 if(!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))throw new Error('Enter a valid PAN number.');
 if(!/^\d{12}$/.test(aadhaar))throw new Error('Enter a valid 12-digit Aadhaar number.');
 if(!bank||account.length<8||account.length>20||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))throw new Error('Enter valid bank name, account number and IFSC.');
 if(!/^[\w.\-]{2,256}@[\w.\-]{2,64}$/.test(upi))throw new Error('Enter a valid UPI ID.');
 if(String(input.agreementAccepted)!=='true'||String(input.agreementName||'').trim().toLowerCase()!==name.toLowerCase())throw new Error('Review and accept the agreement by entering your full legal name.');
 if(coreReadRows_('Investors').some(function(x){return investEmail_(x.Email)===email;}))throw new Error('An account already exists for this email.');
 var folder=investKycFolder_(),files={photo:investSaveFile_(folder,input.photo,'Investor photo'),pan:investSaveFile_(folder,input.panFile,'PAN document'),aadhaar:investSaveFile_(folder,input.aadhaarFile,'Aadhaar document')};
 var now=investNow_(),id=investId_('TCI_INV');
 var row={InvestorID:id,FullName:investSafeText_(name),Mobile:mobile,Email:email,PANLast4:pan.slice(-4),AadhaarLast4:aadhaar.slice(-4),BankName:investSafeText_(bank),BankAccountLast4:account.slice(-4),IFSC:ifsc,UPIId:investSafeText_(upi),PhotoFileId:files.photo.getId(),PANFileId:files.pan.getId(),AadhaarFileId:files.aadhaar.getId(),AddressProofFileId:'',KYCStatus:'PENDING_REVIEW',AgreementVersion:INVEST_CONFIG.AGREEMENT_VERSION,AgreementAcceptedAt:now,AgreementName:name,Status:'ACTIVE',CreatedAt:now,UpdatedAt:now};
 coreAppendObject_('Investors',row);CacheService.getScriptCache().remove(grant.key);
 coreAppendAudit_(email,'INVESTOR_REGISTERED','INVESTOR',id,'SUCCESS',{kycStatus:'PENDING_REVIEW',agreementVersion:INVEST_CONFIG.AGREEMENT_VERSION});
 return{registered:true,investor:{investorId:id,fullName:name,email:email,kycStatus:'PENDING_REVIEW'},message:'Registration submitted. Your KYC is pending review.'};
}
function authorizeInvestmentServices_(){
  // Run manually from the Apps Script editor once to grant Mail and Drive scopes.
  var quota=MailApp.getRemainingDailyQuota();var folder=investKycFolder_();
  return {authorized:true,remainingEmailQuota:quota,privateKycFolderId:folder.getId(),sharing:'PRIVATE'};
}
function investKycFolder_(){
 var props=PropertiesService.getScriptProperties(),id=props.getProperty('INVESTOR_KYC_FOLDER_ID');
 if(id){try{return DriveApp.getFolderById(id);}catch(e){throw new Error('Configured KYC folder is unavailable. Check INVESTOR_KYC_FOLDER_ID.');}}
 var folder=DriveApp.createFolder('Trusted Circle Invest - Private KYC');folder.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);props.setProperty('INVESTOR_KYC_FOLDER_ID',folder.getId());return folder;
}
function investSaveFile_(folder,file,label){
 if(!file||!file.data||!file.name)throw new Error(label+' is required.');
 var data=String(file.data),match=data.match(/^data:(image\/(?:jpeg|png)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
 if(!match)throw new Error(label+' must be JPG, PNG or PDF.');
 var bytes=Utilities.base64Decode(match[2]);if(bytes.length>INVEST_CONFIG.MAX_FILE_BYTES)throw new Error(label+' must be 2.5 MB or smaller.');
 var ext=match[1]==='image/jpeg'?'jpg':match[1]==='image/png'?'png':'pdf',blob=Utilities.newBlob(bytes,match[1],label.replace(/[^a-z0-9]+/gi,'_')+'.'+ext);
 return folder.createFile(blob);
}
function investorLoginOtp_(input){
 var grant=investorGrant_(input.grant,'LOGIN'),rows=coreReadRows_('Investors'),row=rows.filter(function(x){return investEmail_(x.Email)===grant.email&&x.Status==='ACTIVE';})[0];
 if(!row)throw new Error('Investor account not found or inactive.');
 var token=Utilities.getUuid()+'.'+Utilities.getUuid(),id=investId_('TCI_SESSION'),now=Date.now(),expires=new Date(now+INVEST_CONFIG.SESSION_TTL*1000).toISOString();
 coreAppendObject_('InvestorSessions',{SessionID:id,InvestorID:row.InvestorID,TokenHash:coreHash_(token),ExpiresAt:expires,CreatedAt:new Date(now).toISOString(),LastSeenAt:new Date(now).toISOString(),Status:'ACTIVE'});
 CacheService.getScriptCache().remove(grant.key);return{token:token,expiresAt:expires,investor:{investorId:row.InvestorID,fullName:row.FullName,email:row.Email,kycStatus:row.KYCStatus}};
}
function investorSession_(token){
 if(!token)throw new Error('Investor sign-in required.');var hash=coreHash_(String(token)),rows=coreReadRows_('InvestorSessions'),session=null;
 for(var i=rows.length-1;i>=0;i--)if(rows[i].TokenHash===hash&&rows[i].Status==='ACTIVE'){session=rows[i];break;}
 if(!session||new Date(session.ExpiresAt).getTime()<Date.now())throw new Error('Investor session expired. Sign in again.');
 var investor=coreFindById_('Investors','InvestorID',session.InvestorID);if(!investor||investor.Status!=='ACTIVE')throw new Error('Investor account is inactive.');
 coreUpdateById_('InvestorSessions','SessionID',session.SessionID,{LastSeenAt:investNow_()});return investor;
}
function investorFilePreview_(id){if(!id)return null;var file=DriveApp.getFileById(String(id)),blob=file.getBlob(),bytes=blob.getBytes();if(bytes.length>2500000)return{name:file.getName(),mimeType:blob.getContentType(),tooLarge:true};return{name:file.getName(),mimeType:blob.getContentType(),data:'data:'+blob.getContentType()+';base64,'+Utilities.base64Encode(bytes)};}
function investorPublic_(r){return{investorId:r.InvestorID,fullName:r.FullName,mobile:r.Mobile,email:r.Email,bankName:r.BankName,bankAccountLast4:r.BankAccountLast4,ifsc:r.IFSC,upiId:r.UPIId,panLast4:r.PANLast4,aadhaarLast4:r.AadhaarLast4,photo:investorFilePreview_(r.PhotoFileId),panDocument:investorFilePreview_(r.PANFileId),aadhaarDocument:investorFilePreview_(r.AadhaarFileId),kycStatus:r.KYCStatus,agreementVersion:r.AgreementVersion,agreementAcceptedAt:r.AgreementAcceptedAt,agreementName:r.AgreementName,status:r.Status,createdAt:r.CreatedAt};}
function investorMe_(input){return{investor:investorPublic_(investorSession_(input.token))};}
function investorDashboard_(input){
 var investor=investorSession_(input.token),id=investor.InvestorID;
 var ledger=coreReadRows_('InvestmentLedger').filter(function(x){return String(x.InvestorID)===String(id);}).sort(function(a,b){return new Date(b.EffectiveAt||b.CreatedAt).getTime()-new Date(a.EffectiveAt||a.CreatedAt).getTime();});
  var accounts=coreReadRows_('InvestmentAccounts').filter(function(x){return String(x.InvestorID)===String(id);}).sort(function(a,b){return new Date(b.CreatedAt||0).getTime()-new Date(a.CreatedAt||0).getTime();});
 var total=0,income=0,withdrawn=0;ledger.forEach(function(x){if(String(x.Status).toUpperCase()!=='CONFIRMED')return;var amount=Number(x.Amount||0);if(x.EntryType==='INVESTMENT')total+=amount;else if(x.EntryType==='INCOME')income+=amount;else if(x.EntryType==='WITHDRAWAL'||x.EntryType==='EXIT')withdrawn+=amount;});
 return{investor:investorPublic_(investor),summary:{invested:total,income:income,withdrawn:withdrawn,netPosition:total+income-withdrawn},ledger:ledger.slice(0,100).map(function(x){return{ledgerId:x.LedgerID,entryType:x.EntryType,productType:String(x.ProductType||'').toUpperCase(),amount:Number(x.Amount||0),currency:x.Currency||'INR',status:x.Status,reference:x.Reference,description:x.Description,effectiveAt:x.EffectiveAt||x.CreatedAt};}),accounts:accounts.map(function(x){return{accountId:x.AccountID,productType:x.ProductType,tenureMonths:Number(x.TenureMonths||0),payoutFrequency:x.PayoutFrequency,amountReceived:Number(x.AmountReceived||0),currency:x.Currency||'INR',ratePercent:Number(x.RatePercent||0),startDate:x.StartDate,maturityDate:x.MaturityDate,status:x.Status,paymentId:x.PaymentID,createdAt:x.CreatedAt};}),requests:coreReadRows_('InvestmentRequests').filter(function(x){return String(x.InvestorID)===String(id);}).slice(-50).reverse()};
}

function investorProfileChangeRequest_(input){var inv=investorSession_(input.token),field=String(input.field||'').toUpperCase(),value=String(input.value||'').trim();if(['MOBILE','BANK'].indexOf(field)<0)throw new Error('Unsupported profile field.');if(field==='MOBILE'&&!/^[6-9][0-9]{9}$/.test(value))throw new Error('Enter a valid 10-digit mobile number.');if(field==='BANK'){var b=input.bank||{},account=String(b.account||'').replace(/\s/g,''),ifsc=String(b.ifsc||'').toUpperCase(),bank=String(b.name||'').trim();if(!bank||account.length<8||account.length>20||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))throw new Error('Enter valid bank name, account number and IFSC.');value=JSON.stringify({name:bank,account:account,ifsc:ifsc,upiId:String(b.upiId||'').trim()});}var otp=investOtp_(),id=investId_('TCI_OTP');coreAppendObject_('InvestorOtpChallenges',{ChallengeID:id,Email:inv.Email,Purpose:'PROFILE_'+field,OTPHash:coreHash_(id+':'+otp),ExpiresAt:new Date(Date.now()+300000).toISOString(),Attempts:0,Status:'PENDING',CreatedAt:investNow_(),UsedAt:'',InvestorID:inv.InvestorID,TargetValue:value});MailApp.sendEmail({to:inv.Email,subject:'Trusted Circle Invest · Profile change verification',name:'Trusted Circle Invest',body:'Your OTP to verify this profile change is '+otp+'. It expires in five minutes.'});return{challengeId:id};}
function investorProfileChangeVerify_(input){var inv=investorSession_(input.token),id=String(input.challengeId||''),otp=String(input.otp||''),row=coreFindById_('InvestorOtpChallenges','ChallengeID',id);if(!row||row.Status!=='PENDING'||row.InvestorID!==inv.InvestorID||row.Purpose.indexOf('PROFILE_')!==0)throw new Error('Profile verification is not active.');if(new Date(row.ExpiresAt).getTime()<Date.now())throw new Error('OTP expired. Request another code.');var attempts=Number(row.Attempts||0);if(attempts>=5)throw new Error('Too many incorrect attempts.');if(coreHash_(id+':'+otp)!==String(row.OTPHash)){coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Attempts:attempts+1});throw new Error('Incorrect OTP.');}var field=row.Purpose.substring(8),patch={UpdatedAt:investNow_()};if(field==='MOBILE')patch.Mobile=row.TargetValue;else if(field==='BANK'){var b=JSON.parse(row.TargetValue);patch.BankName=investSafeText_(b.name);patch.BankAccountLast4=b.account.slice(-4);patch.IFSC=b.ifsc;patch.UPIId=investSafeText_(b.upiId);}else throw new Error('Unsupported profile field.');coreUpdateById_('Investors','InvestorID',inv.InvestorID,patch);coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Status:'USED',UsedAt:investNow_()});coreAppendAudit_(inv.Email,'INVESTOR_PROFILE_'+field+'_UPDATED','INVESTOR',inv.InvestorID,'SUCCESS',{});return{updated:true};}
function investorEmailChangeRequest_(input){var inv=investorSession_(input.token),step=String(input.step||'OLD').toUpperCase(),email=step==='OLD'?inv.Email:investEmail_(input.email);if(['OLD','NEW'].indexOf(step)<0)throw new Error('Invalid email verification step.');if(step==='NEW'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid new email address.');if(step==='NEW'&&coreReadRows_('Investors').some(function(x){return x.InvestorID!==inv.InvestorID&&investEmail_(x.Email)===email;}))throw new Error('That email is already registered.');var otp=investOtp_(),id=investId_('TCI_OTP');coreAppendObject_('InvestorOtpChallenges',{ChallengeID:id,Email:email,Purpose:'EMAIL_'+step,OTPHash:coreHash_(id+':'+otp),ExpiresAt:new Date(Date.now()+300000).toISOString(),Attempts:0,Status:'PENDING',CreatedAt:investNow_(),UsedAt:'',InvestorID:inv.InvestorID,TargetValue:step==='NEW'?email:''});MailApp.sendEmail({to:email,subject:'Trusted Circle Invest · Email change verification',name:'Trusted Circle Invest',body:'Your OTP to verify your email change is '+otp+'. It expires in five minutes.'});return{challengeId:id,step:step};}
function investorEmailChangeVerify_(input){var inv=investorSession_(input.token),id=String(input.challengeId||''),otp=String(input.otp||''),row=coreFindById_('InvestorOtpChallenges','ChallengeID',id);if(!row||row.Status!=='PENDING'||row.InvestorID!==inv.InvestorID||['EMAIL_OLD','EMAIL_NEW'].indexOf(row.Purpose)<0)throw new Error('Email verification is not active.');if(new Date(row.ExpiresAt).getTime()<Date.now())throw new Error('OTP expired. Request another code.');var attempts=Number(row.Attempts||0);if(attempts>=5)throw new Error('Too many incorrect attempts.');if(coreHash_(id+':'+otp)!==String(row.OTPHash)){coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Attempts:attempts+1});throw new Error('Incorrect OTP.');}coreUpdateById_('InvestorOtpChallenges','ChallengeID',id,{Status:'USED',UsedAt:investNow_()});if(row.Purpose==='EMAIL_OLD')return{verified:true,nextStep:'NEW'};var email=investEmail_(row.TargetValue||row.Email);if(coreReadRows_('Investors').some(function(x){return x.InvestorID!==inv.InvestorID&&investEmail_(x.Email)===email;}))throw new Error('That email is already registered.');coreUpdateById_('Investors','InvestorID',inv.InvestorID,{Email:email,UpdatedAt:investNow_()});coreAppendAudit_(inv.Email,'INVESTOR_EMAIL_UPDATED','INVESTOR',inv.InvestorID,'SUCCESS',{});return{verified:true,updated:true,email:email};}

function investorLogout_(input){
 var hash=coreHash_(String(input.token||'')),rows=coreReadRows_('InvestorSessions');for(var i=rows.length-1;i>=0;i--)if(rows[i].TokenHash===hash&&rows[i].Status==='ACTIVE'){coreUpdateById_('InvestorSessions','SessionID',rows[i].SessionID,{Status:'REVOKED'});break;}return{loggedOut:true};
}
/**
 * Record a healthy Investment connector only after an authenticated read of the
 * investment database succeeds. This is a health check, not a payment status.
 */
function investmentMarkConnectorHealthy_(){
 investSheetReady_();
 var sheetName=CORE_CONFIG.SHEETS.INTEGRATIONS;
 var sheet=coreSpreadsheet_().getSheetByName(sheetName);
 if(!sheet)throw new Error('Core IntegrationRegistry is missing. Run setupCore() first.');
 var now=investNow_(),id='INT_INVESTMENT';
 var patch={BusinessID:'INVESTMENT',IntegrationName:'Trusted Circle Invest connector',AuthMode:'CORE_SESSION',Status:'HEALTHY',LastHealthCheckAt:now,LastError:'',UpdatedAt:now};
 var existing=coreFindById_(sheetName,'IntegrationID',id);
 if(existing)coreUpdateById_(sheetName,'IntegrationID',id,patch);
 else coreAppendObject_(sheetName,Object.assign({IntegrationID:id,EndpointReference:'Trusted Circle Core Apps Script',CreatedAt:now},patch));
 return{status:'HEALTHY',lastHealthCheckAt:now};
}

function investmentAdminSummary_(input){
 coreAuthenticate_(input.token);investSheetReady_();
 var investors=coreReadRows_('Investors'),ledger=coreReadRows_('InvestmentLedger'),pending=investors.filter(function(x){return x.KYCStatus!=='VERIFIED';}).length;
 var invested=0,income=0,exits=0;ledger.forEach(function(x){if(x.Status!=='CONFIRMED')return;var a=Number(x.Amount||0);if(x.EntryType==='INVESTMENT')invested+=a;else if(x.EntryType==='INCOME')income+=a;else if(x.EntryType==='EXIT'||x.EntryType==='WITHDRAWAL')exits+=a;});
 investmentMarkConnectorHealthy_();
 return{investorCount:investors.length,pendingKyc:pending,verifiedKyc:investors.length-pending,totalInvested:invested,totalIncome:income,totalExits:exits,ledgerEntries:ledger.length};
}
function investmentAdminInvestors_(input){
 coreAuthenticate_(input.token);investSheetReady_();
 var investors=coreReadRows_('Investors');
 investmentMarkConnectorHealthy_();
 return{investors:investors.map(function(x){return{investorId:x.InvestorID,fullName:x.FullName,email:x.Email,mobile:x.Mobile,kycStatus:x.KYCStatus,status:x.Status,createdAt:x.CreatedAt,panLast4:x.PANLast4,aadhaarLast4:x.AadhaarLast4,photoFileId:x.PhotoFileId,panFileId:x.PANFileId,aadhaarFileId:x.AadhaarFileId};}).reverse()};
}

function investmentAdminReviewKyc_(input){
 var owner=coreAuthenticate_(input.token),id=String(input.investorId||''),decision=String(input.decision||'').toUpperCase(),note=String(input.note||'').trim().slice(0,500);
 if(['VERIFIED','REJECTED','PENDING_REVIEW'].indexOf(decision)<0)throw new Error('Invalid KYC decision.');
 var row=coreFindById_('Investors','InvestorID',id);if(!row)throw new Error('Investor not found.');
 coreUpdateById_('Investors','InvestorID',id,{KYCStatus:decision,UpdatedAt:investNow_()});
 coreAppendAudit_(owner.Email,'INVESTOR_KYC_'+decision,'INVESTOR',id,'SUCCESS',{note:note});
 return{investorId:id,kycStatus:decision};
}


function investmentAdminSetInvestorStatus_(input){
 var owner=coreAuthenticate_(input.token),id=String(input.investorId||''),status=String(input.status||'').toUpperCase(),note=String(input.note||'').trim().slice(0,500);
 if(['ACTIVE','INACTIVE'].indexOf(status)<0)throw new Error('Invalid investor account status.');
 if(!note)throw new Error('An audit reason is required.');
 var row=coreFindById_('Investors','InvestorID',id);if(!row)throw new Error('Investor not found.');
 coreUpdateById_('Investors','InvestorID',id,{Status:status,UpdatedAt:investNow_()});
 coreAppendAudit_(owner.Email,'INVESTOR_ACCOUNT_'+status,'INVESTOR',id,'SUCCESS',{note:note});
 return{investorId:id,status:status};
}


/** Server-side indicative date/interest quote. Does not create an investment or payment. */
function investmentQuote_(input){
 var product=String(input.product||'').toUpperCase(),tenure=Number(input.tenure),amount=Number(input.amount),frequency=String(input.payout||'').toUpperCase();
 var rates={3:9,6:10,9:11,12:12},rate=rates[tenure],interval={MONTHLY:1,QUARTERLY:3,YEARLY:12}[frequency];
 if(product!=='FD'||!rate||!interval)throw new Error('Only Fixed Deposit is currently available.');
 if(amount!==5&&[1000,2000,3000,4000,5000].indexOf(amount)===-1)throw new Error('FD amount must be ₹1,000, ₹2,000, ₹3,000, ₹4,000 or ₹5,000.');
 // The start date is system-generated (today); accept ISO date or ISO datetime
 // payloads and validate numeric calendar parts without browser locale parsing.
 var startText=String(input.startDate||'').trim();
 if(!startText){var now= new Date();startText=Utilities.formatDate(now,Session.getScriptTimeZone(),'yyyy-MM-dd');}
 var match=startText.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
 if(!match)throw new Error('Unable to determine today’s investment start date. Please refresh and try again.');
 var year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 if(year<2000||year>2100||month<1||month>12||day<1||day>31)throw new Error('Unable to determine today’s investment start date. Please refresh and try again.');
 var start=new Date(year,month-1,day);
 if(start.getFullYear()!==year||start.getMonth()!==month-1||start.getDate()!==day)throw new Error('Unable to determine today’s investment start date. Please refresh and try again.');
 startText=Utilities.formatDate(start,Session.getScriptTimeZone(),'yyyy-MM-dd');
 function dateText(d){return d.toISOString().slice(0,10);}
 var maturity=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+tenure,25)),dates=[],step=interval;
 while(step<tenure){dates.push(dateText(new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+step,25))));step+=interval;}
 dates.push(dateText(maturity));
 var interest=product==='FD'?amount*rate*tenure/1200:amount*rate/1200*(tenure*(tenure+1)/2);
 var contribution=product==='FD'?amount:amount*tenure,perCycle=product==='FD'?amount*rate*Math.min(interval,tenure)/1200:interest/dates.length;
 return{product:product,tenure:tenure,amount:amount,rate:rate,payout:frequency,startDate:startText,maturityDate:dateText(maturity),payoutDates:dates,estimatedInterest:Math.round(interest*100)/100,estimatedPayout:Math.round(perCycle*100)/100,totalContribution:contribution,indicativeTotal:Math.round((contribution+interest)*100)/100,calculationBasis:'Annual simple interest; indicative only'};
}


/** Creates a pending request. Payment Buttons must pass request ID in payment.notes.tc_investment_request_id. */
function investmentCreatePaymentRequest_(input){
 var inv=investorSession_(input.token);
 if(String(inv.KYCStatus||'').toUpperCase()!=='VERIFIED')throw new Error('KYC must be verified before investment payment.');
 if(String(inv.Status||'').toUpperCase()!=='ACTIVE')throw new Error('Investor account is inactive.');
 var quote=investmentQuote_(input),buttonMap={5:'pl_U3C2KDYnDEMEL9',1000:'pl_U3CGJEPZ8hyjJu',2000:'pl_U3E9UYnKxtPVtl',3000:'pl_UI9HeDdOVJdoYP',4000:'pl_UI9K2QZSmdYJ6k',5000:'pl_UIIGeKd8baypv0'};
 if(!Object.prototype.hasOwnProperty.call(buttonMap,quote.amount))throw new Error('No configured Razorpay Payment Button exists for this amount.');
 var requestId=investId_('TCI_PAY'),now=investNow_();
 coreAppendObject_('InvestmentPayments',{RequestID:requestId,InvestorID:inv.InvestorID,ProductType:quote.product,TenureMonths:quote.tenure,PayoutFrequency:quote.payout,Amount:quote.amount,Currency:'INR',PaymentButtonID:buttonMap[quote.amount],PaymentID:'',EventID:'',Status:'PENDING_PAYMENT',InvestorEmail:investEmail_(inv.Email),InvestorMobile:String(inv.Mobile||''),StartDate:quote.startDate,MaturityDate:quote.maturityDate,RatePercent:quote.rate,CreatedAt:now,UpdatedAt:now,FailureReason:''});
 return{requestId:requestId,amount:quote.amount,currency:'INR',paymentButtonId:buttonMap[quote.amount],status:'PENDING_PAYMENT',requiredPaymentNote:{name:'tc_investment_request_id',value:requestId},message:'Pending payment created. Payment is not yet credited.'};
}

/** Called by the dedicated Lambda only after Razorpay HMAC signature verification. */
/** Investor-scoped payment status. Only the owning investor can read a request. */
function investmentPaymentStatus_(input){
 var inv=investorSession_(input.token),requestId=String(input.requestId||'');
 if(!requestId)throw new Error('Payment request reference is required.');
 var request=coreFindById_('InvestmentPayments','RequestID',requestId);
 if(!request||String(request.InvestorID)!==String(inv.InvestorID))throw new Error('Payment request not found.');
 var ledger=null;
 if(String(request.Status)==='CONFIRMED'){
  var rows=coreReadRows_('InvestmentLedger');
  for(var i=rows.length-1;i>=0;i--)if(String(rows[i].InvestorID)===String(inv.InvestorID)&&String(rows[i].Reference)===String(request.PaymentID)&&String(rows[i].Status)==='CONFIRMED'){ledger={ledgerId:rows[i].LedgerID,reference:rows[i].Reference,amount:Number(rows[i].Amount||0),effectiveAt:rows[i].EffectiveAt||rows[i].CreatedAt};break;}
 }
 return{requestId:requestId,status:String(request.Status||'PENDING_PAYMENT'),paymentId:String(request.PaymentID||''),amount:Number(request.Amount||0),failureReason:String(request.FailureReason||''),ledger:ledger};
}

function investmentRazorpayWebhook_(input){
 var expected=PropertiesService.getScriptProperties().getProperty('INVESTMENT_RAZORPAY_INTERNAL_SECRET');
 if(!expected||String(input.webhookSecret||'')!==expected)throw new Error('Invalid Investment webhook authorization.');
 var p=input.payment||{},event=String(input.event||'').toLowerCase(),eventId=String(input.eventId||''),paymentId=String(p.id||''),requestId=String((p.notes||{}).tc_investment_request_id||'');
 if(!eventId||!paymentId)throw new Error('Webhook event ID and payment ID are required.');
 var lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  if(coreReadRows_('InvestmentWebhookEvents').some(function(x){return String(x.EventID)===eventId&&String(x.ProcessingStatus)==='CREDITED';}))return{duplicate:true,credited:false};
  var status='REVIEW_REQUIRED',reason='',request=null;
  if(event!=='payment.captured'||String(p.status||'').toLowerCase()!=='captured')reason='Only captured payments can be credited.';
  else{
   if(requestId){
    request=coreFindById_('InvestmentPayments','RequestID',requestId);
    if(!request)reason='Investment request not found.';
   }else{
    // Payment Buttons cannot reliably inject a per-request ID into payment.notes.
    // Correlate only when email + exact amount + payment timestamp identify ONE pending request.
    var paidAt=Number(p.createdAt||0)*1000,allRequests=coreReadRows_('InvestmentPayments');
    var candidates=allRequests.filter(function(x){
     if(String(x.Status)!=='PENDING_PAYMENT'||Number(x.Amount)!==Number(p.amount)/100||investEmail_(x.InvestorEmail)!==investEmail_(p.email))return false;
     var requestedAt=new Date(x.CreatedAt).getTime();
     return paidAt>0&&isFinite(requestedAt)&&Math.abs(paidAt-requestedAt)<=30*60*1000;
    });
    if(candidates.length===1){request=candidates[0];requestId=String(request.RequestID);}
    else reason=candidates.length?'Multiple pending requests match this payment; manual review is required.':'Payment Button did not provide a request note and no unique recent request matched.';
   }
   if(!reason&&!request)reason='Investment request not found.';
   else if(!reason&&request.Status!=='PENDING_PAYMENT')reason='Investment request is not pending.';
   else if(!reason&&Number(p.amount)!==Number(request.Amount)*100)reason='Captured amount does not match request.';
   else if(!reason&&(String(p.currency||'').toUpperCase()!=='INR'||String(request.Currency)!=='INR'))reason='Currency mismatch.';
   else if(!reason&&investEmail_(p.email)!==investEmail_(request.InvestorEmail))reason='Payer email does not match investor email.';
   else if(!reason&&coreReadRows_('InvestmentPayments').some(function(x){return String(x.PaymentID)===paymentId&&paymentId!=='';}))reason='Payment ID already used.';
   else if(!reason&&coreReadRows_('InvestmentAccounts').some(function(x){return String(x.PaymentID)===paymentId&&paymentId!=='';}))reason='Payment is already linked to an investment account.';
  }
  if(!reason&&request){
   var now=investNow_();
   var amountReceived=Number(p.amount)/100;
   if(!isFinite(amountReceived)||amountReceived<=0)throw new Error('Captured payment amount is invalid.');
   var accountId=investId_('TCI_ACCOUNT');
   coreAppendObject_('InvestmentAccounts',{AccountID:accountId,InvestorID:request.InvestorID,RequestID:requestId,PaymentID:paymentId,ProductType:request.ProductType,TenureMonths:Number(request.TenureMonths),PayoutFrequency:request.PayoutFrequency,AmountReceived:amountReceived,Currency:'INR',RatePercent:Number(request.RatePercent||0),StartDate:request.StartDate||now.slice(0,10),MaturityDate:request.MaturityDate||'',Status:'ACTIVE',CreatedAt:now});
   coreAppendObject_('InvestmentLedger',{LedgerID:investId_('TCI_LEDGER'),InvestorID:request.InvestorID,EntryType:'INVESTMENT',ProductType:request.ProductType,Amount:amountReceived,Currency:'INR',Status:'CONFIRMED',Reference:paymentId,Description:request.ProductType+' investment · '+request.TenureMonths+' months · captured amount received and verified',EffectiveAt:now,CreatedAt:now,CreatedBy:'RAZORPAY_WEBHOOK'});
   coreUpdateById_('InvestmentPayments','RequestID',requestId,{PaymentID:paymentId,EventID:eventId,Status:'CONFIRMED',AmountReceived:amountReceived,UpdatedAt:now});status='CREDITED';
  }else if(request)coreUpdateById_('InvestmentPayments','RequestID',requestId,{PaymentID:paymentId,EventID:eventId,Status:'REVIEW_REQUIRED',FailureReason:reason,UpdatedAt:investNow_()});
  coreAppendObject_('InvestmentWebhookEvents',{EventID:eventId,PaymentID:paymentId,EventName:event,RequestID:requestId,ProcessingStatus:status,PayloadJSON:JSON.stringify({amount:p.amount,currency:p.currency,status:p.status,email:p.email,contact:p.contact,notes:p.notes||{}}).slice(0,45000),CreatedAt:investNow_()});
  return{credited:status==='CREDITED',status:status,reason:reason||'',requestId:requestId,paymentId:paymentId};
 }finally{lock.releaseLock();}
}
