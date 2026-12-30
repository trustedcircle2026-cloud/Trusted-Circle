import {api} from '../api'
const CORE_API_URL=String(import.meta.env.VITE_CORE_API_URL||'').trim()
async function coreRequest(action,params={}){
 if(!CORE_API_URL)throw new Error('Core backend URL is not configured. Complete the Core API deployment first.')
 const response=await fetch(CORE_API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,...params}),credentials:'omit',cache:'no-store'})
 if(!response.ok)throw new Error('Core API request failed ('+response.status+').')
 const json=await response.json()
 if(!json.ok)throw new Error(json.error&&json.error.message||'Core request failed.')
 return json.data
}
export const coreApi={
 configured:!!CORE_API_URL,
 login:(email,password)=>CORE_API_URL?coreRequest('coreLogin',{email,password}):api.adminLogin(email,password),
 verifyOtp:(challengeId,otp)=>CORE_API_URL?coreRequest('coreVerifyOtp',{challengeId,otp}):Promise.reject(new Error('Email verification is available after the Core backend is deployed.')),
 dashboard:token=>CORE_API_URL?coreRequest('coreDashboard',{token}):api.adminDashboard(token),
 shoppingSnapshot:token=>coreRequest('coreShoppingSnapshot',{token}),
 shoppingAdmin:(token,operation,args={})=>coreRequest('coreShoppingAdmin',{token,operation,args}),
 me:token=>CORE_API_URL?coreRequest('coreMe',{token}):api.adminDashboard(token).then(result=>result.admin),
 logout:token=>CORE_API_URL?coreRequest('coreLogout',{token}):api.logout(token),
 registry:(token,registry)=>coreRequest('coreRegistry',{token,registry}),
 setupChecklist:token=>coreRequest('coreSetupChecklist',{token}),
 updateBusiness:(token,businessId,fields)=>coreRequest('coreUpdateBusiness',{token,businessId,...fields}),
 reviewApproval:(token,approvalId,decision,reason)=>coreRequest('coreReviewApproval',{token,approvalId,decision,reason}),
 markNotificationRead:(token,notificationId)=>coreRequest('coreMarkNotificationRead',{token,notificationId}),
 recordAudit:(token,actionName,entityType='CORE',entityId='',note='')=>coreRequest('coreRecordAudit',{token,actionName,entityType,entityId,note}),
 investmentSummary:token=>coreRequest('investmentAdminSummary',{token}),
 investmentInvestors:token=>coreRequest('investmentAdminInvestors',{token}),
 investmentReviewKyc:(token,investorId,decision,note='')=>coreRequest('investmentAdminReviewKyc',{token,investorId,decision,note}),
 investmentSetInvestorStatus:(token,investorId,status,note='')=>coreRequest('investmentAdminSetInvestorStatus',{token,investorId,status,note})
}
