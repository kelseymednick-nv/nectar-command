import { createHmac, createHash } from 'crypto'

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
  const [dtcData, retailData, adSpend, amazonData] = await Promise.all([
    fetchDTCShopify(),
    fetchRetailShopify(),
    fetchAdSpend(),
    fetchAmazon(),
  ])

  const dtcAdSpend = adSpend > 0 ? `$${adSpend.toFixed(2)}` : '$0'

  return [
    { name: 'Retail',          revenue: `$${retailData.revenue.toFixed(2)}`,  cogs: `$${retailData.cogs.toFixed(2)}`,  margin: retailData.revenue > 0 ? `${retailData.margin}%` : '—',   adSpend: null,       net: `$${retailData.net.toFixed(2)}`,   status: retailData.revenue > 0 && retailData.margin < 70 ? 'warn' : 'ok' },
    { name: 'Online',          revenue: `$${dtcData.revenue.toFixed(2)}`,     cogs: `$${dtcData.cogs.toFixed(2)}`,     margin: dtcData.revenue > 0 ? `${dtcData.margin}%` : '—',         adSpend: dtcAdSpend, net: `$${dtcData.net.toFixed(2)}`,      status: dtcData.revenue > 0 && dtcData.margin < 70 ? 'warn' : 'ok' },
    { name: 'Amazon',          revenue: `$${amazonData.revenue.toFixed(2)}`,  cogs: '$0',                              margin: '—',                                                       adSpend: null,       net: `$${amazonData.revenue.toFixed(2)}`, status: 'ok' },
    { name: 'Wholesale / B2B', revenue: '$0',                                 cogs: '$0',                              margin: '—',                                                       adSpend: null,       net: '$0',                              status: 'ok' },
    { name: 'Sublease Income', revenue: '$0',                                 cogs: '$0',                              margin: '—',                                                       adSpend: null,       net: '$0',                              status: 'ok' },
  ]
}

// ─── DTC Shopify revenue + COGS ───────────────────────────────────────────────

