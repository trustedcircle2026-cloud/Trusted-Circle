import React,{useEffect,useMemo,useState} from 'react'
import ReactDOM from 'react-dom/client'
import {coreApi} from './core/core-api'
import './core/core.css'

const SESSION_KEY='tc_core_session',USER_KEY='tc_core_user'
const ADMIN_EMAIL='trustedcircle2026@gmail.com'
const LOGO='https://raw.githubusercontent.com/trustedcircle2026-cloud/Trusted-Circle/main/Logo%20new.jpg'
const units=[
 {id:'SHOPPING',name:'Shopping & Gift Vouchers',detail:'Orders, customers, gift vouchers and collections',tag:'Commerce',mark:'S'},
 {id:'INSURANCE',name:'Insurance Business',detail:'Agents, clients, policies, premium collections and settlements',tag:'Insurance',mark:'I'},
 {id:'INVESTMENT',name:'Trusted Circle Invest',detail:'Investor onboarding, investments, income and investor statements',tag:'Investment',mark:'I'}
]
const nav=['Command Centre','Business Management','Insurance Portals','Finance & Treasury','People & Access','Operations','Approval Centre','Analytics & Reports','Risk & Compliance','Integrations & Health','Core Settings']
const navIcons=['◫','◉','▣','₹','♙','⌘','✓','▥','◇','⌁','⚙']
const navGroups=[{label:'Overview',icon:'◫',items:['Command Centre']},{label:'Business',icon:'▣',items:['Business Management','Insurance Portals']},{label:'Finance',icon:'₹',items:['Finance & Treasury','Analytics & Reports']},{label:'Operations',icon:'⌘',items:['Operations','Approval Centre']},{label:'Governance',icon:'◇',items:['People & Access','Risk & Compliance','Integrations & Health','Core Settings']}]
const descriptions={
 'Command Centre':'Shopping business overview and system health.',
 'Business Management':'Business registry, ownership and connector readiness.',
 'Insurance Portals':'Secure launch points for the Insurance Agent and Admin workspaces.',
 'Finance & Treasury':'Consolidated financial snapshots and reconciliation visibility.',
 'People & Access':'Owner identity, roles, permissions and session controls.',
 'Operations':'Operational work queues, sync activity and notifications.',
 'Approval Centre':'Review and monitor actions awaiting owner approval.',
 'Analytics & Reports':'Available reporting snapshots and data coverage.',
 'Risk & Compliance':'Audit trail, control coverage and operational exceptions.',
 'Integrations & Health':'Connector registry, health status and sync readiness.',
 'Core Settings':'Core workspace configuration and security information.'
}
const money=v=>v===undefined||v===null||v===''?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(v)||0)
const date=v=>{if(!v)return '—';const d=new Date(v);return isNaN(d)?String(v):d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}
const statusClass=v=>String(v||'UNKNOWN').toLowerCase().replace(/[^a-z0-9]+/g,'-')
function CoreApp(){
 const [token,setToken]=useState(()=>sessionStorage.getItem(SESSION_KEY)||'')
 const [user,setUser]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(USER_KEY)||'null')}catch{return null}})
 const [email,setEmail]=useState(ADMIN_EMAIL),[password,setPassword]=useState('')
 const [showPassword,setShowPassword]=useState(false),[loading,setLoading]=useState(false)
 const [error,setError]=useState(''),[notice,setNotice]=useState('')
 const [active,setActive]=useState('Command Centre'),[lastChecked,setLastChecked]=useState('')
 const [openMenu,setOpenMenu]=useState('')
 const [profileOpen,setProfileOpen]=useState(false)
 const [dashboard,setDashboard]=useState(null),[loginStep,setLoginStep]=useState('credentials'),[challengeId,setChallengeId]=useState(''),[otp,setOtp]=useState('')
 const [registry,setRegistry]=useState([]),[registryLoading,setRegistryLoading]=useState(false),[registryError,setRegistryError]=useState('')
 const [query,setQuery]=useState(''),[selectedBusiness,setSelectedBusiness]=useState(null)
 const [refreshing,setRefreshing]=useState(false),[setupItems,setSetupItems]=useState([]),[setupLoading,setSetupLoading]=useState(false)
 async function loadDashboard(currentToken=token){
  const result=await coreApi.dashboard(currentToken)
  setDashboard(result);setUser(result.owner||result.admin||user)
  setLastChecked(new Date().toLocaleTimeString())
  return result
 }
 useEffect(()=>{
  if(!token)return
  let cancelled=false
  ;(async()=>{try{const result=await coreApi.dashboard(token);if(cancelled)return;const admin=result&&(result.owner||result.admin);if(!admin)throw new Error('Session validation failed.');setUser(admin);sessionStorage.setItem(USER_KEY,JSON.stringify(admin));setDashboard(result);setLastChecked(new Date().toLocaleTimeString())}catch(e){if(cancelled)return;sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(USER_KEY);setToken('');setUser(null);setError('Your administrator session has expired. Please sign in again.')}})()
  return()=>{cancelled=true}
 },[])
 useEffect(()=>{
  if(!token||!['Integrations & Health','Core Settings'].includes(active))return
  let cancelled=false;setSetupLoading(true)
  coreApi.setupChecklist(token).then(r=>{if(!cancelled)setSetupItems(r.items||[])}).catch(e=>{if(!cancelled)setRegistryError(e.message||'Unable to load setup checklist.')}).finally(()=>{if(!cancelled)setSetupLoading(false)})
  return()=>{cancelled=true}
 },[token,active])
 useEffect(()=>{
  if(!token||!['Finance & Treasury','Approval Centre','Analytics & Reports','Risk & Compliance','Integrations & Health','Business Management'].includes(active))return
  const key=active==='Finance & Treasury'||active==='Analytics & Reports'?'FINANCIAL_SNAPSHOTS':active==='Approval Centre'?'APPROVALS':active==='Risk & Compliance'?'AUDIT':active==='Integrations & Health'?'INTEGRATIONS':'BUSINESSES'
  let cancelled=false;setRegistryLoading(true);setRegistryError('')
  coreApi.registry(token,key).then(r=>{if(!cancelled)setRegistry(r.rows||[])}).catch(e=>{if(!cancelled)setRegistryError(e.message||'Unable to load registry.')}).finally(()=>{if(!cancelled)setRegistryLoading(false)})
  return()=>{cancelled=true}
 },[token,active])
 async function refresh(){setRefreshing(true);try{await loadDashboard();setNotice('Core workspace refreshed.')}catch(e){setError(e.message||'Refresh failed.')}finally{setRefreshing(false)}}
 async function signIn(event){
  event.preventDefault();setLoading(true);setError('')
  try{let result;if(loginStep==='otp'){result=await coreApi.verifyOtp(challengeId,otp)}else{result=await coreApi.login(email.trim(),password);if(result&&result.requiresOtp){setChallengeId(result.challengeId);setLoginStep('otp');setPassword('');setNotice('A verification code has been sent to your administrator email.');return}}
   const account=result&&result.user||{};if(['ADMIN','SUPER_OWNER'].indexOf(String(account.role||account.Role||'').toUpperCase())<0)throw new Error('This account is not authorized for Core.')
   const session=result&&result.session&&result.session.token;if(!session)throw new Error('Authentication service did not return a valid session.')
   sessionStorage.setItem(SESSION_KEY,session);sessionStorage.setItem(USER_KEY,JSON.stringify(account));setToken(session);setUser(account);setPassword('');setNotice('Administrator sign-in successful.');setLastChecked(new Date().toLocaleTimeString())
   try{const summary=await coreApi.dashboard(session);setDashboard(summary);setUser(summary.owner||summary.admin||account);sessionStorage.setItem(USER_KEY,JSON.stringify(summary.owner||summary.admin||account))}catch{}
  }catch(e){setError(e&&e.message||'Unable to sign in. Please try again.')}finally{setLoading(false)}
 }
 async function signOut(){const current=token;sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(USER_KEY);setToken('');setUser(null);setActive('Command Centre');setNotice('');if(current){try{await coreApi.logout(current)}catch{}}}
 if(!token||!user)return <Login email={email} setEmail={setEmail} password={password} setPassword={setPassword} showPassword={showPassword} setShowPassword={setShowPassword} loading={loading} error={error} onSubmit={signIn} loginStep={loginStep} setLoginStep={setLoginStep} otp={otp} setOtp={setOtp}/>
 const visibleIds=units.map(u=>u.id)
 const businesses=(dashboard?.businesses||units.map(u=>({BusinessID:u.id,BusinessName:u.name,BusinessType:u.tag,Status:'REGISTERED'}))).filter(b=>visibleIds.includes(String(b.BusinessID||'')))
 const integrations=(dashboard?.integrations||[]).filter(x=>visibleIds.includes(String(x.BusinessID||'')))
 const metrics=dashboard?.metrics||{}
 const choose=(name)=>{setActive(name);setSelectedBusiness(null);setQuery('');setOpenMenu('');setProfileOpen(false)}
 return <div className="core-app core-app-topnav">
  <main className="core-main">
   <header className="core-topbar core-topbar-nav">
    <a className="core-brand core-header-brand" href="./Core.html"><img src={LOGO} alt="Trusted Circle"/><span><strong>Trusted Circle</strong><small>CORE WORKSPACE</small></span></a>
    <nav className="core-header-menu" aria-label="Main navigation" onMouseLeave={()=>setOpenMenu('')}>
     {navGroups.map(group=><div className={'core-menu-group '+(group.items.includes(active)?'has-active':'')} key={group.label}>
      <button className={'core-menu-trigger '+(group.items.includes(active)?'active':'')} aria-expanded={openMenu===group.label} onMouseEnter={()=>setOpenMenu(group.label)} onFocus={()=>setOpenMenu(group.label)} onClick={()=>setOpenMenu(openMenu===group.label?'':group.label)}>{group.label}</button>
      {openMenu===group.label&&<div className="core-menu-dropdown" onMouseEnter={()=>setOpenMenu(group.label)}>{group.items.map(item=><button key={item} className={'core-menu-option '+(active===item?'selected':'')} onClick={()=>choose(item)}><span><strong>{item}</strong><small>{descriptions[item]}</small></span>{item==='Approval Centre'&&Number(metrics.pendingApprovals)>0&&<b>{metrics.pendingApprovals}</b>}</button>)}</div>}
     </div>)}
    </nav>
    <div className="core-top-actions"><button className="core-refresh" onClick={refresh} disabled={refreshing}>{refreshing?'Refreshing…':'Refresh'}</button><div className="core-profile-wrap">
      <button className={'core-profile-trigger '+(profileOpen?'open':'')} aria-label="Open profile menu" aria-expanded={profileOpen} onClick={()=>{setProfileOpen(!profileOpen);setOpenMenu('')}}><span className="core-live-dot"></span><span className="core-profile-role">Super Owner</span><b>{String(user.name||user.Name||user.email||'A').charAt(0).toUpperCase()}</b></button>
      {profileOpen&&<div className="core-profile-dropdown"><div className="core-profile-summary"><strong>{user.name||user.Name||'Super Owner'}</strong><small>{user.email||user.Email||'Authenticated owner account'}</small></div><button onClick={signOut}>Sign out</button></div>}
    </div></div>
   </header>
   <section className="core-content">
    <div className="core-utility-head"><div><span>TRUSTED CIRCLE / CORE</span><h1>{active}</h1><p>{active==='Command Centre'?'Live operating picture across the connected business workspace.':descriptions[active]}</p></div><div className="core-session-chip"><i></i><span>Secure session</span><small>{lastChecked?'Checked '+lastChecked:'Authenticated'}</small></div></div>
    {notice&&<div className="core-notice">{notice}<button onClick={()=>setNotice('')}>Dismiss</button></div>}
    {active==='Command Centre'&&<CommandCentre metrics={metrics} businesses={businesses} integrations={integrations} dashboard={dashboard} choose={choose} setSelectedBusiness={setSelectedBusiness} />}
    {active==='Insurance Portals'&&<InsurancePortalsPage />}
    {active==='Business Management'&&<BusinessPage businesses={businesses} integrations={integrations} query={query} setQuery={setQuery} loading={registryLoading} error={registryError} onSelect={setSelectedBusiness} selected={selectedBusiness} token={token} onConnectorVerified={()=>loadDashboard(token)} />}
    {active==='Finance & Treasury'&&<FinancePage rows={registry} loading={registryLoading} error={registryError} />}
    {active==='People & Access'&&<PeoplePage user={user} />}
    {active==='Operations'&&<OperationsPage dashboard={dashboard} />}
    {active==='Approval Centre'&&<ApprovalPage rows={registry} loading={registryLoading} error={registryError} token={token} onReviewed={async()=>{const r=await coreApi.registry(token,'APPROVALS');setRegistry(r.rows||[]);await refresh()}} />}
    {active==='Analytics & Reports'&&<AnalyticsPage rows={registry} metrics={metrics} loading={registryLoading} error={registryError} />}
    {active==='Risk & Compliance'&&<AuditPage rows={registry} loading={registryLoading} error={registryError} />}
    {active==='Integrations & Health'&&<IntegrationPage rows={registry} loading={registryLoading} error={registryError} setupItems={setupItems} setupLoading={setupLoading} />}
    {active==='Core Settings'&&<SettingsPage user={user} configured={coreApi.configured} setupItems={setupItems} setupLoading={setupLoading} />}
    <footer className="core-footer"><span>© {new Date().getFullYear()} Trusted Circle · Core</span><span>PRIVATE EXECUTIVE WORKSPACE</span></footer>
   </section>
  </main>
 </div>
}

