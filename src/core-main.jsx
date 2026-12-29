import React,{useEffect,useState} from 'react'
import ReactDOM from 'react-dom/client'
import {coreApi} from './core/core-api'
import './core/core.css'

const SESSION_KEY='tc_core_session'
const USER_KEY='tc_core_user'
const ADMIN_EMAIL='trustedcircle2026@gmail.com'
const LOGO='https://raw.githubusercontent.com/trustedcircle2026-cloud/Trusted-Circle/main/Logo%20new.jpg'
const units=[
 {id:'SHOPPING',name:'Shopping & Gift Vouchers',detail:'Orders, customers, vouchers and collections',tag:'Commerce',mark:'S'},
 {id:'MONEY_WALLET',name:'Money Wallet',detail:'Funding, withdrawals and wallet ledger',tag:'Wallet',mark:'W'},
 {id:'CASHBACK_WALLET',name:'Cashback Wallet',detail:'Cashback balances and redemption requests',tag:'Wallet',mark:'C'},
 {id:'BOOKS',name:'Books & Accounting',detail:'Accounts, income, expenses and reconciliation',tag:'Finance',mark:'B'},
 {id:'AGENT_BUSINESS',name:'Agent Business',detail:'Agents, clients, policies and receivables',tag:'Business',mark:'A'},
 {id:'OPERATIONS_ERP',name:'Operations ERP',detail:'Operational worklists and administration',tag:'Operations',mark:'O'},
 {id:'TRADERS',name:'Traders',detail:'Trading accounts, capital and performance',tag:'Business',mark:'T'}
]
const nav=['Command Centre','Business Management','Finance & Treasury','People & Access','Operations','Approval Centre','Analytics & Reports','Risk & Compliance','Integrations & Health','Core Settings']
const navIcons=['◫','◉','₹','♙','⌘','✓','▥','◇','⌁','⚙']

