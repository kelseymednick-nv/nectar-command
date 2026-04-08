/**
 * Growth Intelligence Agent
 *
 * Proxies to Nectar Studio's existing API endpoints (POST with API keys).
 * No duplicate integrations — Studio owns Klaviyo, Meta, Google Ads, Shopify DTC.
 *
 * Required env vars:
 *   STUDIO_BASE_URL              — e.g. https://nectar-studio-yrgp.vercel.app
 *   KLAVIYO_API_KEY              — same key used in Studio
 *   META_ACCESS_TOKEN            — same token used in Studio
 *   META_AD_ACCOUNT_ID           — Nectar Life ad account ID
 *   META_APP_ID                  — for long-lived token exchange
 *   META_APP_SECRET              — for long-lived token exchange
 *   GOOGLE_ADS_DEVELOPER_TOKEN   — same as Studio
 *   GOOGLE_ADS_CLIENT_ID         — same as Studio
 *   GOOGLE_ADS_CLIENT_SECRET     — same as Studio
 *   GOOGLE_ADS_REFRESH_TOKEN     — same as Studio
 *   GOOGLE_ADS_CUSTOMER_ID       — same as Studio
 *   GOOGLE_ADS_LOGIN_CUSTOMER_ID — same as Studio
 */

async function fetchMetaDirect(token, accountId) {
  // Call Meta Graph API directly — bypasses Studio token handling entirely
  if (!token || !accountId) return { _error: 'missing token or accountId' }
  const base = 'https://graph.facebook.com/v19.0'
  try {
    const summaryResp = await fetch(
      `${base}/act_${accountId}/insights?fields=spend,purchase_roas,actions,action_values,impressions,clicks,ctr,frequency&date_preset=last_7d&access_token=${token}`
    ).then(r => r.json())

    if (summaryResp.error) {
      return { _error: summaryResp.error.message, _code: summaryResp.error.code }
    }

    const s = summaryResp.data?.[0] || {}
    const purchases     = (s.actions      || []).find(a => a.action_type === 'purchase')?.value || 0
    const purchaseValue = (s.action_values || []).find(a => a.action_type === 'purchase')?.value || 0
    const spend         = parseFloat(s.spend || 0)
    const roas          = spend > 0 ? (parseFloat(purchaseValue) / spend).toFixed(2) : 0
    const cpa           = purchases > 0 ? (spend / parseInt(purchases)).toFixed(2) : 0

    return {
      summary: {
        spend:     spend.toFixed(2),
        roas,
        cpa,
        purchases,
        impressions: s.impressions,
        ctr:         s.ctr,
        frequency:   s.frequency,
      }
    }
  } catch (err) {
    console.error('[meta-direct] fetch error:', err.message)
    return null
  }
}

async function fetchKlaviyoDirect(apiKey) {
  const headers = {
    'Authorization': `Klaviyo-API-Key ${apiKey}`,
    'revision': '2024-02-15',
    'Content-Type': 'application/json',
  }

  try {
    // Fetch sent email campaigns sorted by most recent
    const campaignsResp = await fetch(
      `https://a.klaviyo.com/api/campaigns/?filter=equals(messages.channel,'email')&sort=-scheduled_at`,
      { headers }
    ).then(r => r.json())

    if (campaignsResp.errors) return { unavailable: true, reason: campaignsResp.errors[0]?.detail }

    const allCampaigns = campaignsResp.data || []
    const sentCampaigns = allCampaigns.filter(c => c.attributes?.status?.toLowerCase() === 'sent').slice(0, 8)

    if (!sentCampaigns.length) return { emailCampaigns: [], emailStats: [] }

    // One request for aggregate email stats across all campaigns in timeframe
    const statsResp = await fetch('https://a.klaviyo.com/api/campaign-values-reports/', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        data: {
          type: 'campaign-values-report',
          attributes: {
            timeframe: { key: 'last_30_days' },
            conversion_metric_id: 'QNJkRq', // Placed Order (Shopify)
            statistics: ['opens', 'open_rate', 'clicks', 'click_rate', 'delivered', 'recipients', 'unsubscribes', 'unsubscribe_rate'],
          },
        },
      }),
    }).then(r => r.json())

    const results = statsResp.data?.attributes?.results || []
    const emailStats = results
      .filter(r => r.groupings?.send_channel === 'email')
      .map(r => ({
        campaignId: r.groupings?.campaign_id,
        ...r.statistics,
      }))

    return {
      emailCampaigns: sentCampaigns.map(c => ({
        id: c.id,
        name: c.attributes?.name,
        status: c.attributes?.status,
        scheduledAt: c.attributes?.scheduled_at,
      })),
      emailStats,
    }
  } catch (err) {
    console.error('[klaviyo-direct]', err.message)
    return null
  }
}

