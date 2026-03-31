/**
 * Decision Briefer Agent
 *
 * Synthesizes outputs from all 4 agents into a single CEO brief.
 * Designed to be read in 60 seconds.
 *
 * Called via POST with body: { profit, stores, growth, compliance }
 * (these are the JSON responses from the 4 other agents)
 *
 * Uses Claude to generate:
 *   → One-sentence business headline
 *   → 4 key metrics (revenue %, blended ROAS, email RPR, cash position)
 *   → Top 3 prioritized actions (red > yellow > green)
 *   → Decisions that require the CEO — only what cannot be delegated
 *   → Agent summaries (collapsible detail per agent)
 *
 * Required env vars:
 *   ANTHROPIC_API_KEY
 */

const ANTHROPIC_VERSION = '2023-06-01'
const MODEL             = 'claude-haiku-4-5-20251001'  // fast + cheap for synthesis

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST only' })
  }

  const { profit, stores, growth, compliance } = req.body || {}

  try {
    const brief = await generateBrief({ profit, stores, growth, compliance })
    res.status(200).json(brief)
  } catch (err) {
    console.error('[decision-briefer]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Claude synthesis ─────────────────────────────────────────────────────────

async function generateBrief({ profit, stores, growth, compliance }) {
  const agentData = buildAgentSummaryText({ profit, stores, growth, compliance })

  const systemPrompt = `You are the Decision Briefer for Nectar Life, a handcrafted plant-based bath and body brand.

Your job: synthesize intelligence from 4 agents into a CEO brief that can be read in 60 seconds.

Nectar Life context:
- CEO: Tom — direct, data-driven, lean operator
- 5 revenue channels: Corporate Retail (6 Las Vegas stores), Online DTC, Amazon, Wholesale/B2B, Sublease income
- Non-negotiable guardrails: 70% gross margin floor, ROAS floor 3.5x, large pet soaps never on sale, gift sets at full price
- Key targets: repeat purchase rate 25% (currently 18.1%), AOV $75+ (currently trending down), email open rate 65%+
- Current context: FY2025 net sales down 24% YoY — recovery is the priority

Your output must be valid JSON with this exact shape:
{
  "headline": "One sentence — the single most important thing about the business this week",
  "keyMetrics": [
    { "label": "string", "value": "string", "context": "string", "status": "red|yellow|green" }
  ],
  "topActions": [
    { "priority": "red|yellow|green", "title": "string", "detail": "string", "metric": "string or null" }
  ],
  "decisionsNeeded": [
    { "title": "string", "detail": "string" }
  ],
  "agentSummaries": [
    { "agent": "string", "priority": "red|yellow|green", "summary": "string", "details": ["string"] }
  ]
}

Rules:
- keyMetrics: exactly 4 items — cash position, total revenue vs last week, blended ROAS, email RPR
- topActions: exactly 3 items, ordered by priority (red first)
- decisionsNeeded: only include items that CANNOT be delegated to Kelsey or finance — truly require CEO
- If data is unavailable, say so honestly in the value field
- Be direct. No fluff. Tom is the audience.`

  const userPrompt = `Here is the data from all 4 agents today:\n\n${agentData}\n\nGenerate the CEO brief.`

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key':         process.env.ANTHROPIC_API_KEY,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type':      'application/json',
    },
    body: JSON.stringify({
      model:      MODEL,
      max_tokens: 2000,
      system:     systemPrompt,
      messages:   [{ role: 'user', content: userPrompt }],
    }),
  })

  if (!response.ok) {
    throw new Error(`Anthropic API error: ${response.status}`)
  }

  const json = await response.json()
  const text = json.content?.[0]?.text || '{}'

  // Strip any markdown fences and extract the first valid JSON object
  const stripped = text.replace(/```(?:json)?\n?/g, '').replace(/```/g, '').trim()
  const match = stripped.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('No JSON object found in Claude response')
  const parsed = JSON.parse(match[0])

  return parsed
}

// ─── Format agent data as text for Claude prompt ──────────────────────────────

function buildAgentSummaryText({ profit, stores, growth, compliance }) {
  const lines = []

  lines.push('=== PROFIT PULSE ===')
  if (profit) {
    lines.push(`Cash (bank + Amex): ${profit.cash?.total || 'unknown'}`)
    lines.push(`Receivables outstanding: ${profit.cash?.receivables || 'unknown'}`)
    if (profit.channels?.length) {
      lines.push('P&L by channel:')
      profit.channels.forEach(ch => {
        lines.push(`  ${ch.name}: revenue ${ch.revenue}, margin ${ch.margin}, net ${ch.net}, status ${ch.status}`)
      })
    }
    if (profit.alerts?.length) {
      lines.push('Profit alerts:')
      profit.alerts.forEach(a => lines.push(`  [${a.priority}] ${a.title}: ${a.detail}`))
    }
  } else {
    lines.push('No data available.')
  }

  lines.push('\n=== STORE PERFORMANCE ===')
  if (stores) {
    lines.push(`Total traffic today: ${stores.totalTraffic}`)
    lines.push(`Total transactions: ${stores.totalTransactions}`)
    lines.push(`Best conversion: ${stores.topStore?.name} at ${stores.topStore?.conversion}`)
    lines.push(`Lowest conversion: ${stores.bottomStore?.name} at ${stores.bottomStore?.conversion}`)
    if (stores.alerts?.length) {
      lines.push('Store alerts:')
      stores.alerts.forEach(a => lines.push(`  ${a.store}: ${a.message}`))
    }
  } else {
    lines.push('No data available.')
  }

  lines.push('\n=== GROWTH INTELLIGENCE ===')
  if (growth) {
    lines.push(`Blended ROAS: ${growth.paid?.blendedRoas}`)
    lines.push(`Total ad spend (7d): ${growth.paid?.totalSpend}`)
    lines.push(`Email open rate: ${growth.email?.openRate}, click rate: ${growth.email?.clickRate}, RPR: ${growth.email?.rpr}`)
    lines.push(`Repeat purchase rate: ${growth.retention?.repeatRate} (target: 25%, gap: ${growth.retention?.gapRevenue})`)
    if (growth.alerts?.length) {
      lines.push('Growth alerts:')
      growth.alerts.forEach(a => lines.push(`  [${a.priority}] ${a.title}: ${a.detail}`))
    }
  } else {
    lines.push('No data available.')
  }

  lines.push('\n=== COMPLIANCE + ADMIN ===')
  if (compliance) {
    if (compliance.leases?.length) {
      lines.push('Sublease status:')
      compliance.leases.forEach(l => lines.push(`  ${l.location}: expected ${l.rentExpected}, collected ${l.rentCollected}, status ${l.status}`))
    }
    if (compliance.partnerActions?.length) {
      lines.push('Partner actions:')
      compliance.partnerActions.forEach(p => lines.push(`  [${p.priority}] ${p.partner}: ${p.action}`))
    }
    if (compliance.alerts?.length) {
      lines.push('Compliance alerts:')
      compliance.alerts.forEach(a => lines.push(`  [${a.priority}] ${a.title}: ${a.detail}`))
    }
  } else {
    lines.push('No data available.')
  }

  return lines.join('\n')
}
