/**
 * Profit Pulse Agent
 *
 * Aggregates data from:
 *   - QuickBooks Online  → P&L, expenses, payroll, wholesale invoices
 *   - Plaid              → Bank account balance, Amex balance
 *   - Amazon SP-API      → Net revenue, fees, payouts
 *   - Shopify (Retail)   → Corporate store revenue
 *   - Shopify (DTC)      → Online store revenue (proxied from Studio or direct)
 *
 * Required env vars:
 *   QUICKBOOKS_CLIENT_ID, QUICKBOOKS_CLIENT_SECRET, QUICKBOOKS_REFRESH_TOKEN, QUICKBOOKS_REALM_ID
 *   PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ACCESS_TOKEN_BANK, PLAID_ACCESS_TOKEN_AMEX
 *   AMAZON_SP_CLIENT_ID, AMAZON_SP_CLIENT_SECRET, AMAZON_SP_REFRESH_TOKEN, AMAZON_SP_SELLER_ID
 *   SHOPIFY_RETAIL_TOKEN, SHOPIFY_RETAIL_DOMAIN
 *   SHOPIFY_DTC_TOKEN,    SHOPIFY_DTC_DOMAIN  (or proxy to Studio)
 *
 * Produces:
 *   → Cash position (bank + Amex)
 *   → Daily P&L by channel: Corporate Retail · Online DTC · Wholesale · Amazon · Sublease
 *   → Margin by channel (must be ≥ 70%)
 *   → Receivables aging (who owes what and when)
 *   → Distributor payment compliance (UAE/Exotic Colors)
 */

export default async function handler(req, res) {
  try {
    const [cash, channels, receivables] = await Promise.all([
      fetchCashPosition(),
      fetchChannelPnL(),
      fetchReceivables(),
    ])

    const alerts = buildAlerts({ cash, channels, receivables })

    res.status(200).json({ cash, channels, receivables, alerts })
  } catch (err) {
    console.error('[profit-pulse]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Cash position via Plaid ──────────────────────────────────────────────────

async function fetchCashPosition() {
  // TODO: Call Plaid /accounts/balance/get for each access token
  // Docs: https://plaid.com/docs/api/products/balance/
  //
  // const bankResp = await fetch('https://production.plaid.com/accounts/balance/get', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify({
  //     client_id: process.env.PLAID_CLIENT_ID,
  //     secret:    process.env.PLAID_SECRET,
  //     access_token: process.env.PLAID_ACCESS_TOKEN_BANK,
  //   }),
  // }).then(r => r.json())
  //
  // const amexResp = await fetch('https://production.plaid.com/accounts/balance/get', {
  //   ...
  //   body: JSON.stringify({ ..., access_token: process.env.PLAID_ACCESS_TOKEN_AMEX }),
  // }).then(r => r.json())
  //
  // const bankBalance = bankResp.accounts.reduce((s, a) => s + a.balances.current, 0)
  // const amexBalance = amexResp.accounts.reduce((s, a) => s + a.balances.current, 0)

  return {
    bank:        '$0.00',   // replace with real
    amex:        '$0.00',   // replace with real
    total:       '$0.00',   // bank + amex
    receivables: '$0.00',   // outstanding aged
  }
}

// ─── P&L by channel via QuickBooks + each platform ───────────────────────────

async function fetchChannelPnL() {
  // TODO: QuickBooks P&L report filtered by Class
  // Docs: https://developer.intuit.com/app/developer/qbo/docs/api/accounting/report-entities/profitandloss
  //
  // First: refresh QB access token
  // GET https://quickbooks.api.intuit.com/v3/company/{realmId}/reports/ProfitAndLoss
  //   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
  //   &summarize_column_by=Class
  //
  // Classes to map: Corporate Retail · Online DTC · Wholesale · Amazon · Sublease

  return [
    { name: 'Corporate Retail', revenue: '$0',  cogs: '$0', margin: '0%', adSpend: null,  net: '$0', status: 'ok' },
    { name: 'Online DTC',       revenue: '$0',  cogs: '$0', margin: '0%', adSpend: '$0', net: '$0', status: 'ok' },
    { name: 'Amazon',           revenue: '$0',  cogs: '$0', margin: '0%', adSpend: '$0', net: '$0', status: 'ok' },
    { name: 'Wholesale / B2B',  revenue: '$0',  cogs: '$0', margin: '0%', adSpend: null,  net: '$0', status: 'ok' },
    { name: 'Sublease Income',  revenue: '$0',  cogs: '$0', margin: '—',  adSpend: null,  net: '$0', status: 'ok' },
  ]
}

// ─── Receivables aging via QuickBooks ────────────────────────────────────────

async function fetchReceivables() {
  // TODO: QuickBooks AgedReceivableDetail report
  // GET https://quickbooks.api.intuit.com/v3/company/{realmId}/reports/AgedReceivableDetail
  //
  // Filter to: UAE Distributor (Exotic Colors), Japan pipeline, any corporate gifting accounts
  // Flag anything > 14 days as follow-up, > 30 days as overdue

  return [
    { partner: 'UAE Distributor (Exotic Colors)', amount: '$0', invoiceDate: '—', daysOverdue: 0 },
    { partner: 'Japan Pipeline',                  amount: '$0', invoiceDate: '—', daysOverdue: 0 },
  ]
}

// ─── Alert logic ─────────────────────────────────────────────────────────────

function buildAlerts({ cash, channels, receivables }) {
  const alerts = []

  channels.forEach(ch => {
    const margin = parseFloat(ch.margin)
    if (!isNaN(margin) && margin < 70) {
      alerts.push({ priority: 'red', title: `${ch.name} margin below 70%`, detail: `Currently ${ch.margin} — investigate COGS or pricing.` })
    }
  })

  receivables.forEach(r => {
    if (r.daysOverdue > 30) {
      alerts.push({ priority: 'red', title: `${r.partner} overdue`, detail: `${r.amount} outstanding for ${r.daysOverdue} days.` })
    } else if (r.daysOverdue > 14) {
      alerts.push({ priority: 'yellow', title: `${r.partner} follow-up needed`, detail: `${r.amount} — ${r.daysOverdue} days since invoice.` })
    }
  })

  return alerts
}