async function fetchGoogleDirect() {
  const developerToken  = process.env.GOOGLE_ADS_DEVELOPER_TOKEN
  const clientId        = process.env.GOOGLE_ADS_CLIENT_ID
  const clientSecret    = process.env.GOOGLE_ADS_CLIENT_SECRET
  const refreshToken    = process.env.GOOGLE_ADS_REFRESH_TOKEN
  const customerId      = process.env.GOOGLE_ADS_CUSTOMER_ID
  const loginCustomerId = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID

  if (!developerToken || !clientId || !clientSecret || !refreshToken || !customerId)
    return { unavailable: true, reason: 'Google Ads env vars not configured in Command' }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' })
    })
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) return { unavailable: true, reason: 'OAuth token exchange failed' }

    const cid = customerId.replace(/-/g, '')
    const cleanLoginId = loginCustomerId ? loginCustomerId.replace(/-/g, '') : null
    const headers = {
      'Authorization': `Bearer ${tokenData.access_token}`,
      'developer-token': developerToken,
      'Content-Type': 'application/json',
      ...(cleanLoginId && cleanLoginId !== cid ? { 'login-customer-id': cleanLoginId } : {})
    }

    const gaqlBase = `https://googleads.googleapis.com/v20/customers/${cid}/googleAds:searchStream`
    async function query(gaql) {
      const r = await fetch(gaqlBase, { method: 'POST', headers, body: JSON.stringify({ query: gaql }) })
      const text = await r.text()
      let d
      try { d = JSON.parse(text) } catch { throw new Error(`Google Ads API returned non-JSON: ${text.slice(0, 200)}`) }
      if (!Array.isArray(d)) {
        const err = d.error || d[0]?.error
        if (err) throw new Error(JSON.stringify(err))
        return d[0]?.results || []
      }
      return d.flatMap(chunk => chunk.results || [])
    }

    const now = new Date()
    const until = now.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
    const since = new Date(now - 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

    const summaryResults = await query(`
      SELECT metrics.cost_micros, metrics.conversions, metrics.conversions_value, metrics.clicks, metrics.impressions, metrics.ctr
      FROM campaign WHERE segments.date BETWEEN '${since}' AND '${until}'
    `)

    const spend = summaryResults.reduce((sum, r) => sum + parseInt(r.metrics?.costMicros || 0), 0) / 1e6
    const convValue = summaryResults.reduce((sum, r) => sum + parseFloat(r.metrics?.conversionsValue || 0), 0)
    const conversions = summaryResults.reduce((sum, r) => sum + parseFloat(r.metrics?.conversions || 0), 0)
    const roas = spend > 0 ? (convValue / spend).toFixed(2) : 0
    const cpa  = conversions > 0 ? (spend / conversions).toFixed(2) : 0

    return {
      summary: { spend: spend.toFixed(2), roas, cpa, conversions, conversionValue: convValue.toFixed(2) },
    }
  } catch (err) {
    console.error('[google-direct]', err.message)
    return { unavailable: true, reason: err.message }
  }
}

// ─── Repeat purchase rate via Shopify DTC ────────────────────────────────────