// SKU → COGS lookup sourced from Shopify "Cost per item"
// Full map lives in the Nectar Command Data Google Sheet (SKU Dictionary tab)
const SKU_COGS = {
  oil005: 3.39, set118: 16.33, candle18: 8.77, bb132: 2.73, bb131: 1.73,
  scrub26: 2.29, acc30: 39.41, pets001: 14.72, pets002: 12.00, pets10: 16.17,
  pets19: 18.78, pets21: 12.53, whipped23: 3.25, shake16: 5.19, sp59: 0.98,
  sp58: 0.98, cupcake009: 2.71, bb126: 2.45, set117: 5.23, yogurt006: 2.46,
  pets22: 10.45, minishake001: 3.91, shortcake001: 3.78, minis008: 2.85,
  bb125: 2.49, pets26: 1.09, pets25: 1.06, bundle172: 17.15, acc29: 0.59,
  acc28: 0.79, acc27: 0.79, butter18: 2.86, butter13: 2.83, acc26: 2.55,
  acc25: 2.55, bl006: 5.44, butter008: 2.86, butter006: 2.85, butter1004: 2.87,
  butter1003: 2.88, butter1009: 2.83, bb121: 2.81, shake15: 5.02, sp57: 3.40,
  minis007: 2.82, whipped21: 3.31, scrub25: 3.36, cake003: 100.00,
  loofah002: 2.26, bb119: 3.31, bb118: 3.31, sp56: 3.25, oil004: 3.32,
  bb117: 3.36, bb116: 1.52, bb115: 1.83, bb114: 1.63, shake14: 5.20,
  candle16: 8.12, whipped19: 3.23, scrub24: 3.34, boba003: 5.08, boba002: 5.14,
  boba001: 5.08, butter11: 2.80, butter12: 2.78, sp55: 2.00, pets14: 2.00,
  pets13: 2.00, roll1001: 1.66, bb112: 2.74, mom001: 2.28, bb111: 2.28,
  bb110: 2.14, acc23: 85.00, sample002: 0.40, bunny002: 2.30, bunny004: 2.30,
  bb109: 2.35, bb108: 2.15, bb107: 2.19, bb106: 2.13, acc22: 150.00,
  vday003: 1.98, bb105: 1.80, sp54: 5.51, LgWhip004: 4.08, LgWhip003: 4.12,
  LgWhip002: 4.15, LgWhip001: 4.10, LgScrub004: 3.43, LgScrub003: 3.53,
  LgScrub002: 3.63, LgScrub001: 3.58, bb104: 1.75, 'S-16183': 2.99,
  bundle139: 17.59, hw004: 3.08, whip001: 1.41, acc14: 2.55, donut23: 3.94,
  sp52: 3.00, loofah003: 2.23, bb102: 1.13, bb103: 1.10, sample001: 0.40,
  cake001: 190.50, candle12: 7.92, sp51: 4.35, candle13: 7.68, donut21: 2.18,
  pie003: 2.56, mac006: 2.11, cupcake007: 2.97, shake11: 4.24, shake12: 4.14,
  shake13: 4.20, sp50: 4.62, duck16: 2.51, duck17: 2.59, duck20: 2.47,
  'ZTA-S2': 1.66, acc12: 0.25, set94: 10.46, sp49: 4.41, cupcake008: 2.79,
  bl004: 2.11, bl003: 3.21, bl002: 5.76, bl001: 5.92, set93: 24.54,
  bl005: 2.44, bb98: 2.81, bb95: 2.29, sp16: 2.75, pie004: 2.56,
  donut16: 2.33, donut22: 2.20, diffuser001: 10.98, diffuser003: 10.98,
  hw002: 3.02, hw003: 3.12, scrub10: 3.73, whipped007: 3.23, mac005: 2.23,
  mac004: 2.27, mac1001: 2.25, facial1001: 3.28, loofah001: 2.23,
  minisoap101: 3.81, sp11: 2.22, sp12: 2.22, cupcake10281: 3.04, BA011: 4.11,
  shake007: 4.17, bs006: 1.34, bs005: 1.35, bs002: 1.34, shake001: 4.15,
  shake1025: 4.27, shake1021: 4.22, shake1015: 4.07, shake1008: 3.99,
  shake1002: 4.20, bb14: 3.50, bb1102: 3.34, bb1099: 3.43, bb1079: 3.84,
  bb1073: 3.15, bb1010: 1.11, bb1004: 1.11, bb1001: 1.10, bb1007: 1.13,
  bb1003: 1.11, bb1005: 1.10, st001: 5.25, st003: 5.52, st004: 5.55,
  Candle1001: 8.02, bb49: 2.52, bb48: 3.73, DD033: 1.19, DD001: 1.18,
  hw001: 3.11, yogurt003: 2.27, yogurt002: 2.27, yogurt001: 2.28,
  yogurt004: 2.27, lipb103: 1.04, lips101: 1.06, lips103: 1.07, lipb101: 1.05,
  whipped13: 3.20, whipped12: 3.17, whipped1006: 3.21, whipped1005: 3.23,
  whipped1002: 3.23, whipped1003: 3.23, whipped1001: 3.26, whipped1004: 3.22,
  scrub18: 2.11, scrub16: 3.31, scrub11: 2.17, SCRUB1027: 3.25,
  scrub1008: 2.14, scrub1005: 3.34, scrub1004: 2.19, scrub1001: 2.16,
  butter1001: 2.82, butter1002: 4.44, lipb102: 1.05, loofah1004: 2.23,
  loofah1002: 2.23, acc1007: 1.63, scrub1013: 2.15, shake1011: 4.14,
  lips102: 1.08, scrub1018: 2.42, acc10061: 1.40, acc10062: 1.40,
  acc10063: 1.40, acc13: 0.29, bb1075: 3.13, acc1027: 1.16, HC006: 190.50,
  whipped1018: 3.21, set83: 11.70, butter003: 2.82, donut002: 3.88,
  donut004: 3.87, donut006: 3.86, donut10: 3.89, donut12: 3.81,
  bundle002: 15.54, bs001: 1.34, 'ZTA-M1': 2.95, 'ZTA-M2': 2.22,
  acc002: 0.37, acc003: 0.37, 'ZTA-S1': 1.95, 'ZTA-L2': 3.85, 'ZTA-L1': 3.85,
  sp36: 3.40, sp46: 5.33, minisNYNY: 3.70,
}

