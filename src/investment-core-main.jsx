import React from 'react'
import ReactDOM from 'react-dom/client'
import './investment-core.css'

function InvestmentCore(){
 return <main className="tc-invest-shell">
  <header className="tc-invest-top"><a href="../Core.html">Trusted Circle <small>CORE</small></a><span>INVESTMENT BUSINESS</span><a className="tc-invest-back" href="../Core.html">Back to Core</a></header>
  <section className="tc-invest-hero"><span>NEW BUSINESS SEGMENT</span><h1>Trusted Circle Invest</h1><p>Investor onboarding, investment servicing and transparent portfolio administration.</p><b>BUSINESS REGISTERED · PRODUCT DESIGN IN PROGRESS</b></section>
  <section className="tc-invest-grid">
   <article><small>01 / ONBOARDING</small><h2>Investor registration & KYC</h2><p>Investor profile, verified email, identity documents, bank and UPI details, document consent and digitally signed agreement.</p></article>
   <article><small>02 / INVESTMENT LEDGER</small><h2>Investment lifecycle</h2><p>Record deposits, confirmed investments, income allocations, withdrawals, exits and a complete investor-wise ledger.</p></article>
   <article><small>03 / PAYMENTS</small><h2>Payment reconciliation</h2><p>Plan Razorpay order creation, webhook signature verification, idempotent payment confirmation and reconciliation with the existing payment infrastructure.</p></article>
   <article><small>04 / INVESTOR PORTAL</small><h2>Private investor access</h2><p>Separate email OTP sign-in, investor dashboard, statements, transaction history and investment requests.</p></article>
  </section>
  <footer>Core database and Apps Script are the planned system of record. No investor transactions are enabled in this setup page.</footer>
 </main>
}
ReactDOM.createRoot(document.getElementById('root')).render(<InvestmentCore/>)
