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

async function getLongLivedToken(shortToken) {
  const appId     = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  if (!appId || !appSecret) return shortToken
  try {
    const resp = await fetch(
      `https://graph.facebook.com/v19.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${shortToken}`
    ).then(r => r.json())
    return resp.access_token || shortToken
  } catch {
    return shortToken
  }
}

export default async function handler(req, res) {
  try {
    const studioBase = process.env.STUDIO_BASE_URL
    if (!studioBase) return res.status(200).json(buildStubResponse())

    const klaviyoKey  = process.env.KLAVIYO_API_KEY
    const shortToken  = process.env.META_ACCESS_TOKEN
    const metaAccount = process.env.META_AD_ACCOUNT_ID
    // Use token directly — long-lived exchange can interfere with ad account access
    const metaToken = shortToken

    // Fetch all three channels in parallel
    const [klaviyo, meta, google] = await Promise.all([
      klaviyoKey
        ? fetch(`${studioBase}/api/briefing-klaviyo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ klaviyoKey }),
          }).then(r => r.json()).catch(() => null)
        : null,

      metaToken && metaAccount
        ? fetch(`${studioBase}/api/briefing-meta`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ metaToken, metaAccountId: metaAccount }),
          }).then(r => r.json()).catch(() => null)
        : null,

      // Google Ads uses server-side env vars — just POST with empty body
      fetch(`${studioBase}/api/briefing-google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }).then(r => r.json()).catch(() => null),
    ])

    const result = summarizeGrowth({ klaviyo, meta, google })
    res.status(200).json(result)
  } catch (err) {
    console.error('[growth-intelligence]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Map Studio response shapes → Command format ──────────────────────────────

function summarizeGrowth({ klaviyo, meta, google }) {

  // ── Email (Klaviyo) ────────────────────────────────────────────────────────
  let email = { openRate: null, clickRate: null, rpr: null, unsubRate: null }

  if (klaviyo && !klaviyo.unavailable && klaviyo.emailStats?.length) {
    const stats = klaviyo.emailStats
    const avg = (key) => {
      const vals = stats.map(s => parseFloat(s[key] || 0)).filter(v => !isNaN(v))
      return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : null
    }
    const avgOpenRate  = avg('open_rate')
    const avgClickRate = avg('click_rate')
    const avgUnsub     = avg('unsubscribes')
    const avgDelivered = avg('delivered')

    email = {
      openRate:  avgOpenRate  != null ? `${(avgOpenRate  * 100).toFixed(1)}%` : null,
      clickRate: avgClickRate != null ? `${(avgClickRate * 100).toFixed(1)}%` : null,
      rpr:       null,
      unsubRate: avgDelivered > 0 && avgUnsub != null
        ? `${((avgUnsub / avgDelivered) * 100).toFixed(2)}%`
        : null,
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

    // Surface the semrush negative keyword alert if present
    if (google.negativeKeywordAlert) {
      channels._semrushAlert = google.negativeKeywordAlert
    }
  }

  const blendedRoas = weightedRoasDen > 0
    ? `${(weightedRoasNum / weightedRoasDen).toFixed(2)}x`
    : '—'

  const paid = {
    blendedRoas,
    totalSpend: totalSpend > 0 ? `$${totalSpend.toLocaleString()}` : '—',
    channels,
    semrushAlert: google?.negativeKeywordAlert || null,
  }

  // ── Retention ──────────────────────────────────────────────────────────────
  const retention = {
    repeatRate: null,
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

  // Semrush negative keyword alert — always flag until confirmed resolved
  if (google && !google.unavailable) {
    alerts.push({ priority: 'yellow', title: 'Google Ads: semrush negative keyword missing', detail: '"semrush" has not been confirmed as a negative keyword — verify in Google Ads.' })
  }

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
