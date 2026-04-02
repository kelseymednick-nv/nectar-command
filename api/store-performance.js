/**
 * Store Performance Agent
 *
 * Aggregates data from:
 *   - Storetraffic T.M.A.S. API  → Foot traffic per location, per hour
 *   - Shopify (Retail)            → POS sales per corporate store
 *
 * Required env vars:
 *   STORETRAFFIC_API_KEY       — chain-level API key from T.M.A.S.
 *   STORETRAFFIC_CHAIN_ID      — your chain ID in T.M.A.S.
 *   SHOPIFY_RETAIL_TOKEN       — Retail Shopify access token
 *   SHOPIFY_RETAIL_DOMAIN      — e.g. nectarretail.myshopify.com
 *
 * Store IDs to configure in T.M.A.S. (map name → location_id):
 *   venetian, nyny, caesars, mgm, resorts_world, downtown_disney
 *
 * Produces:
 *   → Foot traffic per location per hour
 *   → Conversion rate: traffic vs transactions
 *   → Revenue per store
 *   → Average Transaction Value (ATV)
 *   → Underperforming location alerts
 */

const STORE_MAP = [
  { id: 'venetian',        name: 'Venetian',          tmasId: null }, // TODO: set T.M.A.S. location IDs
  { id: 'nyny',            name: 'New York New York',  tmasId: null },
  { id: 'caesars',         name: 'Caesars',            tmasId: null },
  { id: 'mgm',             name: 'MGM Grand',          tmasId: null },
  { id: 'resorts_world',   name: 'Resorts World',      tmasId: null },
  { id: 'downtown_disney', name: 'Downtown Disney',    tmasId: null },
]

const CONVERSION_FLOOR = 12  // % — alert if below this
const CONVERSION_TARGET = 20 // % — healthy benchmark

