import React,{useCallback,useEffect,useMemo,useState} from 'react'
import ReactDOM from 'react-dom/client'
import {Activity,ArrowLeft,ArrowUpRight,Bell,Boxes,CheckCircle2,ChevronDown,ChevronRight,Clock3,Download,Eye,FileText,Filter,LayoutDashboard,LogOut,Package,Plus,RefreshCw,Search,ShieldCheck,ShoppingBag,Users,WalletCards,X} from 'lucide-react'
import {coreApi} from './core/core-api'
import './shopping-core.css'

const TOKEN_KEY='tc_core_session',USER_KEY='tc_core_user'
const LOGO='https://raw.githubusercontent.com/trustedcircle2026-cloud/Trusted-Circle/main/Logo%20new.jpg'
const menus=[
 {label:'Overview',icon:LayoutDashboard,items:[['Dashboard','dashboard']]},
 {label:'Commerce',icon:ShoppingBag,items:[['Orders','Orders'],['Order Items','OrderItems'],['Payments','Payments'],['Payment Links','PaymentLinks'],['Payment Link Requests','PaymentLinkRequests'],['Payment Link Stock','PaymentLinkStock'],['Vouchers','Vouchers']]},
 {label:'Customers',icon:Users,items:[['Customers','Users'],['Shopping Cart','Cart'],['Notifications','Notifications']]},
 {label:'Catalogue',icon:Boxes,items:[['Products','Products'],['Brands','Brands']]},
 {label:'Wallets',icon:WalletCards,items:[['Cashback Wallet','CashbackWallet'],['Cashback Transactions','CashbackTransactions'],['Cashback Redemptions','WalletRedemptions'],['Money Wallets','MoneyWallets'],['Money Wallet Transactions','MoneyWalletTransactions'],['Money Wallet Actions','MoneyWalletActions']]},
 {label:'Security & Activity',icon:ShieldCheck,items:[['User Sessions','UserSessions'],['OTP History','OTP'],['Audit Logs','AuditLogs'],['Email Queue','EmailQueue'],['Work Queue','worklist']]}
]
const idFields={Users:'UserID',OTP:'OtpID',UserSessions:'SessionID',AuditLogs:'AuditID',Products:'ProductID',Brands:'BrandID',Cart:'CartID',Orders:'OrderID',OrderItems:'OrderItemID',Payments:'PaymentID',PaymentLinks:'PaymentLinkID',PaymentLinkRequests:'RequestID',PaymentLinkStock:'PaymentLinkStockID',Vouchers:'VoucherID',Notifications:'NotificationID',CashbackWallet:'WalletID',CashbackTransactions:'TransactionID',WalletRedemptions:'RedemptionID',MoneyWallets:'WalletID',MoneyWalletTransactions:'TransactionID',MoneyWalletActions:'ActionID',EmailQueue:'EmailQueueID'}
const labels={Users:'Customers',OTP:'OTP History',UserSessions:'User Sessions',AuditLogs:'Audit Logs',Products:'Products',Brands:'Brands',Cart:'Shopping Cart',Orders:'Orders',OrderItems:'Order Items',Payments:'Payments',PaymentLinks:'Payment Links',PaymentLinkRequests:'Payment Link Requests',PaymentLinkStock:'Payment Link Stock',Vouchers:'Vouchers',Notifications:'Notifications',CashbackWallet:'Cashback Wallet',CashbackTransactions:'Cashback Transactions',WalletRedemptions:'Cashback Redemptions',MoneyWallets:'Money Wallets',MoneyWalletTransactions:'Money Wallet Transactions',MoneyWalletActions:'Money Wallet Actions',EmailQueue:'Email Queue'}
const editable={Users:['Name','Email','Role','Status'],Products:['Title','Description','SellingPrice','DiscountPercent','InventoryStatus','Active'],Brands:['Name','Active'],Cart:['Quantity'],Notifications:['Title','Message','ReadAt'],WalletRedemptions:['Status','AdminNote']}
const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(v)||0)
const pretty=v=>{if(v===null||v===undefined||v==='')return '—';if(typeof v==='object')return JSON.stringify(v);if(typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)){const d=new Date(v);if(!isNaN(d))return d.toLocaleString('en-IN')}return String(v)}
const statusClass=v=>String(v||'unknown').toLowerCase().replace(/[^a-z0-9]+/g,'-')
const short=(v,n=24)=>{const s=String(v??'');return s.length>n?s.slice(0,n)+'…':s}
function App(){
 const[token,setToken]=useState(()=>sessionStorage.getItem(TOKEN_KEY)||'')
 const[user,setUser]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(USER_KEY)||'null')}catch{return null}})
 const[active,setActive]=useState('dashboard'),[openMenu,setOpenMenu]=useState('Commerce')
 const[rows,setRows]=useState([]),[columns,setColumns]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState('')
 const[dashboard,setDashboard]=useState(null),[worklist,setWorklist]=useState([])
 const[query,setQuery]=useState(''),[statusFilter,setStatusFilter]=useState('ALL'),[selected,setSelected]=useState(null)
 const[modal,setModal]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const currentMenu=menus.flatMap(m=>m.items).find(x=>x[1]===active)
 const title=currentMenu?.[0]||'Dashboard'
 const request=useCallback(async(operation,args={})=>coreApi.shoppingAdmin(token,operation,args),[token])
 const load=useCallback(async(target=active)=>{
  if(!token)return
  setLoading(true);setError('')
  try{
   if(target==='dashboard'){
    const [d,w]=await Promise.all([request('adminDashboard'),request('adminWorklist')])
    setDashboard(d);setWorklist(w.items||[]);setRows([]);setColumns([])
   }else if(target==='worklist'){
    const w=await request('adminWorklist');setWorklist(w.items||[]);setRows(w.items||[]);setColumns(['title','subtitle','detail','status','priority','sheet','recordId'])
   }else{
    const d=await request('adminTable',{sheet:target});setRows(d.table?.rows||[]);setColumns(d.table?.columns||[])
   }
  }catch(e){setError(e.message||'Unable to load Shopping records.')}
  finally{setLoading(false)}
 },[token,active,request])
 useEffect(()=>{if(!token||!user){window.location.replace('../Core.html');return}load(active)},[token,user,active,load])
 const refresh=()=>load(active)
 const filtered=useMemo(()=>rows.filter(r=>{
  const q=query.trim().toLowerCase(),matches=!q||Object.values(r||{}).some(v=>String(v??'').toLowerCase().includes(q))
  const status=String(r.Status||r.PaymentStatus||r.status||'').toUpperCase()
  return matches&&(statusFilter==='ALL'||status===statusFilter)
 }),[rows,query,statusFilter])
 const allStatuses=useMemo(()=>['ALL',...new Set(rows.map(r=>String(r.Status||r.PaymentStatus||r.status||'').toUpperCase()).filter(Boolean))],[rows])
 async function runAction(operation,args,success){
  setBusy(true);setError('')
  try{await request(operation,args);setNotice(success||'Action completed.');setModal(null);setSelected(null);await load(active)}
  catch(e){setError(e.message||'Action failed.')}
  finally{setBusy(false)}
 }
 async function logout(){const current=token;try{if(current)await coreApi.logout(current)}catch(e){console.warn('Core sign-out:',e.message)}finally{sessionStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(USER_KEY);window.location.href='../Core.html'}}
 const allTables=menus.flatMap(m=>m.items).filter(x=>x[1]!=='dashboard'&&x[1]!=='worklist')
 const counts=dashboard?.tables||{}
 const metrics=dashboard?.metrics||{}
 return <div className="sc-app">
  <header className="sc-header">
   <a className="sc-brand" href="../Core.html"><img src={LOGO}/><span><b>Trusted Circle</b><small>SHOPPING CORE</small></span></a>
   <nav className="sc-nav">
    {menus.map(m=><div className="sc-nav-group" key={m.label} onMouseEnter={()=>setOpenMenu(m.label)} onMouseLeave={()=>setOpenMenu('')} onFocus={()=>setOpenMenu(m.label)}>
     <button type="button" aria-haspopup="true" aria-expanded={openMenu===m.label} className={'sc-nav-trigger '+(m.items.some(x=>x[1]===active)?'active':'')} onClick={()=>setOpenMenu(openMenu===m.label?'':m.label)}><m.icon size={15}/>{m.label}<ChevronDown size={13}/></button>
     {openMenu===m.label&&<div className="sc-dropdown" role="menu">{m.items.map(([label,key],index)=><button type="button" role="menuitem" key={key} className={active===key?'selected':''} onClick={()=>{setActive(key);setOpenMenu('')}}><span className="sc-dropdown-index">{String(index+1).padStart(2,'0')}</span><span className="sc-dropdown-label">{label}</span><ChevronRight size={13}/></button>)}</div>}
    </div>)}
   </nav>
   <div className="sc-header-right"><span className="sc-live"><i/> CORE CONNECTED</span><button className="sc-owner" onClick={()=>setModal({type:'profile'})}>{String(user?.name||user?.Name||'Owner').slice(0,1).toUpperCase()}</button><button className="sc-logout" onClick={logout}><LogOut size={15}/> Exit</button></div>
  </header>
  <div className="sc-subnav"><button onClick={()=>window.location.href='../Core.html'}><ArrowLeft size={14}/> Core Home</button><span>/</span><b>Shopping & Gift Vouchers</b><span>/</span><strong>{title}</strong><div className="sc-subnav-spacer"/><button onClick={refresh} disabled={loading}><RefreshCw size={14}/> Refresh</button><button onClick={()=>setModal({type:'export'})}><Download size={14}/> Export CSV</button></div>
  <main className="sc-main">
   {notice&&<div className="sc-toast"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
   {error&&<div className="sc-error">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
   {active==='dashboard'?<Dashboard dashboard={dashboard} worklist={worklist} loading={loading} onNavigate={setActive} onSelect={setSelected}/>:active==='worklist'?<Worklist items={worklist} loading={loading} onSelect={item=>setModal({type:'work',item})}/>:<section className="sc-section">
    <div className="sc-page-head"><div><span>SHOPPING ADMINISTRATION</span><h1>{title}</h1><p>Live records from the existing Trusted Circle Shopping database.</p></div><div className="sc-page-actions">{active==='PaymentLinkStock'&&<button className="sc-primary" onClick={()=>setModal({type:'stock'})}><Plus size={15}/> Add payment link</button>}<span className="sc-record-count">{filtered.length.toLocaleString('en-IN')} records</span></div></div>
    <div className="sc-toolbar"><div className="sc-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={'Search '+title.toLowerCase()+'…'}/></div><div className="sc-filter"><Filter size={15}/><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{allStatuses.map(s=><option key={s} value={s}>{s==='ALL'?'All statuses':s}</option>)}</select></div><button className="sc-light-btn" onClick={()=>{setQuery('');setStatusFilter('ALL')}}>Clear filters</button></div>
    {loading?<div className="sc-loading"><RefreshCw className="spin"/>Loading {title.toLowerCase()}…</div>:<Records rows={filtered} columns={columns} sheet={active} onSelect={setSelected} onEdit={r=>setModal({type:'edit',sheet:active,row:r})} onAction={r=>setModal({type:'actions',sheet:active,row:r})} />}
   </section>}
   <footer className="sc-footer"><span>Trusted Circle · Shopping Core</span><span>Owner-only workspace · Source of truth: Shopping database</span></footer>
  </main>
  {selected&&<Detail row={selected} sheet={active} onClose={()=>setSelected(null)} onEdit={()=>setModal({type:'edit',sheet:active,row:selected})}/>}
  {modal&&<Modal modal={modal} onClose={()=>setModal(null)} busy={busy} runAction={runAction} user={user} rows={rows} active={active}/>}
 </div>
}
function Dashboard({dashboard,worklist,loading,onNavigate,onSelect}){
 const tables=dashboard?.tables||{},m=dashboard?.metrics||{},names=['Orders','Payments','Users','Products','Brands','Vouchers','PaymentLinkStock','CashbackWallet','CashbackTransactions','WalletRedemptions','MoneyWallets','MoneyWalletTransactions','UserSessions','AuditLogs']
 const count=n=>tables[n]?.rows?.length??'—'
 if(loading&&!dashboard)return <div className="sc-loading"><RefreshCw className="spin"/>Loading Shopping command centre…</div>
 return <section className="sc-section">
  <div className="sc-page-head"><div><span>SHOPPING & GIFT VOUCHERS · COMMAND CENTRE</span><h1>Shopping overview</h1><p>Complete operating view across commerce, customers, payments, wallets and system activity.</p></div><span className="sc-health"><i/> LIVE SOURCE DATA</span></div>
  <div className="sc-metrics"><Metric label="Shoppers" value={m.shoppers??count('Users')} icon={Users} target="Users" onClick={onNavigate}/><Metric label="Orders" value={m.orders??count('Orders')} icon={ShoppingBag} target="Orders" onClick={onNavigate}/><Metric label="Verified collections" value={money(m.revenue)} icon={CheckCircle2} target="Payments" onClick={onNavigate}/><Metric label="Pending orders" value={m.pendingOrders??'—'} icon={Clock3} target="Orders" onClick={onNavigate}/><Metric label="Cashback payouts pending" value={m.pendingRedemptions??'—'} icon={WalletCards} target="WalletRedemptions" onClick={onNavigate}/><Metric label="Payment links available" value={m.availableLinks??'—'} icon={Package} target="PaymentLinkStock" onClick={onNavigate}/></div>
  <div className="sc-dash-grid"><article className="sc-card"><div className="sc-card-head"><div><span>ADMIN WORK QUEUE</span><h2>Needs attention</h2></div><button onClick={()=>onNavigate('worklist')}>Open queue <ArrowUpRight size={14}/></button></div>{worklist.length?worklist.slice(0,7).map((w,i)=><button className="sc-work-row" key={i} onClick={()=>onSelect(w)}><span className={'sc-priority '+statusClass(w.priority)}></span><span><b>{w.title}</b><small>{w.subtitle||w.detail}</small></span><strong>{w.detail||w.status}</strong><ChevronRight size={14}/></button>):<div className="sc-empty-inline">No pending work items.</div>}</article>
  <article className="sc-card"><div className="sc-card-head"><div><span>DATABASE COVERAGE</span><h2>All Shopping records</h2></div><FileText size={17}/></div><div className="sc-count-grid">{names.map(n=><button key={n} onClick={()=>onNavigate(n)}><span>{labels[n]||n}</span><b>{count(n)}</b></button>)}</div></article></div>
  <article className="sc-card sc-quick"><div className="sc-card-head"><div><span>QUICK ACCESS</span><h2>Administration modules</h2></div></div><div className="sc-quick-grid">{menus.flatMap(m=>m.items).filter(x=>x[1]!=='dashboard').map(([label,key])=><button key={key} onClick={()=>onNavigate(key)}><span>{label}</span><ArrowUpRight size={14}/></button>)}</div></article>
 </section>
}
function Metric({label,value,icon:Icon,target,onClick}){return <button className="sc-metric" onClick={()=>onClick(target)}><span><Icon size={17}/></span><small>{label}</small><b>{value}</b><em>Open records <ArrowUpRight size={12}/></em></button>}
function Records({rows,columns,sheet,onSelect,onEdit,onAction}){
 if(!rows.length)return <div className="sc-empty"><FileText size={26}/><b>No records found</b><span>Try clearing the filters or refresh the source.</span></div>
 const keys=(columns||Object.keys(rows[0]||{})).filter(k=>!['Code','Pin','OtpHash','TokenHash'].includes(k)).slice(0,9)
 return <div className="sc-table-wrap"><table className="sc-table"><thead><tr>{keys.map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1')}</th>)}<th>Actions</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r[idFields[sheet]]||i} onClick={()=>onSelect(r)}>{keys.map(k=><td key={k}>{/status/i.test(k)?<span className={'sc-status '+statusClass(r[k])}>{pretty(r[k])}</span>:short(pretty(r[k]),34)}</td>)}<td onClick={e=>e.stopPropagation()}><button className="sc-row-action" onClick={()=>onSelect(r)}><Eye size={14}/> View</button>{editable[sheet]&&<button className="sc-row-action" onClick={()=>onEdit(r)}>Edit</button>}<button className="sc-row-action" onClick={()=>onAction(r)}>Actions</button></td></tr>)}</tbody></table></div>
}
function Worklist({items,loading,onSelect}){return <section className="sc-section"><div className="sc-page-head"><div><span>OPERATIONS CONTROL</span><h1>Work queue</h1><p>Pending payment checks, voucher fulfilment and wallet redemption work.</p></div><span className="sc-record-count">{items.length} open items</span></div>{loading?<div className="sc-loading">Loading work queue…</div>:<div className="sc-work-grid">{items.map((w,i)=><button key={i} className="sc-work-card" onClick={()=>onSelect(w)}><span className={'sc-priority '+statusClass(w.priority)}>{w.priority}</span><b>{w.title}</b><small>{w.subtitle}</small><p>{w.detail}</p><span className="sc-open-link">Review actions <ChevronRight size={14}/></span></button>)}</div>}</section>}
function Detail({row,sheet,onClose,onEdit}){return <div className="sc-overlay" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="sc-modal sc-detail"><div className="sc-modal-head"><div><span>RECORD DETAILS · {labels[sheet]||sheet}</span><h2>{row.OrderNumber||row.Email||row.Title||row.Name||row.TransactionID||row.OrderID||row.RedemptionID||'Record'}</h2></div><button onClick={onClose}><X/></button></div><div className="sc-detail-grid">{Object.entries(row||{}).filter(([k])=>!['Code','Pin','OtpHash','TokenHash'].includes(k)).map(([k,v])=><div key={k}><small>{k.replace(/([A-Z])/g,' $1')}</small><b>{pretty(v)}</b></div>)}</div><div className="sc-modal-actions"><button className="sc-light-btn" onClick={onClose}>Close</button>{editable[sheet]&&<button className="sc-primary" onClick={onEdit}>Edit record</button>}</div></section></div>}
function Modal({modal,onClose,busy,runAction,user,rows,active}){
 const [form,setForm]=useState({}),[reason,setReason]=useState('')
 const set=(k,v)=>setForm(p=>({...p,[k]:v}))
 const sheet=modal.sheet,row=modal.row
 const fields=editable[sheet]||[],recordStatus=String(row?.Status||'').toUpperCase()
 const submit=()=>runAction('adminUpdateRow',{sheet,id:row[idFields[sheet]],patch:form},'Record updated successfully.')
 return <div className="sc-overlay" onMouseDown={e=>e.target===e.currentTarget&&!busy&&onClose()}><section className="sc-modal"><div className="sc-modal-head"><div><span>TRUSTED CIRCLE · SHOPPING CORE</span><h2>{modal.type==='edit'?'Edit '+(labels[sheet]||sheet):modal.type==='stock'?'Add payment link stock':modal.type==='work'?'Review work item':modal.type==='actions'?'Record actions':modal.type==='profile'?'Owner profile':'Export records'}</h2></div><button onClick={onClose} disabled={busy}><X/></button></div>
 {modal.type==='actions'&&<><div className="sc-work-summary"><b>{row?.OrderNumber||row?.OrderID||row?.Email||row?.TransactionID||'Selected record'}</b><p>{sheet} · {recordStatus||'Record'}</p></div>{form.mode==='voucher'?<><div className="sc-form-grid"><label>Voucher code<input value={form.code||''} onChange={e=>set('code',e.target.value)}/></label><label>Voucher PIN (optional)<input value={form.pin||''} onChange={e=>set('pin',e.target.value)}/></label><label>Product ID (optional)<input value={form.productId||''} onChange={e=>set('productId',e.target.value)}/></label></div><p className="sc-modal-note">Voucher is sent only after payment verification. Codes and PINs are not returned to the browser.</p><div className="sc-modal-actions"><button className="sc-light-btn" onClick={()=>set('mode','')}>Back</button><button className="sc-primary" disabled={busy||!form.code} onClick={()=>runAction('adminSendVoucher',{orderId:row.OrderID,code:form.code,pin:form.pin||'',productId:form.productId||''},'Voucher delivery completed.')}>Send voucher</button></div></>:<div className="sc-work-actions">{sheet==='Orders'&&recordStatus==='PENDING_PAYMENT'&&<button className="sc-primary" disabled={busy} onClick={()=>runAction('adminVerifyPayment',{orderId:row.OrderID,provider:'PAYTM_MANUAL'},'Payment verified and order updated.')}>Verify payment</button>}{sheet==='Orders'&&['PAID','PROCESSING'].includes(recordStatus)&&<button className="sc-primary" onClick={()=>set('mode','voucher')}>Send voucher</button>}<button className="sc-light-btn" onClick={onClose}>Close</button></div>}</>}{modal.type==='edit'&&<><p className="sc-modal-note">Only fields permitted by the existing Shopping Admin API can be changed.</p><div className="sc-form-grid">{fields.map(k=><label key={k}>{k}<input value={form[k]??String(row[k]??'')} onChange={e=>set(k,e.target.value)}/></label>)}</div><div className="sc-modal-actions"><button className="sc-light-btn" onClick={onClose}>Cancel</button><button className="sc-primary" disabled={busy||!Object.keys(form).length} onClick={submit}>{busy?'Saving…':'Save changes'}</button></div></>}
 {modal.type==='stock'&&<><div className="sc-form-grid"><label>Denomination<select value={form.denomination||'500'} onChange={e=>set('denomination',e.target.value)}>{[500,1000,1500,2000].map(n=><option value={n} key={n}>₹{n.toLocaleString('en-IN')}</option>)}</select></label><label>Payment link label<input value={form.label||'Pay securely'} onChange={e=>set('label',e.target.value)}/></label><label className="wide">Secure payment URL<input value={form.link||''} onChange={e=>set('link',e.target.value)} placeholder="https://…"/></label><label>Provider link ID<input value={form.providerLinkId||''} onChange={e=>set('providerLinkId',e.target.value)}/></label></div><div className="sc-modal-actions"><button className="sc-light-btn" onClick={onClose}>Cancel</button><button className="sc-primary" disabled={busy||!form.link} onClick={()=>runAction('adminAddPaymentLinkStock',{...form,denomination:Number(form.denomination||500)},'Payment link added to stock.')}>Add link</button></div></>}
 {modal.type==='work'&&<><div className="sc-work-summary"><b>{modal.item.title}</b><p>{modal.item.subtitle} · {modal.item.detail}</p><small>{modal.item.sheet} / {modal.item.recordId}</small></div><label className="sc-reason">Admin note / reason<textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Enter a note for the audit trail…"/></label><div className="sc-work-actions">{(modal.item.actions||['APPROVE','REJECT','CANCEL','REMOVE']).map(a=><button key={a} className={a==='REJECT'||a==='CANCEL'?'sc-danger-btn':'sc-light-btn'} disabled={busy} onClick={()=>runAction('adminWorklistAction',{actionName:a,sheet:modal.item.sheet,recordId:modal.item.recordId,reason},a.replace(/_/g,' ')+' completed.')}>{a.replace(/_/g,' ')}</button>)}</div></>}
 {modal.type==='profile'&&<div className="sc-profile-info"><b>{user?.name||user?.Name||'Super Owner'}</b><span>{user?.email||user?.Email||'—'}</span><small>Authenticated Core owner session</small></div>}
 {modal.type==='export'&&<div className="sc-modal-actions"><button className="sc-primary" onClick={()=>{const csv=[Object.keys(rows[0]||{}).join(','),...rows.map(r=>Object.values(r).map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=(labels[active]||active)+'-records.csv';a.click();URL.revokeObjectURL(a.href);onClose()}}>Download CSV</button></div>}
 </section></div>
}
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>)
