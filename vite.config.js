import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Production includes the Storefront, Operations ERP, LIC Agent Portal, and Admin Portal.
  // Relative asset URLs keep all standalone portals working on custom domains.
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        admin: 'admin.html',
        core: 'Core.html',
        shoppingCore: 'Core/Shoppingcore.html',
        insuranceCore: 'Core/Insurancecore.html',
        investmentCore: 'Core/Investmentcore.html',
        investor: 'Investor.html',
        moneyWalletCore: 'Core/Moneywalletcore.html',
        cashbackCore: 'Core/Cashbackcore.html',
        booksCore: 'Core/Bookscore.html',
        agentCore: 'Core/Agentcore.html',
        operationsCore: 'Core/Operationscore.html',
        tradersCore: 'Core/Traderscore.html',
        agentPortal: 'agent-portal/index.html',
        adminInsurance: 'admin-portal/index.html',
        insuranceAdmin2: 'insuranceadmin2.html',
        workflowSpace: 'workflowspace.html',
        apps: 'apps/index.html',
        creditCard: 'credit-card/index.html',
        tradersApp: 'traders-app/index.html'
      }
    }
  }
})