async function fetchRepeatRate() {
  const domain = process.env.SHOPIFY_DTC_DOMAIN
  const token  = process.env.SHOPIFY_DTC_TOKEN

  if (!domain || !token) return null

  const headers = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' }

  // Pull last 90 days of paid orders (up to 250 — enough for a rolling rate)
  const since = new Date(Date.now() - 90 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const url = `https://${domain}/admin/api/2024-01/orders.json?status=any&financial_status=paid&created_at_min=${since}T00:00:00-08:00&limit=250`

  try {
    const resp = await fetch(url, { headers })
    if (!resp.ok) return null
    const { orders = [] } = await resp.json()

    if (orders.length === 0) return null

    // Count orders per customer
    const customerOrderCounts = {}
    orders.forEach(order => {
      const cid = order.customer?.id
      if (!cid) return
      customerOrderCounts[cid] = (customerOrderCounts[cid] || 0) + 1
    })

    const totalCustomers   = Object.keys(customerOrderCounts).length
    const repeatCustomers  = Object.values(customerOrderCounts).filter(c => c >= 2).length

    return totalCustomers > 0 ? (repeatCustomers / totalCustomers) * 100 : null
  } catch (err) {
    console.warn('[growth-intelligence] repeat rate fetch failed:', err.message)
    return null
  }
}

export default async function handler(req, res) {
  try {
    const studioBase   = process.env.STUDIO_BASE_URL
    const klaviyoKey   = process.env.KLAVIYO_API_KEY
    const metaToken    = process.env.META_ACCESS_TOKEN
    const metaAccount  = process.env.META_AD_ACCOUNT_ID

    // Fetch all channels + retention in parallel
    const [klaviyo, meta, google, repeatRate] = await Promise.all([
      klaviyoKey ? fetchKlaviyoDirect(klaviyoKey) : null,
      fetchMetaDirect(metaToken, metaAccount),
      fetchGoogleDirect(),
      fetchRepeatRate(),
    ])

    const result = summarizeGrowth({ klaviyo, meta, google, repeatRate })
    res.status(200).json(result)
  } catch (err) {
    console.error('[growth-intelligence]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Map Studio response shapes → Command format ──────────────────────────────

function summarizeGrowth({ klaviyo, meta, google, repeatRate }) {

  // ── Email (Klaviyo) ────────────────────────────────────────────────────────
  let email = { openRate: null, clickRate: null, rpr: null, unsubRate: null }

  if (klaviyo && !klaviyo.unavailable && klaviyo.emailStats?.length) {
    const stats = klaviyo.emailStats
    const avg = (key) => {
      const vals = stats.map(s => parseFloat(s[key] || 0)).filter(v => !isNaN(v))
      return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : null
    }
    const avgOpenRate    = avg('open_rate')
    const avgClickRate   = avg('click_rate')
    // Klaviyo returns unsubscribe_rate directly — use it instead of computing from raw count
    const avgUnsubRate   = avg('unsubscribe_rate')

    // RPR = total revenue / total recipients
    // Klaviyo returns revenue as either 'revenue' or 'conversion_value' depending on account config
    const totalRevenue    = stats.reduce((s, c) => s + parseFloat(c.revenue ?? c.conversion_value ?? 0), 0)
    const totalRecipients = stats.reduce((s, c) => s + parseFloat(c.recipients || 0), 0)
    const hasRevenue      = stats.some(c => parseFloat(c.revenue ?? c.conversion_value ?? 0) > 0)
    const rpr = hasRevenue && totalRecipients > 0 ? (totalRevenue / totalRecipients) : null

    email = {
      openRate:  avgOpenRate  != null ? `${(avgOpenRate  * 100).toFixed(1)}%` : null,
      clickRate: avgClickRate != null ? `${(avgClickRate * 100).toFixed(1)}%` : null,
      rpr:       rpr != null ? `$${rpr.toFixed(2)}` : null,
      unsubRate: avgUnsubRate != null ? `${(avgUnsubRate * 100).toFixed(2)}%` : null,
    }
  }

  // ── Paid channels (Meta + Google) ─────────────────────────────────────────
  const channels = []
  let totalSpend = 0
  let weightedRoasNum = 0
  let weightedRoasDen = 0

  if (meta && !meta.unavailable && meta.summary) {
    const s = meta.summary
    const spend = parseFloat(s.spend || 0)
    const roas  = parseFloat(s.roas  || 0)
    totalSpend      += spend
    weightedRoasNum += spend * roas
    weightedRoasDen += spend

    channels.push({
      name:      'Meta Ads',
      spend:     `$${spend.toLocaleString()}`,
      roas:      roas.toFixed(2),
      cpa:       s.cpa ? `$${parseFloat(s.cpa).toFixed(2)}` : '—',
      purchases: s.purchases ?? '—',
      ctr:       s.ctr ? `${parseFloat(s.ctr).toFixed(2)}%` : '—',
      status:    roas >= 3.5 ? 'ok' : roas >= 2.5 ? 'warn' : 'alert',
    })
  }

  if (google && !google.unavailable && google.summary) {
    const s = google.summary
    const spend = parseFloat(s.spend || 0)
    const roas  = parseFloat(s.roas  || 0)
    totalSpend      += spend
    weightedRoasNum += spend * roas
    weightedRoasDen += spend

    channels.push({
      name:      'Google Ads',
      spend:     `$${spend.toLocaleString()}`,
      roas:      roas.toFixed(2),
      cpa:       s.cpa ? `$${parseFloat(s.cpa).toFixed(2)}` : '—',
      purchases: s.conversions ?? '—',
      ctr:       '—',
      status:    roas >= 3.5 ? 'ok' : roas >= 2.5 ? 'warn' : 'alert',
    })

  }

  const blendedRoas = weightedRoasDen > 0
    ? `${(weightedRoasNum / weightedRoasDen).toFixed(2)}x`
    : '—'

  const paid = {
    blendedRoas,
    totalSpend: totalSpend > 0 ? `$${totalSpend.toLocaleString()}` : '—',
    channels,
    semrushAlert: null,
  }

  // ── Retention ──────────────────────────────────────────────────────────────
  const retention = {
    repeatRate: repeatRate != null ? `${repeatRate.toFixed(1)}%` : null,
    gapRevenue: '$3.2M',
    aov:        null,
  }

  const alerts = buildGrowthAlerts({ email, paid, google })
  return { email, paid, retention, alerts }
}

// ─── Alert logic ─────────────────────────────────────────────────────────────

function buildGrowthAlerts({ email, paid, google }) {
  const alerts = []

  if (email.openRate) {
    const v = parseFloat(email.openRate)
    if (v < 55)      alerts.push({ priority: 'red',    title: 'Email open rate below floor',   detail: `${email.openRate} — floor is 55%.` })
    else if (v < 65) alerts.push({ priority: 'yellow', title: 'Email open rate below target',  detail: `${email.openRate} — target is 65%+.` })
  }

  if (email.unsubRate) {
    const v = parseFloat(email.unsubRate)
    if (v > 0.3) alerts.push({ priority: 'red', title: 'Unsubscribe rate too high', detail: `${email.unsubRate} — max is 0.3%.` })
  }

  paid.channels?.forEach(ch => {
    const roas = parseFloat(ch.roas)
    if (!isNaN(roas) && roas < 3.5)
      alerts.push({ priority: roas < 2.5 ? 'red' : 'yellow', title: `${ch.name} ROAS below floor`, detail: `${ch.roas}x — floor is 3.5x.` })

    const cpa = parseFloat(ch.cpa?.replace('$', ''))
    if (!isNaN(cpa) && cpa > 50)
      alerts.push({ priority: 'yellow', title: `${ch.name} CPA above target`, detail: `${ch.cpa} — target is $50 max.` })
  })


  return alerts
}

function buildStubResponse() {
  return {
    email:     { openRate: null, clickRate: null, rpr: null, unsubRate: null },
    paid:      { blendedRoas: '—', totalSpend: '—', channels: [] },
    retention: { repeatRate: null, gapRevenue: '$3.2M', aov: null },
    alerts:    [],
  }
}
