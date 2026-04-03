/**
 * Store Performance Agent
 *
 * Aggregates data from:
 *   - Storetraffic T.M.A.S. API  → Foot traffic per location
 *   - Shopify (Retail)            → POS sales per corporate store
 *
 * Required env vars:
 *   STORETRAFFIC_API_KEY       — T.M.A.S. Traffic Web API key
 *   STORETRAFFIC_BASE_URL      — https://www.smssoftware.net/tmas
 *   SHOPIFY_RETAIL_TOKEN       — Retail Shopify access token
 *   SHOPIFY_RETAIL_DOMAIN      — nectar-life-retail-stores.myshopify.com
 */

const STORE_MAP = [
  { id: 'venetian',        name: 'Venetian',          tmasId: 6660 },
  { id: 'nyny',            name: 'New York New York',  tmasId: 9876 },
  { id: 'caesars',         name: 'Caesars',            tmasId: 9428 },
  { id: 'mgm',             name: 'MGM Grand',          tmasId: 1748 },
  { id: 'downtown_disney', name: 'Downtown Disney',    tmasId: 3663 },
  { id: 'universal',       name: 'Universal',          tmasId: 1124 },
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
    const _trafficRaw = trafficData.map(t => ({ id: t.id, traffic: t.traffic, raw: t._raw }))

    res.status(200).json({ stores, topStore, bottomStore, totalTraffic, totalTransactions, alerts, _trafficRaw })
  } catch (err) {
    console.error('[store-performance]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Storetraffic T.M.A.S. API ───────────────────────────────────────────────

async function fetchTrafficData(date) {
  const apiKey  = process.env.STORETRAFFIC_API_KEY
  const baseUrl = process.env.STORETRAFFIC_BASE_URL || 'https://www.smssoftware.net/tmas'

  if (!apiKey) return STORE_MAP.map(store => ({ id: store.id, traffic: 0, hourlyPeak: null, hourlyTrough: null }))

  // Format date as MM/dd/YYYY for T.M.A.S. API
  const [year, month, day] = date.split('-')
  const fDate = `${month}/${day}/${year}`

  const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
  const results = []

  for (const store of STORE_MAP) {
    if (!store.tmasId) {
      results.push({ id: store.id, traffic: 0, hourlyPeak: null, hourlyTrough: null })
      continue
    }
    try {
      const url = `${baseUrl}/manTrafExp?fromDate=${fDate}&toDate=${fDate}&interval=1440&hours=0&reqType=td&apiKey=${apiKey}&locationId=${store.tmasId}`
      const text = await fetch(url).then(r => r.text())
      const traffic = parseTrafficCount(text)
      results.push({ id: store.id, traffic, hourlyPeak: null, hourlyTrough: null, _raw: text.slice(0, 300) })
    } catch (e) {
      results.push({ id: store.id, traffic: 0, hourlyPeak: null, hourlyTrough: null })
    }
    await delay(2100) // T.M.A.S. rate limit: 1 req per 2 seconds
  }

  return results
}

function parseTrafficCount(text) {
  // Try JSON first
  try {
    const json = JSON.parse(text)
    // Common JSON shapes: { traffic: N }, { count: N }, { total: N }, array of records
    if (typeof json.traffic === 'number') return json.traffic
    if (typeof json.count   === 'number') return json.count
    if (typeof json.total   === 'number') return json.total
    if (Array.isArray(json) && json[0]?.traffic) return json.reduce((s, r) => s + (parseInt(r.traffic) || 0), 0)
  } catch {}
  // Try XML — look for numeric value in tags like <traffic>N</traffic> or <in>N</in>
  const xmlMatch = text.match(/<(?:traffic|in|count|total|visitors)[^>]*>(\d+)<\//i)
  if (xmlMatch) return parseInt(xmlMatch[1])
  // Try plain number
  const numMatch = text.trim().match(/^\d+$/)
  if (numMatch) return parseInt(numMatch[0])
  return 0
}

// Keywords to match Shopify location names → STORE_MAP IDs
const STORE_KEYWORDS = {
  venetian:        ['venetian'],
  nyny:            ['new york', 'nyny', 'ny ny'],
  caesars:         ['caesars', 'caesar'],
  mgm:             ['mgm'],
  downtown_disney: ['downtown disney', 'disney', 'anaheim'],
  universal:       ['universal'],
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