function CoreApp(){
 const [token,setToken]=useState(()=>sessionStorage.getItem(SESSION_KEY)||'')
 const [user,setUser]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(USER_KEY)||'null')}catch{return null}})
 const [email,setEmail]=useState(ADMIN_EMAIL),[password,setPassword]=useState('')
 const [showPassword,setShowPassword]=useState(false),[loading,setLoading]=useState(false)
 const [error,setError]=useState(''),[notice,setNotice]=useState('')
 const [active,setActive]=useState('Command Centre'),[lastChecked,setLastChecked]=useState(''),[dashboard,setDashboard]=useState(null),[loginStep,setLoginStep]=useState('credentials'),[challengeId,setChallengeId]=useState(''),[otp,setOtp]=useState('')
 useEffect(()=>{
  if(!token)return
  let cancelled=false
  ;(async()=>{try{
   const result=await coreApi.dashboard(token)
   if(cancelled)return
   const admin=result&&(result.owner||result.admin)
   if(!admin)throw new Error('Session validation failed.')
   setUser(admin);sessionStorage.setItem(USER_KEY,JSON.stringify(admin));setDashboard(result);setLastChecked(new Date().toLocaleTimeString())
  }catch(e){
   if(cancelled)return
   sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(USER_KEY);setToken('');setUser(null)
   setError('Your administrator session has expired. Please sign in again.')
  }})()
  return()=>{cancelled=true}
 },[])
 async function signIn(event){
  event.preventDefault();setLoading(true);setError('')
  try{
   let result
   if(loginStep==='otp'){
    result=await coreApi.verifyOtp(challengeId,otp)
   }else{
    result=await coreApi.login(email.trim(),password)
    if(result&&result.requiresOtp){setChallengeId(result.challengeId);setLoginStep('otp');setPassword('');setNotice('A verification code has been sent to your administrator email.');return}
   }
   const account=result&&result.user||{}
   if(['ADMIN','SUPER_OWNER'].indexOf(String(account.role||account.Role||'').toUpperCase())<0)throw new Error('This account is not authorized for Core.')
   if(String(account.email||account.Email||email).toLowerCase()!==ADMIN_EMAIL)throw new Error('This administrator account is not authorized for Core.')
   const session=result&&result.session&&result.session.token
   if(!session)throw new Error('Authentication service did not return a valid session.')
   sessionStorage.setItem(SESSION_KEY,session);sessionStorage.setItem(USER_KEY,JSON.stringify(account))
   setToken(session);setUser(account);setPassword('');setNotice('Administrator sign-in successful.');setLastChecked(new Date().toLocaleTimeString())
   try{const summary=await coreApi.dashboard(session);setDashboard(summary);setUser(summary.owner||summary.admin||account);sessionStorage.setItem(USER_KEY,JSON.stringify(summary.owner||summary.admin||account))}catch{}
  }catch(e){setError(e&&e.message||'Unable to sign in. Please try again.')}
  finally{setLoading(false)}
 }
 async function signOut(){
  const current=token
  sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(USER_KEY)
  setToken('');setUser(null);setActive('Command Centre');setNotice('')
  if(current){try{await coreApi.logout(current)}catch{}}
 }
 if(!token||!user)return <Login email={email} setEmail={setEmail} password={password} setPassword={setPassword} showPassword={showPassword} setShowPassword={setShowPassword} loading={loading} error={error} onSubmit={signIn} loginStep={loginStep} setLoginStep={setLoginStep} otp={otp} setOtp={setOtp}/>
 return <div className="core-app">
  <aside className="core-sidebar">
   <a className="core-brand" href="./Core.html"><img src={LOGO} alt="Trusted Circle"/><span><strong>Trusted Circle</strong><small>CORE</small></span></a>
   <div className="core-nav-label">EXECUTIVE WORKSPACE</div>
   {nav.map((item,i)=><button key={item} className={'core-nav-item '+(active===item?'active':'')} onClick={()=>setActive(item)}><span className="core-nav-icon">{navIcons[i]}</span>{item}{item==='Approval Centre'&&<i>0</i>}</button>)}
   <div className="core-sidebar-bottom"><div className="core-secure"><span></span>Authenticated admin session</div><button className="core-logout" onClick={signOut}>↗ <span>Sign out</span></button></div>
  </aside>
  <main className="core-main">
   <header className="core-topbar"><div><span className="core-breadcrumb">TRUSTED CIRCLE</span><span className="core-slash">/</span><strong>{active}</strong></div><div className="core-top-user"><span className="core-live-dot"></span><span>Super Owner</span><b>{String(user.name||user.Name||user.email||'A').charAt(0).toUpperCase()}</b></div></header>
   <section className="core-content">
    <div className="core-welcome"><div><div className="core-eyebrow">PRIVATE EXECUTIVE WORKSPACE</div><h1>{active==='Command Centre'?'Good to have you back.':active}</h1><p>{active==='Command Centre'?'A consolidated view of your Trusted Circle businesses, controls and financial operations.':'Centralized oversight for '+active.toLowerCase()+'.'}</p></div><div className="core-date"><span>ACCESS STATUS</span><strong><i></i> Secure session active</strong><small>{lastChecked?'Verified '+lastChecked:'Administrator authenticated'}</small></div></div>
    {notice&&<div className="core-notice">{notice}<button onClick={()=>setNotice('')}>Dismiss</button></div>}
    <div className="core-section-heading"><div><span>GROUP OVERVIEW</span><h2>Business systems</h2></div><span className="core-count">07 BUSINESS AREAS</span></div>
    <div className="core-unit-grid">{units.map((unit,index)=>{const connection=(dashboard&&dashboard.integrations||[]).find(item=>item.BusinessID===unit.id);const status=connection?connection.Status:'PENDING_SETUP';return <article className="core-unit-card" key={unit.name}><div className={'core-unit-mark mark-'+index}>{unit.mark}</div><div className="core-unit-tag">{unit.tag}</div><h3>{unit.name}</h3><p>{unit.detail}</p><div className="core-unit-foot"><span>{status.replace(/_/g,' ').toLowerCase()}</span><b>→</b></div></article>})}</div>
    <div className="core-bottom-grid"><article className="core-info-card"><div className="core-info-icon">✓</div><div><span>ACCESS CONTROL</span><h3>Owner-only access</h3><p>Core uses the existing Trusted Circle administrator credentials. The password is verified by the existing backend and is never stored in this page.</p></div></article><article className="core-info-card"><div className="core-info-icon orange">⌁</div><div><span>INTEGRATION STATUS</span><h3>Business connections are next</h3><p>Each business system will be connected through a server-side integration layer with health checks, source references and audit records.</p></div></article></div>
    <footer className="core-footer"><span>© {new Date().getFullYear()} Trusted Circle · Core</span><span>PRIVATE EXECUTIVE WORKSPACE</span></footer>
   </section>
  </main>
 </div>
}