function InsurancePortalsPage(){const portals=[
 {title:'Insurance Business Core',tag:'FULL ADMIN WORKSPACE',description:'The existing Insurance Admin experience, opened inside Core with the same login, live Agent Business backend and all existing administration actions.',href:'./Core/Insurancecore.html',mark:'IC',tone:'green',features:['Agents, clients, policies & premium bills','Payment approvals, collections & receipts','Invoices, settlements, cards, cashback & ledger']},
 {title:'Insurance Agent Portal',tag:'AGENT WORKSPACE',description:'Agent dashboard for client servicing, policies, premium requests, invoices, payables and earnings.',href:'./agent-portal/',mark:'AG',tone:'green',features:['Client portfolio','Premium requests','Invoices & payables']},
 {title:'Insurance Admin Portal',tag:'LEGACY ADMIN',description:'Original Insurance Admin portal remains available with its existing workflows and authentication.',href:'./admin-portal/',mark:'AD',tone:'orange',features:['Agent & client management','Payment verification','Operations & reports']},
 {title:'Insurance Admin Portal 2',tag:'ADVANCED OPERATIONS',description:'Advanced insurance administration for policy records, premium collections, invoices, receivables and settlements.',href:'./insuranceadmin2.html',mark:'02',tone:'slate',features:['Policy & premium records','Invoice & receivables','Settlement controls']}
 ];return <><SectionHead eyebrow="INSURANCE ECOSYSTEM" title="Insurance workspaces" detail="Launch the existing insurance applications from Core. Each portal keeps its own sign-in and connected business data."/><div className="core-portal-grid">{portals.map(p=><article className="core-portal-card" key={p.href}><div className="core-portal-top"><span className={'core-portal-mark '+p.tone}>{p.mark}</span><span className="core-portal-tag">{p.tag}</span></div><h3>{p.title}</h3><p>{p.description}</p><ul>{p.features.map(x=><li key={x}>{x}</li>)}</ul><a href={p.href} target="_blank" rel="noopener noreferrer">Open workspace <b>↗</b></a></article>)}</div><div className="core-portal-note"><span>SECURITY NOTE</span><p>Portal access is controlled by each application’s existing authentication. Opening a portal does not grant new permissions or merge user sessions.</p></div></>}