export default async function handler(req, res) {
  try {
    const today = new Date().toISOString().split('T')[0]

    const [trafficData, shopifyData] = await Promise.all([
      fetchTrafficData(today),
      fetchRetailShopifyData(today),
    ])

    const stores = mergeStoreData(trafficData, shopifyData)
    const { topStore, bottomStore, totalTraffic, totalTransactions, alerts } = analyzeStores(stores)

    res.status(200).json({ stores, topStore, bottomStore, totalTraffic, totalTransactions, alerts })
  } catch (err) {
    console.error('[store-performance]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Storetraffic T.M.A.S. API ───────────────────────────────────────────────

async function fetchTrafficData(date) {
  // TODO: Replace with real T.M.A.S. REST API call
  // Docs: Contact Storetraffic for T.M.A.S. REST API documentation
  //
  // Base URL: https://api.storetraffic.com/v1  (confirm with your T.M.A.S. rep)
  // Auth: API key header → X-API-KEY: process.env.STORETRAFFIC_API_KEY
  //
  // GET /chains/{chainId}/locations?date={date}
  //   Returns traffic counts per location for the given date
  //
  // GET /chains/{chainId}/locations/{locationId}/hourly?date={date}
  //   Returns hourly traffic breakdown for a single location
  //
  // Example:
  // const resp = await fetch(
  //   `https://api.storetraffic.com/v1/chains/${process.env.STORETRAFFIC_CHAIN_ID}/locations?date=${date}`,
  //   { headers: { 'X-API-KEY': process.env.STORETRAFFIC_API_KEY } }
  // ).then(r => r.json())

  // Stub — returns zero traffic for all stores until API is connected
  return STORE_MAP.map(store => ({
    id:           store.id,
    traffic:      0,
    hourlyPeak:   null,
    hourlyTrough: null,
  }))
}

// Keywords to match Shopify location names → STORE_MAP IDs
const STORE_KEYWORDS = {
  venetian:        ['venetian'],
  nyny:            ['new york', 'nyny', 'ny ny'],
  caesars:         ['caesars', 'caesar'],
  mgm:             ['mgm'],
  resorts_world:   ['resorts world', 'resorts'],
  downtown_disney: ['downtown disney', 'disney'],
}

// ─── Shopify Retail (POS) ─────────────────────────────────────────────────────

async function fetchRetailShopifyData(date) {
  const domain  = process.env.SHOPIFY_RETAIL_DOMAIN
  const token   = process.env.SHOPIFY_RETAIL_TOKEN
  const headers = { 'X-Shopify-Access-Token': token }

  // Yesterday string for comparison
  const yDate = new Date(date)
  yDate.setDate(yDate.getDate() - 1)
  const yesterday = yDate.toISOString().split('T')[0]

  // Fetch locations + today's orders + yesterday's orders in parallel
  const [locResp, todayResp, yestResp] = await Promise.all([
    fetch(`https://${domain}/admin/api/2024-01/locations.json`, { headers }).then(r => r.json()),
    fetch(`https://${domain}/admin/api/2024-01/orders.json?status=any&created_at_min=${date}T00:00:00-08:00&created_at_max=${date}T23:59:59-08:00&limit=250`, { headers }).then(r => r.json()),
    fetch(`https://${domain}/admin/api/2024-01/orders.json?status=any&created_at_min=${yesterday}T00:00:00-08:00&created_at_max=${yesterday}T23:59:59-08:00&limit=250`, { headers }).then(r => r.json()),
  ])

  const locations      = locResp.locations || []
  const todayOrders    = todayResp.orders  || []
  const yestOrders     = yestResp.orders   || []

  // Aggregate orders by location_id
  const aggregate = (orders) => {
    const map = {}
    orders.forEach(order => {
      const lid = order.location_id
      if (!lid) return
      if (!map[lid]) map[lid] = { transactions: 0, revenue: 0 }
      map[lid].transactions++
      map[lid].revenue += parseFloat(order.total_price || 0)
    })
    return map
  }

  const todayByLoc = aggregate(todayOrders)
  const yestByLoc  = aggregate(yestOrders)

  // Match each store in STORE_MAP to a Shopify location by keyword
  return STORE_MAP.map(store => {
    const keywords = STORE_KEYWORDS[store.id] || []
    const loc = locations.find(l =>
      keywords.some(kw => l.name.toLowerCase().includes(kw))
    )

    if (!loc) return { id: store.id, transactions: 0, revenue: 0, atv: 0, vsYesterday: null }

    const today = todayByLoc[loc.id] || { transactions: 0, revenue: 0 }
    const yest  = yestByLoc[loc.id]  || { revenue: 0 }
    const atv   = today.transactions > 0 ? today.revenue / today.transactions : 0
    const vsYesterday = yest.revenue > 0
      ? (((today.revenue - yest.revenue) / yest.revenue) * 100).toFixed(1) + '%'
      : null

    return {
      id:           store.id,
      transactions: today.transactions,
      revenue:      today.revenue,
      atv,
      vsYesterday,
    }
  })
}

// ─── Merge + analyze ──────────────────────────────────────────────────────────

function mergeStoreData(trafficData, shopifyData) {
  return STORE_MAP.map(store => {
    const traffic  = trafficData.find(t => t.id === store.id) || {}
    const shopify  = shopifyData.find(s => s.id === store.id) || {}
    const convRate = traffic.traffic > 0
      ? ((shopify.transactions / traffic.traffic) * 100).toFixed(1) + '%'
      : '—'

    return {
      id:           store.id,
      name:         store.name,
      traffic:      traffic.traffic   ?? 0,
      transactions: shopify.transactions ?? 0,
      conversion:   convRate,
      revenue:      shopify.revenue   ? `$${shopify.revenue.toLocaleString()}` : '$0',
      atv:          shopify.atv       ? `$${shopify.atv.toFixed(2)}` : '$0',
      vsYesterday:  shopify.vsYesterday ?? null,
    }
  })
}

function analyzeStores(stores) {
  const totalTraffic      = stores.reduce((s, st) => s + (st.traffic || 0), 0)
  const totalTransactions = stores.reduce((s, st) => s + (st.transactions || 0), 0)
  const alerts            = []

  const ranked = [...stores].sort((a, b) => {
    const aConv = parseFloat(a.conversion) || 0
    const bConv = parseFloat(b.conversion) || 0
    return bConv - aConv
  })

  stores.forEach(store => {
    const conv = parseFloat(store.conversion)
    if (!isNaN(conv) && conv < CONVERSION_FLOOR) {
      alerts.push({ store: store.name, message: `Conversion rate ${store.conversion} is below ${CONVERSION_FLOOR}% floor. Review staffing and layout.` })
    }
  })

  return {
    topStore:         ranked[0] ? { name: ranked[0].name, conversion: ranked[0].conversion } : null,
    bottomStore:      ranked[ranked.length - 1] ? { name: ranked[ranked.length - 1].name, conversion: ranked[ranked.length - 1].conversion } : null,
    totalTraffic:     totalTraffic.toLocaleString(),
    totalTransactions: totalTransactions.toLocaleString(),
    alerts,
  }
}
