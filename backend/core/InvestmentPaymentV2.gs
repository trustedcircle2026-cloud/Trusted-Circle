/**
 * Trusted Circle Investment Payment V2.
 * Isolated from V1 payment buttons and V1 webhook secrets.
 * Only Razorpay Orders created by the V2 Lambda can be matched to these requests.
 */
function investmentV2Secret_(){
  var value=PropertiesService.getScriptProperties().getProperty('INVESTMENT_RAZORPAY_INTERNAL_SECRET_V2');
  if(!value)throw new Error('Investment Payment V2 internal secret is not configured.');
  return value;
}
function investmentV2Authorize_(input){
  if(String(input.webhookSecret||'')!==investmentV2Secret_())throw new Error('Invalid Investment Payment V2 internal authorization.');
}
function investmentV2CreateRequest_(input){
  var inv=investorSession_(input.token);
  if(String(inv.KYCStatus||'').toUpperCase()!=='VERIFIED')throw new Error('KYC must be verified before investment payment.');
  if(String(inv.Status||'').toUpperCase()!=='ACTIVE')throw new Error('Investor account is inactive.');
  var quote=investmentQuote_(input);
  if(quote.product!=='FD')throw new Error('Only Fixed Deposit is currently available.');
  var requestId=investId_('TCI_PAY_V2'),now=investNow_();
  coreAppendObject_('InvestmentPaymentsV2',{
    RequestID:requestId,InvestorID:inv.InvestorID,ProductType:quote.product,
    TenureMonths:quote.tenure,PayoutFrequency:quote.payout,Amount:quote.amount,
    Currency:'INR',OrderID:'',PaymentID:'',EventID:'',Status:'CREATING_ORDER',
    InvestorEmail:investEmail_(inv.Email),InvestorMobile:String(inv.Mobile||''),
    StartDate:quote.startDate,MaturityDate:quote.maturityDate,RatePercent:quote.rate,
    CreatedAt:now,UpdatedAt:now,FailureReason:''
  });
  return {requestId:requestId,amount:quote.amount,currency:'INR',
    prefill:{name:String(inv.FullName||''),email:String(inv.Email||''),contact:String(inv.Mobile||'')},
    status:'CREATING_ORDER'};
}
function investmentV2AttachOrder_(input){
  investmentV2Authorize_(input);
  var requestId=String(input.requestId||''),orderId=String(input.orderId||'');
  if(!requestId||!/^order_[A-Za-z0-9]+$/.test(orderId))throw new Error('Valid V2 request and Razorpay order references are required.');
  var row=coreFindById_('InvestmentPaymentsV2','RequestID',requestId);
  if(!row)throw new Error('Investment V2 request not found.');
  if(row.OrderID&&String(row.OrderID)!==orderId)throw new Error('A different Razorpay order is already attached to this request.');
  if(String(row.Status)!=='CREATING_ORDER'&&String(row.Status)!=='PENDING_PAYMENT')throw new Error('Investment V2 request is not open for order attachment.');
  coreUpdateById_('InvestmentPaymentsV2','RequestID',requestId,{OrderID:orderId,Status:'PENDING_PAYMENT',UpdatedAt:investNow_()});
  return {requestId:requestId,orderId:orderId,status:'PENDING_PAYMENT'};
}
function investmentV2PaymentStatus_(input){
  var inv=investorSession_(input.token),requestId=String(input.requestId||'');
  if(!requestId)throw new Error('Payment request reference is required.');
  var row=coreFindById_('InvestmentPaymentsV2','RequestID',requestId);
  if(!row||String(row.InvestorID)!==String(inv.InvestorID))throw new Error('Payment request not found.');
  return {requestId:requestId,status:String(row.Status||'PENDING_PAYMENT'),paymentId:String(row.PaymentID||''),
    orderId:String(row.OrderID||''),amount:Number(row.AmountReceived||row.Amount||0),failureReason:String(row.FailureReason||'')};
}
function investmentV2RazorpayWebhook_(input){
  investmentV2Authorize_(input);
  var p=input.payment||{},event=String(input.event||'').toLowerCase();
  var eventId=String(input.eventId||''),paymentId=String(p.id||''),orderId=String(p.orderId||'');
  if(!eventId||!paymentId||!orderId)throw new Error('V2 webhook event, payment and order IDs are required.');
  if(['payment.captured','payment.failed'].indexOf(event)<0)return {ignored:true,event:event};
  var lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    var events=coreReadRows_('InvestmentWebhookEventsV2');
    if(events.some(function(x){return String(x.EventID)===eventId;}))return {duplicate:true,status:'ALREADY_PROCESSED'};
    var request=coreReadRows_('InvestmentPaymentsV2').filter(function(x){return String(x.OrderID)===orderId;})[0];
    var status='REVIEW_REQUIRED',reason='';
    if(!request)reason='Razorpay order does not match an Investment V2 request.';
    else if(String(request.Status)==='CONFIRMED')return {duplicate:true,status:'CONFIRMED',requestId:request.RequestID};
    else if(event==='payment.failed'){
      status='FAILED';reason='Razorpay reported payment.failed.';
      coreUpdateById_('InvestmentPaymentsV2','RequestID',request.RequestID,{PaymentID:paymentId,EventID:eventId,Status:status,FailureReason:reason,UpdatedAt:investNow_()});
    }else if(String(p.status||'').toLowerCase()!=='captured')reason='Only captured payments can be credited.';
    else if(Number(p.amount)!==Number(request.Amount)*100)reason='Captured amount does not match the V2 request.';
    else if(String(p.currency||'').toUpperCase()!=='INR'||String(request.Currency)!=='INR')reason='Currency mismatch.';
    else if(investEmail_(p.email)!==investEmail_(request.InvestorEmail))reason='Payer email does not match investor email.';
    else if(coreReadRows_('InvestmentPaymentsV2').some(function(x){return String(x.PaymentID)===paymentId&&paymentId!=='';}))reason='Payment ID already used.';
    else if(coreReadRows_('InvestmentAccounts').some(function(x){return String(x.PaymentID)===paymentId&&paymentId!=='';}))reason='Payment is already linked to an investment account.';
    if(!reason&&request&&event==='payment.captured'){
      var now=investNow_(),received=Number(p.amount)/100,accountId=investId_('TCI_ACCOUNT_V2');
      if(!isFinite(received)||received<=0)throw new Error('Captured amount is invalid.');
      coreAppendObject_('InvestmentAccountsV2',{AccountID:accountId,InvestorID:request.InvestorID,RequestID:request.RequestID,
        PaymentID:paymentId,ProductType:request.ProductType,TenureMonths:Number(request.TenureMonths),
        PayoutFrequency:request.PayoutFrequency,AmountReceived:received,Currency:'INR',RatePercent:Number(request.RatePercent||0),
        StartDate:request.StartDate||now.slice(0,10),MaturityDate:request.MaturityDate||'',Status:'ACTIVE',CreatedAt:now});
      coreAppendObject_('InvestmentLedger',{LedgerID:investId_('TCI_LEDGER_V2'),InvestorID:request.InvestorID,
        EntryType:'INVESTMENT',ProductType:request.ProductType,Amount:received,Currency:'INR',Status:'CONFIRMED',
        Reference:paymentId,Description:'V2 verified '+request.ProductType+' investment · '+request.TenureMonths+' months',
        EffectiveAt:now,CreatedAt:now,CreatedBy:'RAZORPAY_WEBHOOK_V2'});
      coreUpdateById_('InvestmentPaymentsV2','RequestID',request.RequestID,{PaymentID:paymentId,EventID:eventId,
        Status:'CONFIRMED',AmountReceived:received,UpdatedAt:now});
      status='CREDITED';
    }else if(request&&status==='REVIEW_REQUIRED'){
      coreUpdateById_('InvestmentPaymentsV2','RequestID',request.RequestID,{PaymentID:paymentId,EventID:eventId,
        Status:'REVIEW_REQUIRED',FailureReason:reason,UpdatedAt:investNow_()});
    }
    coreAppendObject_('InvestmentWebhookEventsV2',{EventID:eventId,PaymentID:paymentId,OrderID:orderId,
      EventName:event,RequestID:request?request.RequestID:'',ProcessingStatus:status,FailureReason:reason,
      PayloadJSON:JSON.stringify({amount:p.amount,currency:p.currency,status:p.status,email:p.email}).slice(0,45000),
      CreatedAt:investNow_()});
    return {credited:status==='CREDITED',status:status,reason:reason,requestId:request?request.RequestID:'',paymentId:paymentId};
  }finally{lock.releaseLock();}
}