function SectionHead({eyebrow,title,detail,action}){return <div className="core-page-head"><div><span>{eyebrow}</span><h2>{title}</h2>{detail&&<p>{detail}</p>}</div>{action}</div>}
function Stat({label,value,detail}){return <article className="core-stat"><span>{label}</span><strong>{value??'—'}</strong><small>{detail}</small></article>}
function Empty({title='No records available',detail='This section will show records after its source system is connected.'}){return <div className="core-empty"><div>○</div><strong>{title}</strong><p>{detail}</p></div>}
function Table({columns,rows,empty,loading}){if(loading)return <div className="core-table-state">Loading records…</div>;if(!rows?.length)return <Empty title={empty||'No records yet'}/>;return <div className="core-table-wrap"><table className="core-table"><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.AuditID||r.ApprovalID||r.SnapshotID||r.IntegrationID||r.BusinessID||i}>{columns.map(c=><td key={c.key}>{c.render?c.render(r[c.key],r):r[c.key]??'—'}</td>)}</tr>)}</tbody></table></div>}
function CommandCentre({metrics,businesses,integrations,dashboard,choose,setSelectedBusiness}){
 const approvals=dashboard?.pendingApprovals||[],notifications=dashboard?.notifications||[];
 const healthy=integrations.filter(x=>String(x.Status||'').toUpperCase()==='HEALTHY').length;
 const configured=integrations.filter(x=>!['','NOT_CONFIGURED'].includes(String(x.Status||'').toUpperCase())).length;
 const unread=Number(metrics.unreadNotifications??notifications.length??0);
 const cards=[
  {label:'BUSINESS WORKSPACES',value:businesses.length,detail:'Visible in Core registry',tone:'green',action:'Business Management'},
  {label:'HEALTHY CONNECTIONS',value:healthy,detail:configured+' configured connector(s)',tone:'green',action:'Integrations & Health'},
  {label:'PENDING APPROVALS',value:metrics.pendingApprovals??approvals.length,detail:'Require owner review',tone:'orange',action:'Approval Centre'},
  {label:'UNREAD NOTIFICATIONS',value:unread,detail:'Awaiting attention',tone:'orange',action:'Operations'},
  {label:'FINANCIAL SNAPSHOTS',value:metrics.financialSnapshots??0,detail:'Imported reporting periods',tone:'neutral',action:'Analytics & Reports'},
  {label:'SETUP ITEMS OPEN',value:metrics.setupItemsPending??'—',detail:'Core configuration checklist',tone:'neutral',action:'Core Settings'}
 ];
 return <>
  <div className="core-dashboard-kpis">{cards.map(c=><button className="core-dashboard-kpi" key={c.label} onClick={()=>choose(c.action)}><span className="core-kpi-label">{c.label}</span><strong>{c.value}</strong><small>{c.detail}</small><i className={'core-kpi-indicator '+c.tone}></i></button>)}</div>
  <div className="core-dashboard-section-head"><div><span>BUSINESS OVERVIEW</span><h2>Operating workspace</h2><p>Review business access, connector health and owner tasks from one place.</p></div><button onClick={()=>choose('Business Management')}>View business register</button></div>
  <div className="core-dashboard-main-grid">
   <section className="core-dashboard-panel core-business-overview"><div className="core-dashboard-panel-head"><div><span>BUSINESS REGISTER</span><h3>Active business</h3></div><b>{businesses.length} workspace(s)</b></div>
    {businesses.length?businesses.map((business,i)=>{const con=integrations.find(x=>x.BusinessID===business.BusinessID)||{};return <button className="core-dashboard-business-row" key={business.BusinessID||i} onClick={()=>{choose('Business Management');setSelectedBusiness(business)}}><span className="core-dashboard-business-mark">{String(business.BusinessName||'S').slice(0,1).toUpperCase()}</span><span className="core-dashboard-business-copy"><strong>{business.BusinessName||business.BusinessID}</strong><small>{business.BusinessType||'Business workspace'} · {business.BusinessID}</small></span><span className={'core-status '+statusClass(con.Status||'NOT_CONFIGURED')}>{String(con.Status||'NOT_CONFIGURED').replace(/_/g,' ')}</span></button>}) : <Empty title="No business workspaces" detail="No business records are currently visible in the Core registry."/>}
    <div className="core-dashboard-panel-foot"><span>Registry data · {date(dashboard?.lastUpdated)}</span><button onClick={()=>choose('Business Management')}>Manage register</button></div>
   </section>
   <section className="core-dashboard-panel"><div className="core-dashboard-panel-head"><div><span>CONNECTIVITY</span><h3>Integration health</h3></div><button onClick={()=>choose('Integrations & Health')}>Details</button></div>
    {integrations.length?integrations.map((item,i)=><div className="core-dashboard-connector" key={item.IntegrationID||item.BusinessID||i}><span className={'core-connector-dot '+statusClass(item.Status)}></span><span><strong>{item.IntegrationName||item.BusinessName||item.BusinessID||'Business connector'}</strong><small>{item.LastHealthCheck||item.LastSyncAt?date(item.LastHealthCheck||item.LastSyncAt):'Health check not recorded'}</small></span><b className={'core-status '+statusClass(item.Status)}>{String(item.Status||'UNKNOWN').replace(/_/g,' ')}</b></div>):<Empty title="No connector records" detail="Connector status will appear when a source integration is registered."/>}
    <div className="core-health-summary"><strong>{healthy} / {integrations.length}</strong><span>healthy connections</span><div><i style={{width:(integrations.length?Math.round(healthy/integrations.length*100):0)+'%'}}/></div></div>
   </section>
  </div>
  <div className="core-dashboard-lower-grid">
   <section className="core-dashboard-panel"><div className="core-dashboard-panel-head"><div><span>OWNER WORKFLOW</span><h3>Pending approvals</h3></div><button onClick={()=>choose('Approval Centre')}>Open approvals</button></div>
    {approvals.length?approvals.slice(0,5).map((row,i)=><div className="core-dashboard-list-row" key={row.ApprovalID||i}><span><strong>{row.Title||row.Action||row.Summary||'Approval request'}</strong><small>{row.RequestedBy||row.ActorEmail||'Owner review'} · {date(row.CreatedAt||row.RequestedAt)}</small></span><b className="core-status pending">PENDING</b></div>):<div className="core-dashboard-quiet"><strong>No pending approvals</strong><small>There are no owner decisions waiting in the current Core queue.</small></div>}
   </section>
   <section className="core-dashboard-panel"><div className="core-dashboard-panel-head"><div><span>RECENT UPDATES</span><h3>Notifications</h3></div><button onClick={()=>choose('Operations')}>View activity</button></div>
    {notifications.length?notifications.slice(0,5).map((row,i)=><div className="core-dashboard-list-row" key={row.NotificationID||i}><span><strong>{row.Title||row.Subject||row.Message||'System notification'}</strong><small>{date(row.CreatedAt||row.Timestamp)}</small></span><b className="core-notification-unread">NEW</b></div>):<div className="core-dashboard-quiet"><strong>You're up to date</strong><small>No unread notifications are currently available.</small></div>}
   </section>
  </div>
  <div className="core-dashboard-quick-actions"><span>QUICK ACCESS</span><button onClick={()=>choose('Business Management')}>Business register</button><button onClick={()=>choose('Finance & Treasury')}>Finance overview</button><button onClick={()=>choose('Approval Centre')}>Approval centre</button><button onClick={()=>choose('Integrations & Health')}>System health</button><button onClick={()=>choose('Risk & Compliance')}>Audit & compliance</button></div>
 </>}

function BusinessPage({businesses,integrations,query,setQuery,loading,error,onSelect,selected,token,onConnectorVerified}){
 const [shopping,setShopping]=useState(null),[shoppingLoading,setShoppingLoading]=useState(false),[shoppingError,setShoppingError]=useState('');
 const [investment,setInvestment]=useState(null),[investmentInvestors,setInvestmentInvestors]=useState([]),[investmentLoading,setInvestmentLoading]=useState(false),[investmentError,setInvestmentError]=useState('');
 const filtered=businesses.filter(b=>(b.BusinessName+' '+b.BusinessID+' '+b.BusinessType).toLowerCase().includes(query.toLowerCase()));
 const current=selected&&businesses.find(b=>b.BusinessID===selected.BusinessID);
 useEffect(()=>{
  let cancelled=false;
  setShopping(null);setShoppingError('');setShoppingLoading(false);
  setInvestment(null);setInvestmentInvestors([]);setInvestmentError('');setInvestmentLoading(false);
  if(!current)return ()=>{cancelled=true};
  if(current.BusinessID==='SHOPPING'){
   setShoppingLoading(true);
   coreApi.shoppingSnapshot(token).then(data=>{if(!cancelled)setShopping(data)}).catch(e=>{if(!cancelled)setShoppingError(e.message||'Shopping connector could not be reached.')}).finally(()=>{if(!cancelled)setShoppingLoading(false)});
  }else if(current.BusinessID==='INVESTMENT'){
   setInvestmentLoading(true);
   Promise.all([coreApi.investmentSummary(token),coreApi.investmentInvestors(token)]).then(async([summary,result])=>{if(!cancelled){setInvestment(summary);setInvestmentInvestors(result.investors||[]);try{await onConnectorVerified?.()}catch(e){console.warn('Investment connector health refresh failed:',e)}}}).catch(e=>{if(!cancelled)setInvestmentError(e.message||'Investor service is unavailable. Confirm Core Apps Script deployment and permissions.')}).finally(()=>{if(!cancelled)setInvestmentLoading(false)});
  }
  return()=>{cancelled=true}
 },[current?.BusinessID,token]);
 return <>
  <SectionHead eyebrow="BUSINESS REGISTER" title="Registered business areas" detail="Shopping is the active business workspace. Select it to review its connection and operational summary."/>
  <div className="core-toolbar"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search business name or ID…"/><span>{filtered.length} records</span></div>
  {error&&<div className="core-inline-error">{error}</div>}
  <div className="core-business-list">{filtered.map(b=>{const c=integrations.find(x=>x.BusinessID===b.BusinessID)||{};const destinations={SHOPPING:'Shoppingcore.html',INSURANCE:'Insurancecore.html',INVESTMENT:'Investmentcore.html'};return <div className="core-business-entry" key={b.BusinessID}><button className={'core-business-row '+(current?.BusinessID===b.BusinessID?'selected':'')} onClick={()=>onSelect(b)}><span className="core-business-monogram">{String(b.BusinessName||'?').charAt(0)}</span><span className="core-business-name"><strong>{b.BusinessName}</strong><small>{b.BusinessID} · {b.BusinessType||'Business'}</small></span><span className={'core-status '+statusClass(c.Status||'NOT_CONFIGURED')}>{String(c.Status||'NOT_CONFIGURED').replace(/_/g,' ')}</span></button><button className="core-business-go" onClick={()=>window.location.href='./Core/'+destinations[b.BusinessID]}>Go <span>→</span></button></div>})}</div>
  {current&&<div className="core-detail-panel"><div className="core-panel-top"><div><span>BUSINESS PROFILE</span><h3>{current.BusinessName}</h3></div><button onClick={()=>onSelect(null)}>Close ×</button></div><div className="core-detail-grid"><div><small>Business ID</small><strong>{current.BusinessID}</strong></div><div><small>Business type</small><strong>{current.BusinessType||'—'}</strong></div><div><small>Registry status</small><strong>{current.Status||'REGISTERED'}</strong></div><div><small>Owner</small><strong>{current.Owner||'—'}</strong></div></div><p>{current.Notes||'No additional business notes have been recorded.'}</p>
   {current.BusinessID==='SHOPPING'?<><SectionHead eyebrow="LIVE SOURCE DATA" title="Shopping & Gift Vouchers" detail="Read-only snapshot fetched server-to-server from the existing Shopping Admin API."/><div className="core-connector-state"><span className={'core-status '+(shopping?'healthy':shoppingLoading?'pending':'warning')}>{shopping?'CONNECTED':shoppingLoading?'CONNECTING':'NOT VERIFIED'}</span><small>{shopping?.lastSyncedAt?'Last checked '+date(shopping.lastSyncedAt):'No successful source read in this session'}</small></div>
    {shoppingLoading&&<div className="core-table-state">Connecting to Shopping source…</div>}
    {shoppingError&&<div className="core-inline-error">{shoppingError}<p>Confirm that the updated Core Apps Script files have been imported and a new Web App version has been deployed.</p></div>}
    {shopping&&<><div className="core-stat-grid"><Stat label="SHOPPERS" value={shopping.counts?.customers??'—'} detail="Registered customer accounts"/><Stat label="ORDERS" value={shopping.counts?.orders??'—'} detail="All recorded orders"/><Stat label="PRODUCTS" value={shopping.counts?.products??'—'} detail="Catalog records"/><Stat label="VOUCHERS" value={shopping.counts?.vouchers??'—'} detail="Voucher records"/></div><div className="core-stat-grid"><Stat label="COLLECTED REVENUE" value={money(shopping.metrics?.revenue)} detail="Source-reported verified collections"/><Stat label="PENDING ORDERS" value={shopping.metrics?.pendingOrders??'—'} detail="Awaiting payment"/><Stat label="PAYMENT RECORDS" value={shopping.paymentSummary?.count??'—'} detail="Payment ledger entries"/><Stat label="PENDING CASHBACK REDEMPTIONS" value={shopping.counts?.pendingRedemptions??'—'} detail="Requests awaiting review"/></div><SectionHead eyebrow="ORDER MONITOR" title="Recent orders" detail="Limited operational fields only; customer contact details and voucher codes are not exposed in Core."/><Table rows={shopping.recentOrders||[]} columns={[{key:'orderNumber',label:'Order'},{key:'status',label:'Status',render:v=><span className={'core-status '+statusClass(v)}>{v}</span>},{key:'total',label:'Total',render:v=>money(v)},{key:'createdAt',label:'Created',render:v=>date(v)}]} empty="No Shopping orders found"/></>}
   </>:current.BusinessID==='INVESTMENT'?<><SectionHead eyebrow="INVESTOR OPERATIONS" title="Trusted Circle Invest" detail="Live, authenticated read of investor onboarding and KYC records from the Core database."/><div className="core-investment-readiness"><div><span className="core-status healthy">ADMIN PORTAL REGISTERED</span><small>Investorcore.html is available from this business register.</small></div><div><span className={'core-status '+(investment?'healthy':investmentLoading?'pending':'warning')}>{investment?'CORE API CONNECTED':investmentLoading?'CHECKING CORE API':'BACKEND NOT VERIFIED'}</span><small>{investment?'Authenticated investor database response received.':'Backend status requires a successful authenticated API response.'}</small></div></div>{investmentLoading&&<div className="core-table-state">Loading investor records from Core…</div>}{investmentError&&<div className="core-inline-error">{investmentError}<p>Confirm setupCore() has been run and the latest Core Apps Script Web App version is deployed.</p></div>}{investment&&<><div className="core-stat-grid"><Stat label="REGISTERED INVESTORS" value={investment.investorCount} detail="Investor database records"/><Stat label="KYC VERIFIED" value={investment.verifiedKyc} detail="Verified investor profiles"/><Stat label="KYC REVIEW REQUIRED" value={investment.pendingKyc} detail="Pending or rejected profiles"/><Stat label="CONFIRMED INVESTMENT" value={money(investment.totalInvested)} detail="Confirmed investment ledger"/></div><div className="core-stat-grid"><Stat label="CONFIRMED INCOME" value={money(investment.totalIncome)} detail="Confirmed income ledger"/><Stat label="WITHDRAWALS / EXITS" value={money(investment.totalExits)} detail="Confirmed exit ledger"/><Stat label="LEDGER ENTRIES" value={investment.ledgerEntries} detail="All recorded entries"/></div><SectionHead eyebrow="INVESTOR DIRECTORY" title="Latest investor registrations" detail="Sensitive identity numbers are not displayed in Core."/><Table rows={investmentInvestors.slice(0,12)} columns={[{key:'fullName',label:'Investor'},{key:'email',label:'Email'},{key:'mobile',label:'Mobile'},{key:'kycStatus',label:'KYC',render:v=><span className={'core-status '+statusClass(v)}>{String(v||'PENDING').replace(/_/g,' ')}</span>},{key:'status',label:'Account',render:v=><span className={'core-status '+statusClass(v)}>{v||'—'}</span>},{key:'createdAt',label:'Registered',render:v=>date(v)}]}/></>}<div className="core-investment-actions"><a href="./Core/Investmentcore.html">Open Investor Administration <span>→</span></a><a href="./Investor.html">Open Investor Portal <span>→</span></a></div></>:<p className="core-muted-note">This business workspace has not yet been connected to a verified live data source.</p>}
  </div>}
 </>
}
function FinancePage({rows,loading,error}){const total=rows.reduce((s,r)=>s+(Number(r.Amount)||0),0);return <><div className="core-stat-grid"><Stat label="SNAPSHOT RECORDS" value={rows.length} detail="Imported financial entries"/><Stat label="NET SNAPSHOT TOTAL" value={rows.length?money(total):'—'} detail="Sum of currently loaded snapshot rows"/><Stat label="RECONCILIATION" value={rows.length?rows.filter(r=>String(r.ReconciliationStatus).toUpperCase()==='RECONCILED').length+' reconciled':'—'} detail="Based on source status"/></div><SectionHead eyebrow="TREASURY VISIBILITY" title="Financial snapshots" detail="Read-only consolidated records imported from connected business systems."/><p className="core-data-warning">No balances are estimated. Values appear only when verified source snapshots are imported.</p>{error&&<div className="core-inline-error">{error}</div>}<Table loading={loading} rows={rows} empty="No financial snapshots imported" columns={[{key:'BusinessID',label:'Business'},{key:'PeriodStart',label:'Period start',render:v=>date(v)},{key:'PeriodEnd',label:'Period end',render:v=>date(v)},{key:'Category',label:'Category'},{key:'Amount',label:'Amount',render:v=>money(v)},{key:'ReconciliationStatus',label:'Reconciliation',render:v=><span className={'core-status '+statusClass(v)}>{v||'—'}</span>}]}/></>}
function PeoplePage({user}){return <><SectionHead eyebrow="IDENTITY & GOVERNANCE" title="People and access" detail="Current Core identity and access policy."/><div className="core-profile-card"><div className="core-profile-avatar">{String(user.name||user.Name||user.email||'S').charAt(0).toUpperCase()}</div><div><span>AUTHENTICATED OWNER</span><h3>{user.name||user.Name||'Super Owner'}</h3><p>{user.email||user.Email||'—'}</p></div><b className="core-status healthy">ACTIVE SESSION</b></div><div className="core-stat-grid"><Stat label="CORE ROLE" value="SUPER OWNER" detail="Full Core workspace authority"/><Stat label="ACCESS MODEL" value="Restricted" detail="No public registration"/><Stat label="SESSION" value="Authenticated" detail="Session validation on load"/></div><SectionHead eyebrow="PERMISSION MODEL" title="Owner permissions" detail="Seeded Core permissions are stored in the CorePermissions register."/><div className="core-permission-grid">{['Dashboard','Businesses','Finance','People','Operations','Approvals','Analytics','Compliance','Integrations','Settings'].map(x=><div key={x}><strong>{x}</strong><span>Read · Manage · Approve</span></div>)}</div><p className="core-data-warning">Additional staff accounts, role assignment and invitation workflows are not enabled in this owner-only stage.</p></>}
function OperationsPage({dashboard}){
 const notifications=dashboard?.notifications||[];
 const notificationContent=notifications.length
  ?notifications.map((n,i)=>React.createElement('article',{key:n.NotificationID||i},
    React.createElement('span',{className:'core-priority '+statusClass(n.Priority)},n.Priority||'INFO'),
    React.createElement('div',null,
     React.createElement('strong',null,n.Title||'Notification'),
     React.createElement('p',null,n.Message||'—'),
     React.createElement('small',null,date(n.CreatedAt))
    )))
  :React.createElement(Empty,{title:'No operational notifications',detail:'Connector events and work queue notifications will be listed here when available.'});
 const modules=['Orders & fulfilment','Wallet operations','Agent servicing','Accounting close','Trading activity','ERP worklists'].map(x=>
  React.createElement('div',{key:x},React.createElement('strong',null,x),React.createElement('span',null,'Source connector required')));
 return React.createElement('div',{className:'core-page-stack'},
  React.createElement('div',{className:'core-stat-grid'},
   React.createElement(Stat,{label:'UNREAD NOTIFICATIONS',value:dashboard?.metrics?.unreadNotifications??0,detail:'Core notifications'}),
   React.createElement(Stat,{label:'SYNC LOGS',value:'—',detail:'Awaiting connector activity'}),
   React.createElement(Stat,{label:'BUSINESS WORK QUEUES',value:'7',detail:'Registered work areas'})
  ),
  React.createElement(SectionHead,{eyebrow:'OPERATING PULSE',title:'Operational notifications',detail:'System notifications recorded in the Core database.'}),
  React.createElement('div',{className:'core-notification-list'},notificationContent),
  React.createElement(SectionHead,{eyebrow:'WORKFLOW COVERAGE',title:'Operational modules'}),
  React.createElement('div',{className:'core-module-grid'},modules)
 );
}
function ApprovalPage({rows,loading,error,token,onReviewed}){
 const [busy,setBusy]=useState(''),[decisionError,setDecisionError]=useState('');
 async function decide(row,decision){
  const reason=window.prompt('Enter the reason for this '+decision.toLowerCase()+' decision:');
  if(reason===null)return;
  if(!reason.trim()){setDecisionError('A reason is required.');return;}
  setBusy(row.ApprovalID);setDecisionError('');
  try{await coreApi.reviewApproval(token,row.ApprovalID,decision,reason.trim());await onReviewed();}catch(e){setDecisionError(e.message||'Unable to record decision.')}finally{setBusy('')}
 }
 const pending=rows.filter(r=>String(r.Status).toUpperCase()==='PENDING');
 return <><div className="core-stat-grid"><Stat label="TOTAL REQUESTS" value={rows.length} detail="Approval register"/><Stat label="PENDING" value={pending.length} detail="Awaiting owner review"/><Stat label="APPROVED / REJECTED" value={rows.filter(r=>['APPROVED','REJECTED'].includes(String(r.Status).toUpperCase())).length} detail="Recorded decisions"/></div><SectionHead eyebrow="OWNER DECISION QUEUE" title="Approval requests" detail="Decisions are recorded with a mandatory reason. This does not execute the underlying source-system transaction."/><p className="core-data-warning">Approval decisions in Core are governance records only. They do not release funds, alter wallet balances or execute external transactions until a separately tested adapter is implemented.</p>{(error||decisionError)&&<div className="core-inline-error">{decisionError||error}</div>}{loading?<div className="core-table-state">Loading records…</div>:!rows.length?<Empty title="No approval requests"/>:<div className="core-approval-list">{rows.map(r=><article key={r.ApprovalID}><div className="core-approval-main"><span className="core-approval-id">{r.ApprovalID}</span><strong>{r.Summary||r.ActionType||'Approval request'}</strong><small>{r.BusinessID||'Group'} · {date(r.RequestedAt)} · {r.RequestedBy||'Unknown requester'}</small></div><div className="core-approval-meta"><b>{r.Amount?money(r.Amount):'—'}</b><span className={'core-status '+statusClass(r.Status)}>{r.Status||'—'}</span></div>{String(r.Status).toUpperCase()==='PENDING'&&<div className="core-approval-actions"><button disabled={!!busy} onClick={()=>decide(r,'APPROVED')}>{busy===r.ApprovalID?'Saving…':'Record approval'}</button><button disabled={!!busy} onClick={()=>decide(r,'REJECTED')}>Reject request</button></div>}</article>)}</div>}</>
}
function AnalyticsPage({rows,metrics,loading,error}){const byBusiness={};rows.forEach(r=>{const k=r.BusinessID||'Unassigned';byBusiness[k]=(byBusiness[k]||0)+1});return <><div className="core-stat-grid"><Stat label="SNAPSHOT COVERAGE" value={rows.length} detail="Financial snapshot rows"/><Stat label="REGISTERED BUSINESSES" value={metrics.registeredBusinesses??7} detail="In business registry"/><Stat label="CONNECTED SYSTEMS" value={metrics.configuredIntegrations??0} detail="Configured integrations"/><Stat label="HEALTHY SYSTEMS" value={metrics.healthyIntegrations??0} detail="Healthy integrations"/></div><SectionHead eyebrow="GROUP REPORTING" title="Analytics data coverage" detail="Coverage counts are derived from the records currently available in Core."/><Table loading={loading} rows={Object.entries(byBusiness).map(([BusinessID,Records])=>({BusinessID,Records}))} empty="No reporting data yet" columns={[{key:'BusinessID',label:'Business'},{key:'Records',label:'Snapshot records'}]}/>{error&&<div className="core-inline-error">{error}</div>}<p className="core-data-warning">Trend charts, profit-and-loss consolidation and KPI comparisons require verified historical data from the business connectors.</p></>}
function AuditPage({rows,loading,error}){return <><SectionHead eyebrow="CONTROL EVIDENCE" title="Core audit trail" detail="Recent events recorded by the Core application."/><p className="core-data-warning">Application audit records are append-only through Core, but Google Sheets is not tamper-proof immutable storage.</p>{error&&<div className="core-inline-error">{error}</div>}<Table loading={loading} rows={rows} empty="No audit events recorded" columns={[{key:'CreatedAt',label:'Timestamp',render:v=>date(v)},{key:'ActorEmail',label:'Actor'},{key:'Action',label:'Action'},{key:'EntityType',label:'Entity type'},{key:'EntityID',label:'Entity ID'},{key:'Result',label:'Result'},{key:'MetadataJSON',label:'Details',render:v=><span className="core-mono">{v||'—'}</span>}]}/></>}
function IntegrationPage({rows,loading,error,setupItems,setupLoading}){const healthy=rows.filter(r=>String(r.Status).toUpperCase()==='HEALTHY').length;return <><SectionHead eyebrow="IMPLEMENTATION CONTROL" title="Pending configuration" detail="Complete each prerequisite before enabling production integrations."/><SetupChecklist items={setupItems} loading={setupLoading}/><div className="core-stat-grid"><Stat label="REGISTERED CONNECTORS" value={rows.length} detail="Integration registry"/><Stat label="HEALTHY" value={healthy} detail="Last reported healthy"/><Stat label="NOT CONFIGURED" value={rows.filter(r=>String(r.Status).toUpperCase()==='NOT_CONFIGURED').length} detail="Awaiting secure setup"/></div><SectionHead eyebrow="SYSTEM CONNECTIVITY" title="Integration health" detail="Server-side connectors and their latest reported status."/><p className="core-data-warning">Endpoint credentials are intentionally not displayed in this workspace. Health status is not inferred from a configured URL.</p>{error&&<div className="core-inline-error">{error}</div>}<Table loading={loading} rows={rows} empty="No integrations registered" columns={[{key:'BusinessID',label:'Business'},{key:'IntegrationName',label:'Connector'},{key:'AuthMode',label:'Auth mode'},{key:'Status',label:'Status',render:v=><span className={'core-status '+statusClass(v)}>{String(v||'UNKNOWN').replace(/_/g,' ')}</span>},{key:'LastHealthCheckAt',label:'Last health check',render:v=>date(v)},{key:'LastSyncAt',label:'Last sync',render:v=>date(v)},{key:'LastError',label:'Last issue'}]}/></>}
function SetupChecklist({items,loading}){const pending=(items||[]).filter(x=>x.status!=='COMPLETE').length;return <div className="core-setup-card"><div className="core-setup-head"><div><span>CONFIGURATION PROGRESS</span><strong>{loading?'Checking…':pending+' pending · '+((items||[]).length-pending)+' complete'}</strong></div><span className="core-setup-progress">{items?.length?Math.round(((items.length-pending)/items.length)*100):0}%</span></div><div className="core-setup-track"><i style={{width:(items?.length?((items.length-pending)/items.length)*100:0)+'%'}}/></div><div className="core-setup-list">{(items||[]).map(x=><div key={x.id}><span className={'core-setup-check '+(x.status==='COMPLETE'?'done':'')}>{x.status==='COMPLETE'?'✓':'!'}</span><div><strong>{x.label}</strong><small>{x.description}</small></div><b>{x.status==='COMPLETE'?'COMPLETE':'PENDING'}</b></div>)}</div></div>}
function SettingsPage({user,configured,setupItems,setupLoading}){return <><SectionHead eyebrow="WORKSPACE CONFIGURATION" title="Core settings" detail="Configuration status for this Core deployment."/><SetupChecklist items={setupItems} loading={setupLoading}/><div className="core-settings-list"><div><span>Workspace</span><strong>Trusted Circle Core</strong></div><div><span>Access policy</span><strong>Super Owner only</strong></div><div><span>Authenticated account</span><strong>{user.email||user.Email||'—'}</strong></div><div><span>Core API endpoint</span><strong>{configured?'Configured':'Fallback mode — dedicated Core API not configured'}</strong></div><div><span>Session storage</span><strong>Browser session storage + server-side session validation</strong></div><div><span>Business integrations</span><strong>Not configured until individually authorized</strong></div></div><p className="core-data-warning">Secrets, spreadsheet IDs and API credentials must remain in Apps Script Script Properties. Do not enter them into this page or commit them to GitHub.</p></>}
function Login({email,setEmail,password,setPassword,showPassword,setShowPassword,loading,error,onSubmit,loginStep,setLoginStep,otp,setOtp}){
 return <div className="core-login-shell"><section className="core-login-story"><a className="core-brand core-brand-light" href="./Core.html"><img src={LOGO} alt="Trusted Circle"/><span><strong>Trusted Circle</strong><small>CORE</small></span></a><div className="core-story-copy"><span className="core-story-kicker">PRIVATE EXECUTIVE WORKSPACE</span><h1>One circle.<br/>A clearer view<br/>of everything.</h1><p>One secure command workspace for group oversight, financial visibility and controlled operations across Trusted Circle.</p><div className="core-story-pills"><span>Group visibility</span><span>Owner-led control</span><span>Connected systems</span></div></div><div className="core-story-foot">PRIVATE BY DESIGN <span>·</span> TRUSTED CIRCLE CORE</div></section><main className="core-login-main"><div className="core-login-card"><div className="core-login-mobile-brand"><img src={LOGO} alt="Trusted Circle"/><strong>Trusted Circle</strong></div><div className="core-login-kicker"><i></i> SUPER OWNER ACCESS</div><h2>{loginStep==='otp'?'Verify your sign-in':'Welcome to Core'}</h2><p className="core-login-intro">{loginStep==='otp'?'Enter the six-digit code sent to your administrator email. It expires in five minutes.':'Sign in with your existing Trusted Circle Admin Portal credentials.'}</p><form onSubmit={onSubmit}>{loginStep==='otp'?<><label htmlFor="core-otp">Six-digit verification code</label><input id="core-otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6" pattern="[0-9]{6}" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="Enter 6-digit code" required/><button type="button" className="core-back-login" onClick={()=>{setLoginStep('credentials');setOtp('');}}>← Back to administrator sign in</button></>:<><label htmlFor="core-email">Admin email</label><input id="core-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/><label htmlFor="core-password">Admin password</label><div className="core-password-wrap"><input id="core-password" type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div></>}{error&&<div className="core-error" role="alert">{error}</div>}<button className="core-submit" disabled={loading||(loginStep==='otp'&&otp.length!==6)}>{loading?<span className="core-spinner"></span>:null}{loading?'Verifying…':loginStep==='otp'?'Verify and continue':'Sign in securely'} <b>→</b></button></form><div className="core-login-security"><span>◆</span> Credentials verified by Trusted Circle's existing admin backend.</div><div className="core-login-foot">No public registration <span>·</span> Authorized administrator only</div></div></main></div>
}
ReactDOM.createRoot(document.getElementById('root')).render(<CoreApp/>)