function Login({email,setEmail,password,setPassword,showPassword,setShowPassword,loading,error,onSubmit,loginStep,setLoginStep,otp,setOtp}){
 return <div className="core-login-shell">
  <section className="core-login-story"><a className="core-brand core-brand-light" href="./Core.html"><img src={LOGO} alt="Trusted Circle"/><span><strong>Trusted Circle</strong><small>CORE</small></span></a><div className="core-story-copy"><span className="core-story-kicker">PRIVATE EXECUTIVE WORKSPACE</span><h1>One circle.<br/>A clearer view<br/>of everything.</h1><p>One secure command workspace for group oversight, financial visibility and controlled operations across Trusted Circle.</p><div className="core-story-pills"><span>Group visibility</span><span>Owner-led control</span><span>Connected systems</span></div></div><div className="core-story-foot">PRIVATE BY DESIGN <span>·</span> TRUSTED CIRCLE CORE</div></section>
  <main className="core-login-main"><div className="core-login-card"><div className="core-login-mobile-brand"><img src={LOGO} alt="Trusted Circle"/><strong>Trusted Circle</strong></div><div className="core-login-kicker"><i></i> SUPER OWNER ACCESS</div><h2>{loginStep==='otp'?'Verify your sign-in':'Welcome to Core'}</h2><p className="core-login-intro">{loginStep==='otp'?'Enter the six-digit code sent to your administrator email. It expires in five minutes.':'Sign in with your existing Trusted Circle Admin Portal credentials.'}</p>
   <form onSubmit={onSubmit}>
    {loginStep==='otp'?<>
     <label htmlFor="core-otp">Six-digit verification code</label><input id="core-otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6" pattern="[0-9]{6}" value={otp} onChange={e=>setOtp(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="Enter 6-digit code" required/>
     <button type="button" className="core-back-login" onClick={()=>{setLoginStep('credentials');setOtp('');setError('')}}>← Back to administrator sign in</button>
    </>:<>
     <label htmlFor="core-email">Admin email</label><input id="core-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/>
     <label htmlFor="core-password">Admin password</label><div className="core-password-wrap"><input id="core-password" type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div>
    </>}
    {error&&<div className="core-error" role="alert">{error}</div>}
    <button className="core-submit" disabled={loading|| (loginStep==='otp'&&otp.length!==6)}>{loading?<span className="core-spinner"></span>:null}{loading?'Verifying…':loginStep==='otp'?'Verify and continue':'Sign in securely'} <b>→</b></button>
   </form>
   <div className="core-login-security"><span>◆</span> Credentials verified by Trusted Circle's existing admin backend.</div><div className="core-login-foot">No public registration <span>·</span> Authorized administrator only</div>
  </div></main>
 </div>
}
ReactDOM.createRoot(document.getElementById('root')).render(<CoreApp/>)