async function fetchDTCShopify() {
  const domain = process.env.SHOPIFY_DTC_DOMAIN
  const token  = process.env.SHOPIFY_DTC_TOKEN

  if (!domain || !token) {
    console.warn('[profit-pulse] DTC Shopify env vars not set')
    return { revenue: 0, cogs: 0, net: 0, margin: 0, orders: 0 }
  }

  const headers = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const url = `https://${domain}/admin/api/2024-01/orders.json?status=any&financial_status=paid&created_at_min=${today}T00:00:00-08:00&created_at_max=${today}T23:59:59-08:00&limit=250`

  const resp = await fetch(url, { headers })
  if (!resp.ok) throw new Error(`DTC Shopify error ${resp.status}`)
  const { orders = [] } = await resp.json()

  let revenue = 0
  let cogs    = 0

  orders.forEach(order => {
    revenue += parseFloat(order.total_price || 0)
    ;(order.line_items || []).forEach(item => {
      const itemCogs = SKU_COGS[item.sku] ?? 0
      cogs += itemCogs * (item.quantity || 1)
    })
  })

  const net    = revenue - cogs
  const margin = revenue > 0 ? parseFloat(((net / revenue) * 100).toFixed(1)) : 0

  return { revenue, cogs, net, margin, orders: orders.length }
}

// ─── Retail Shopify revenue + COGS ───────────────────────────────────────────

async function fetchRetailShopify() {
  const domain = process.env.SHOPIFY_RETAIL_DOMAIN
  const token  = process.env.SHOPIFY_RETAIL_TOKEN

  if (!domain || !token) {
    console.warn('[profit-pulse] Retail Shopify env vars not set')
    return { revenue: 0, cogs: 0, net: 0, margin: 0, orders: 0 }
  }

  const headers = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const url = `https://${domain}/admin/api/2024-01/orders.json?status=any&financial_status=paid&created_at_min=${today}T00:00:00-08:00&created_at_max=${today}T23:59:59-08:00&limit=250`

  const resp = await fetch(url, { headers })
  if (!resp.ok) throw new Error(`Retail Shopify error ${resp.status}`)
  const { orders = [] } = await resp.json()

  let revenue = 0
  let cogs    = 0

  orders.forEach(order => {
    revenue += parseFloat(order.total_price || 0)
    ;(order.line_items || []).forEach(item => {
      const itemCogs = SKU_COGS[item.sku] ?? 0
      cogs += itemCogs * (item.quantity || 1)
    })
  })

  const net    = revenue - cogs
  const margin = revenue > 0 ? parseFloat(((net / revenue) * 100).toFixed(1)) : 0

  return { revenue, cogs, net, margin, orders: orders.length }
}

// ─── Ad spend (Meta + Google) for today ──────────────────────────────────────

