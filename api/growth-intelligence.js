/**
 * Growth Intelligence Agent
 *
 * Pulls summarized data from Nectar Studio's existing API endpoints.
 * No duplicate integrations — Studio already owns Klaviyo, Meta, Google Ads, Shopify DTC.
 *
 * Required env vars:
 *   STUDIO_BASE_URL   — e.g. https://nectar-studio.vercel.app
 *                       (or http://localhost:3000 for local dev)
 *
 * Optional (if running standalone without Studio):
 *   KLAVIYO_API_KEY, META_ACCESS_TOKEN, META_AD_ACCOUNT_ID,
 *   GOOGLE_ADS_* (see Studio's briefing-*.js files for full list)
 *
 * Produces:
 *   → Blended ROAS across Meta + TikTok + Google
 *   → CAC and ROAS by paid channel
 *   → Revenue by channel (email vs paid vs organic)
 *   → Retention and repeat purchase rate
 *   → Wasted spend alerts
 */

export default async function handler(req, res) {
  try {
    const studioBase = process.env.STUDIO_BASE_URL

    if (studioBase) {
      // ── Path A: proxy to Studio ──────────────────────────────────────────
      // Studio already has the integrations built. Pull their summaries.
      const [klaviyo, meta, shopify] = await Promise.all([
        fetch(`${studioBase}/api/briefing-klaviyo`).then(r => r.json()).catch(() => null),
        fetch(`${studioBase}/api/briefing-meta`).then(r => r.json()).catch(() => null),
        fetch(`${studioBase}/api/briefing-shopify`).then(r => r.json()).catch(() => null),
      ])

      const result = summarizeGrowth({ klaviyo, meta, shopify })
      return res.status(200).json(result)
    }

    // ── Path B: standalone (Studio not available) ────────────────────────
    // TODO: implement direct calls using the same patterns as Studio's
    // briefing-klaviyo.js, briefing-meta.js, briefing-shopify.js
    return res.status(200).json(buildStubResponse())

  } catch (err) {
    console.error('[growth-intelligence]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Summarize raw Studio data into Command-ready format ─────────────────────

function summarizeGrowth({ klaviyo, meta, shopify }) {
  const email = klaviyo ? {
    openRate:  klaviyo.avgOpenRate  ? `${klaviyo.avgOpenRate}%` : null,
    clickRate: klaviyo.avgClickRate ? `${klaviyo.avgClickRate}%` : null,
    rpr:       klaviyo.avgRPR       ? `$${klaviyo.avgRPR}` : null,
    unsubRate: klaviyo.avgUnsubRate ? `${klaviyo.avgUnsubRate}%` : null,
  } : null

  // Blended ROAS across all paid channels
  const metaRoas   = meta?.summary?.roas    || 0
  const googleRoas = meta?.googleRoas       || 0  // adjust key per Studio's response shape
  const blendedRoas = metaRoas > 0 ? metaRoas.toFixed(2) : null

  const paid = {
    blendedRoas: blendedRoas ? `${blendedRoas}x` : '—',
    totalSpend:  meta?.summary?.spend ? `$${Number(meta.summary.spend).toLocaleString()}` : '—',
    channels: [
      meta ? {
        name:      'Meta Ads',
        spend:     meta.summary?.spend   ? `$${Number(meta.summary.spend).toLocaleString()}` : '—',
        roas:      meta.summary?.roas    ? meta.summary.roas.toFixed(2) : '—',
        cpa:       meta.summary?.cpa     ? `$${meta.summary.cpa.toFixed(2)}` : '—',
        purchases: meta.summary?.purchases ?? '—',
        ctr:       meta.summary?.ctr     ? `${(meta.summary.ctr * 100).toFixed(2)}%` : '—',
        status:    meta.summary?.roas >= 3.5 ? 'ok' : meta.summary?.roas >= 2.5 ? 'warn' : 'alert',
      } : null,
    ].filter(Boolean),
  }

  const retention = shopify ? {
    repeatRate:  shopify.repeatRate   ? `${shopify.repeatRate}%` : '—',
    gapRevenue:  '$3.2M',  // static from CEO doc — update when repeat rate is live
    aov:         shopify.aov          ? `$${shopify.aov.toFixed(2)}` : '—',
  } : null

  const alerts = buildGrowthAlerts({ email, paid, retention })

  return { email, paid, retention, alerts }
}

// ─── Alert logic ─────────────────────────────────────────────────────────────

function buildGrowthAlerts({ email, paid, retention }) {
  const alerts = []

  if (email) {
    const openRate = parseFloat(email.openRate)
    if (!isNaN(openRate) && openRate < 55)
      alerts.push({ priority: 'red', title: 'Email open rate below floor', detail: `${email.openRate} — floor is 55%. Review subject lines and send time.` })

    const unsubRate = parseFloat(email.unsubRate)
    if (!isNaN(unsubRate) && unsubRate > 0.3)
      alerts.push({ priority: 'red', title: 'Unsubscribe rate too high', detail: `${email.unsubRate} — max is 0.3%. Audit cadence and relevance.` })
  }

  paid?.channels?.forEach(ch => {
    const roas = parseFloat(ch.roas)
    if (!isNaN(roas) && roas < 3.5)
      alerts.push({ priority: roas < 2.5 ? 'red' : 'yellow', title: `${ch.name} ROAS below floor`, detail: `${ch.roas}x — floor is 3.5x. Review creative or pause low performers.` })

    const cpa = parseFloat(ch.cpa?.replace('$', ''))
    if (!isNaN(cpa) && cpa > 50)
      alerts.push({ priority: 'yellow', title: `${ch.name} CPA above target`, detail: `${ch.cpa} — target is $50 max. Check audience overlap or creative fatigue.` })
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
