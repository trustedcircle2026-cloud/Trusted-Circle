/** Trusted Circle Core Web App API. Deploy as a Web App after setupCore(). */
function doGet(e) {
  try {
    var action=String(e&&e.parameter&&e.parameter.action||'health');
    if(action==='health') return coreJson_({ok:true,data:{service:CORE_CONFIG.APP_NAME,status:'ok',version:CORE_CONFIG.VERSION}});
    return coreJson_({ok:false,error:{message:'Use POST for Core API actions.'}});
  } catch(error) { return coreJson_({ok:false,error:{message:String(error&&error.message||error)}}); }
}
function doPost(e) {
  try {
    var body=e&&e.postData?String(e.postData.contents||''):'';
    var input=body?JSON.parse(body):(e&&e.parameter||{});
    var result,action=String(input.action||'');
    switch(action) {
      case 'investorRequestOtp': result=investorRequestOtp_(input); break;
      case 'investorVerifyOtp': result=investorVerifyOtp_(input); break;
      case 'investorRegister': result=investorRegister_(input); break;
      case 'investorLoginOtp': result=investorLoginOtp_(input); break;
      case 'investorMe': result=investorMe_(input); break;
      case 'investorDashboard': result=investorDashboard_(input); break;
      case 'investorProfileChangeRequest': result=investorProfileChangeRequest_(input); break;
      case 'investorProfileChangeVerify': result=investorProfileChangeVerify_(input); break;
      case 'investorEmailChangeRequest': result=investorEmailChangeRequest_(input); break;
      case 'investorEmailChangeVerify': result=investorEmailChangeVerify_(input); break;
      case 'investmentQuote': result=investmentQuote_(input); break;
      case 'investmentCreatePaymentRequest': result=investmentCreatePaymentRequest_(input); break;
      case 'investmentPaymentStatus': result=investmentPaymentStatus_(input); break;
      case 'investmentRazorpayWebhook': result=investmentRazorpayWebhook_(input); break;
      case 'investmentV2CreateRequest': result=investmentV2CreateRequest_(input); break;
      case 'investmentV2AttachOrder': result=investmentV2AttachOrder_(input); break;
      case 'investmentV2PaymentStatus': result=investmentV2PaymentStatus_(input); break;
      case 'investmentV2RazorpayWebhook': result=investmentV2RazorpayWebhook_(input); break;
      case 'investorLogout': result=investorLogout_(input); break;
      case 'investmentAdminSummary': result=investmentAdminSummary_(input); break;
      case 'investmentAdminInvestors': result=investmentAdminInvestors_(input); break;
      case 'investmentAdminReviewKyc': result=investmentAdminReviewKyc_(input); break;
      case 'investmentAdminSetInvestorStatus': result=investmentAdminSetInvestorStatus_(input); break;

      case 'coreLogin': result=coreLogin_(input); break;
      case 'coreVerifyOtp': result=coreVerifyOtp_(input); break;
      case 'coreDashboard': result=coreDashboard_(input); break;
      case 'coreShoppingSnapshot': result=coreShoppingSnapshot_(input); break;
      case 'coreShoppingAdmin': result=coreShoppingAdmin_(input); break;
      case 'coreRegistry': result=coreRegistry_(input); break;
      case 'coreSetupChecklist': coreAuthenticate_(input.token); result={items:coreSetupChecklist_()}; break;
      case 'coreUpdateBusiness': result=coreUpdateBusiness_(input); break;
      case 'coreReviewApproval': result=coreReviewApproval_(input); break;
      case 'coreMarkNotificationRead': result=coreMarkNotificationRead_(input); break;
      case 'coreRecordAudit': result=coreRecordAudit_(input); break;
      case 'coreLogout': result=coreLogout_(input.token); break;
      case 'coreMe':
        var owner=coreAuthenticate_(input.token);
        result={email:owner.Email,name:owner.DisplayName,role:'SUPER_OWNER'};
        break;
      default: throw new Error('Unknown Core API action.');
    }
    return coreJson_({ok:true,data:result,error:null,timestamp:new Date().toISOString()});
  } catch(error) {
    console.error(error&&error.stack||error);
    return coreJson_({ok:false,data:null,error:{code:'CORE_REQUEST_FAILED',message:String(error&&error.message||'Core request failed.')},timestamp:new Date().toISOString()});
  }
}