async function fetchAdSpend() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  let total = 0

  // Meta — today's spend
  try {
    const metaToken   = process.env.META_ACCESS_TOKEN
    const metaAccount = process.env.META_AD_ACCOUNT_ID
    if (metaToken && metaAccount) {
      const resp = await fetch(
        `https://graph.facebook.com/v19.0/act_${metaAccount}/insights?fields=spend&time_range={"since":"${today}","until":"${today}"}&access_token=${metaToken}`
      ).then(r => r.json())
      const spend = parseFloat(resp.data?.[0]?.spend || 0)
      total += spend
    }
  } catch (err) {
    console.warn('[profit-pulse] Meta ad spend fetch failed:', err.message)
  }

  // Google Ads — today's spend
  try {
    const developerToken  = process.env.GOOGLE_ADS_DEVELOPER_TOKEN
    const clientId        = process.env.GOOGLE_ADS_CLIENT_ID
    const clientSecret    = process.env.GOOGLE_ADS_CLIENT_SECRET
    const refreshToken    = process.env.GOOGLE_ADS_REFRESH_TOKEN
    const customerId      = process.env.GOOGLE_ADS_CUSTOMER_ID
    const loginCustomerId = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID

    if (developerToken && clientId && clientSecret && refreshToken && customerId) {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' })
      })
      const tokenData = await tokenRes.json()
      if (tokenData.access_token) {
        const cid = customerId.replace(/-/g, '')
        const cleanLoginId = loginCustomerId ? loginCustomerId.replace(/-/g, '') : null
        const headers = {
          'Authorization': `Bearer ${tokenData.access_token}`,
          'developer-token': developerToken,
          'Content-Type': 'application/json',
          ...(cleanLoginId && cleanLoginId !== cid ? { 'login-customer-id': cleanLoginId } : {})
        }
        const gaqlBase = `https://googleads.googleapis.com/v20/customers/${cid}/googleAds:searchStream`
        const r = await fetch(gaqlBase, {
          method: 'POST', headers,
          body: JSON.stringify({ query: `SELECT metrics.cost_micros FROM campaign WHERE segments.date = '${today}'` })
        })
        const data = await r.json()
        const results = Array.isArray(data) ? data.flatMap(c => c.results || []) : (data[0]?.results || [])
        const spend = results.reduce((s, row) => s + parseInt(row.metrics?.costMicros || 0), 0) / 1e6
        total += spend
      }
    }
  } catch (err) {
    console.warn('[profit-pulse] Google ad spend fetch failed:', err.message)
  }

  return total
}

// ─── Amazon SP-API orders ─────────────────────────────────────────────────────

