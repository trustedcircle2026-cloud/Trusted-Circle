import React from 'react'
import ReactDOM from 'react-dom/client'
import './shopping-core.css'
const modules={
 'Moneywalletcore.html':{name:'Money Wallet',desc:'Wallet balances, deposits, withdrawals, reservations and the money transaction ledger.'},
 'Cashbackcore.html':{name:'Cashback Wallet',desc:'Cashback balances, earned transactions, redemption requests and payout reconciliation.'},
 'Bookscore.html':{name:'Books & Accounting',desc:'Ledgers, journals, income, expenses, payables, receivables and reconciliation.'},
 'Agentcore.html':{name:'Agent Business',desc:'Agent accounts, client portfolio, commissions, receivables and agent activity.'},
 'Operationscore.html':{name:'Operations ERP',desc:'Operational tasks, work queues, service levels, exceptions and team activity.'},
 'Traderscore.html':{name:'Traders',desc:'Trading accounts, capital movements, positions, performance and risk controls.'}
}
function App(){const page=modules[location.pathname.split('/').pop()]||{name:'Business Module',desc:'Dedicated business workspace.'};return <div style={{minHeight:'100vh',background:'#f4f7f4',fontFamily:'DM Sans,system-ui,sans-serif',color:'#1c3024'}}><header style={{height:70,background:'#fff',borderBottom:'1px solid #e5ece6',display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 28px'}}><b>Trusted Circle <small style={{color:'#849188',letterSpacing:2,fontSize:9}}>CORE</small></b><a href="../Core.html" style={{color:'#176641',fontSize:12,textDecoration:'none'}}>← Back to Core</a></header><main style={{maxWidth:900,margin:'70px auto',padding:'0 22px'}}><small style={{letterSpacing:2,color:'#849188'}}>BUSINESS WORKSPACE</small><h1 style={{fontSize:34,margin:'10px 0'}}>{page.name}</h1><p style={{color:'#718078',lineHeight:1.7}}>{page.desc}</p><section style={{background:'#fff',border:'1px solid #e5ece6',borderRadius:14,padding:24,marginTop:28}}><b>Dedicated workspace reserved</b><p style={{color:'#718078',fontSize:13,lineHeight:1.7}}>This business has its own Core entry page and navigation target. Its source-system connector, complete record views, permissions and tested operational actions will be activated in its integration stage. No sample balances or transactions are displayed as live data.</p><a href="../Core.html" style={{display:'inline-block',background:'#176641',color:'#fff',padding:'10px 16px',borderRadius:8,textDecoration:'none',fontSize:12}}>Return to business registry</a></section></main></div>}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>)