async function fetchAmazon() {
  const clientId     = process.env.AMAZON_SP_CLIENT_ID
  const clientSecret = process.env.AMAZON_SP_CLIENT_SECRET
  const refreshToken = process.env.AMAZON_SP_REFRESH_TOKEN
  const awsKeyId     = process.env.AMAZON_SP_AWS_ACCESS_KEY_ID
  const awsSecret    = process.env.AMAZON_SP_AWS_SECRET_ACCESS_KEY

  if (!clientId || !clientSecret || !refreshToken || !awsKeyId || !awsSecret) {
    console.warn('[profit-pulse] Amazon SP-API env vars not set')
    return { revenue: 0, orders: 0 }
  }

  try {
    // ── 1. Exchange refresh token for LWA access token ──────────────────────
    const tokenRes = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type:    'refresh_token',
        refresh_token: refreshToken,
        client_id:     clientId,
        client_secret: clientSecret,
      }),
    })
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) {
      console.warn('[profit-pulse] Amazon LWA token exchange failed:', JSON.stringify(tokenData).slice(0, 300))
      return { revenue: 0, orders: 0 }
    }
    const accessToken = tokenData.access_token

    // ── 2. Build request ─────────────────────────────────────────────────────
    const today        = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
    const host         = 'sellingpartnerapi-na.amazon.com'
    const path         = '/orders/v0/orders'
    const method       = 'GET'
    const region       = 'us-east-1'
    const service      = 'execute-api'

    // CreatedBefore must be at least 2 minutes before current time (Amazon requirement)
    const twoMinsAgo = new Date(now.getTime() - 3 * 60 * 1000).toISOString().replace(/\.\d{3}/, '')
    const rawParams = {
      CreatedAfter:      `${today}T00:00:00Z`,
      CreatedBefore:     twoMinsAgo,
      MarketplaceIds:    'ATVPDKIKX0DER',
      MaxResultsPerPage: '100',
      OrderStatuses:     'Shipped,Unshipped,PartiallyShipped,Pending',
    }
    const queryString = Object.keys(rawParams)
      .sort()
      .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(rawParams[k])}`)
      .join('&')

    // ── 3. AWS Signature V4 ──────────────────────────────────────────────────
    const now       = new Date()
    const amzDate   = now.toISOString().replace(/[:-]/g, '').replace(/\.\d{3}/, '')  // e.g. 20260409T123456Z
    const dateStamp = amzDate.slice(0, 8)

    const canonicalHeaders = `host:${host}\nx-amz-access-token:${accessToken}\nx-amz-date:${amzDate}\n`
    const signedHeaders    = 'host;x-amz-access-token;x-amz-date'
    const payloadHash      = createHash('sha256').update('').digest('hex')

    const canonicalRequest = [method, path, queryString, canonicalHeaders, signedHeaders, payloadHash].join('\n')

    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
    const stringToSign    = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n')

    const hmac = (key, data) => createHmac('sha256', key).update(data).digest()
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${awsSecret}`, dateStamp), region), service), 'aws4_request')
    const signature  = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

    const authHeader = `AWS4-HMAC-SHA256 Credential=${awsKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

    // ── 4. Call SP-API Orders endpoint (with pagination) ────────────────────
    const makeSignedRequest = async (url) => {
      const reqNow       = new Date()
      const reqAmzDate   = reqNow.toISOString().replace(/[:-]/g, '').replace(/\.\d{3}/, '')
      const reqDateStamp = reqAmzDate.slice(0, 8)
      const reqUrl       = new URL(url)
      const reqPath      = reqUrl.pathname
      const reqQuery     = reqUrl.search.slice(1) // strip leading '?'

      const reqCanonicalHeaders = `host:${host}\nx-amz-access-token:${accessToken}\nx-amz-date:${reqAmzDate}\n`
      const reqCanonicalRequest = ['GET', reqPath, reqQuery, reqCanonicalHeaders, signedHeaders, payloadHash].join('\n')
      const reqCredScope        = `${reqDateStamp}/${region}/${service}/aws4_request`
      const reqStringToSign     = ['AWS4-HMAC-SHA256', reqAmzDate, reqCredScope, createHash('sha256').update(reqCanonicalRequest).digest('hex')].join('\n')
      const reqSigningKey       = hmac(hmac(hmac(hmac(`AWS4${awsSecret}`, reqDateStamp), region), service), 'aws4_request')
      const reqSig              = createHmac('sha256', reqSigningKey).update(reqStringToSign).digest('hex')
      const reqAuth             = `AWS4-HMAC-SHA256 Credential=${awsKeyId}/${reqCredScope}, SignedHeaders=${signedHeaders}, Signature=${reqSig}`

      return fetch(url, {
        method: 'GET',
        headers: { 'x-amz-access-token': accessToken, 'x-amz-date': reqAmzDate, Authorization: reqAuth },
      })
    }

    let allOrders = []
    let nextToken = null
    let page = 0

    do {
      const url = nextToken
        ? `https://${host}${path}?NextToken=${encodeURIComponent(nextToken)}`
        : `https://${host}${path}?${queryString}`

      const apiRes  = await makeSignedRequest(url)
      const apiData = await apiRes.json()

      if (!apiRes.ok || !apiData.payload) {
        console.warn('[profit-pulse] Amazon SP-API error:', JSON.stringify(apiData).slice(0, 400))
        break
      }

      allOrders = allOrders.concat(apiData.payload.Orders || [])
      nextToken = apiData.payload.NextToken || null
      page++
    } while (nextToken && page < 10) // safety cap: max 10 pages (1000 orders)

    // ── 5. Sum order totals ──────────────────────────────────────────────────
    let revenue = 0
    allOrders.forEach(order => {
      revenue += parseFloat(order.OrderTotal?.Amount || 0)
    })

    return { revenue, orders: allOrders.length }
  } catch (err) {
    console.warn('[profit-pulse] Amazon fetch error:', err.message)
    return { revenue: 0, orders: 0 }
  }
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
    const revenue = parseFloat(ch.revenue.replace(/[$,]/g, ''))
    if (!isNaN(margin) && revenue > 0 && margin < 70) {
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
