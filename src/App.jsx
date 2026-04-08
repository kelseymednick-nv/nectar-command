import { useState } from 'react'

// ─── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg:       '#0F1117',
  surface:  '#181C26',
  border:   '#252A38',
  muted:    '#3A4055',
  text:     '#F0F2F7',
  sub:      '#8B92A8',
  pink:     '#F05380',
  blush:    '#FCAFC0',
  green:    '#34D399',
  yellow:   '#FBBF24',
  red:      '#F87171',
  blue:     '#60A5FA',
}

const FONT = {
  serif: "'Gelica', 'Georgia', serif",
  sans:  "'MuseoSansRounded', 'Helvetica Neue', sans-serif",
}

const S = {
  app: {
    minHeight: '100vh',
    background: C.bg,
    fontFamily: FONT.sans,
    color: C.text,
  },
  header: {
    background: C.surface,
    borderBottom: `1px solid ${C.border}`,
    padding: '0 32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 64,
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  logoMark: {
    width: 30,
    height: 30,
    objectFit: 'contain',
  },
  logoText: {
    fontFamily: FONT.serif,
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: '0.02em',
    color: C.text,
  },
  logoSub: {
    fontFamily: FONT.sans,
    fontSize: 10,
    fontWeight: 300,
    color: C.sub,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
  },
  nav: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '0 32px',
    borderBottom: `1px solid ${C.border}`,
    background: C.surface,
  },
  tab: (active) => ({
    padding: '14px 18px',
    fontFamily: FONT.sans,
    fontSize: 12.5,
    fontWeight: active ? 700 : 400,
    color: active ? C.pink : C.sub,
    cursor: 'pointer',
    transition: 'color 0.15s',
    background: 'none',
    border: 'none',
    borderBottom: active ? `2px solid ${C.pink}` : '2px solid transparent',
    letterSpacing: '0.04em',
  }),
  body: {
    padding: '28px 32px',
    maxWidth: 1200,
    margin: '0 auto',
  },
  row: {
    display: 'flex',
    gap: 16,
    marginBottom: 16,
  },
  card: {
    background: C.surface,
    border: `1px solid ${C.border}`,
    borderRadius: 12,
    padding: '20px 24px',
    flex: 1,
  },
  cardLabel: {
    fontFamily: FONT.sans,
    fontSize: 10.5,
    fontWeight: 700,
    color: C.sub,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  cardValue: {
    fontFamily: FONT.serif,
    fontSize: 28,
    fontWeight: 600,
    color: C.text,
    letterSpacing: '-0.01em',
  },
  cardSub: {
    fontFamily: FONT.sans,
    fontSize: 12,
    fontWeight: 300,
    color: C.sub,
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FONT.sans,
    fontSize: 11,
    fontWeight: 700,
    color: C.sub,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    marginBottom: 14,
    marginTop: 4,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  th: {
    fontSize: 11,
    fontWeight: 600,
    color: C.sub,
    textAlign: 'left',
    padding: '8px 12px',
    borderBottom: `1px solid ${C.border}`,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
  },
  td: {
    fontSize: 13,
    color: C.text,
    padding: '11px 12px',
    borderBottom: `1px solid ${C.border}`,
  },
  badge: (color) => ({
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 600,
    background: color + '22',
    color: color,
    letterSpacing: '0.04em',
  }),
  btn: {
    fontFamily: FONT.sans,
    padding: '9px 22px',
    borderRadius: 30,
    fontSize: 12.5,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
    background: `linear-gradient(135deg, ${C.pink}, #EE817E)`,
    color: '#fff',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    boxShadow: `0 4px 14px ${C.pink}40`,
  },
  btnGhost: {
    fontFamily: FONT.sans,
    padding: '9px 22px',
    borderRadius: 30,
    fontSize: 12.5,
    fontWeight: 500,
    cursor: 'pointer',
    border: `1px solid ${C.border}`,
    background: 'transparent',
    color: C.sub,
    letterSpacing: '0.04em',
  },
  emptyState: {
    textAlign: 'center',
    padding: '48px 0',
    color: C.sub,
    fontSize: 13,
  },
  dot: (color) => ({
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: color,
    display: 'inline-block',
    marginRight: 6,
  }),
  alertBanner: (color) => ({
    background: color + '18',
    border: `1px solid ${color}44`,
    borderRadius: 8,
    padding: '12px 16px',
    fontSize: 13,
    color: C.text,
    marginBottom: 12,
    display: 'flex',
    alignItems: 'flex-start',
    gap: 10,
  }),
}

// ─── Shared components ────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }) {
  return (
    <div style={S.card}>
      <div style={S.cardLabel}>{label}</div>
      <div style={{ ...S.cardValue, color: color || C.text }}>{value || '—'}</div>
      {sub && <div style={S.cardSub}>{sub}</div>}
    </div>
  )
}

function SectionTitle({ children }) {
  return <div style={S.sectionTitle}>{children}</div>
}

function EmptyState({ loading, label }) {
  return (
    <div style={S.emptyState}>
      {loading ? 'Fetching data…' : label || 'No data yet — run briefing to populate.'}
    </div>
  )
}

function AlertBanner({ color, icon, children }) {
  return (
    <div style={S.alertBanner(color)}>
      <span>{icon}</span>
      <span>{children}</span>
    </div>
  )
}

function PriorityDot({ priority }) {
  const color = priority === 'red' ? C.red : priority === 'yellow' ? C.yellow : C.green
  return <span style={S.dot(color)} />
}

// ─── Tab: Profit Pulse ────────────────────────────────────────────────────────

function ProfitPulse({ data, loading }) {
  if (loading) return <EmptyState loading />
  if (!data) return (
    <EmptyState label="Run briefing to load cash position, P&L, and receivables." />
  )

  const { cash, channels, receivables, alerts } = data

  return (
    <div>
      {/* Cash position */}
      <SectionTitle>Cash Position</SectionTitle>
      <div style={S.row} className="ncmd-row">
        <StatCard label="Total Cash" value={cash?.total} sub="Bank + Amex combined" color={C.green} />
        <StatCard label="Operating Account" value={cash?.bank} sub="Primary checking" />
        <StatCard label="American Express" value={cash?.amex} sub="Business card balance" />
        <StatCard label="Receivables Outstanding" value={cash?.receivables} sub="Aged 30+ days" color={C.yellow} />
      </div>

      {/* P&L by channel */}
      <SectionTitle>Daily P&L by Channel</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Channel</th>
              <th style={S.th}>Revenue</th>
              <th style={S.th}>COGS</th>
              <th style={S.th}>Gross Margin</th>
              <th style={S.th}>Ad Spend</th>
              <th style={S.th}>Gross Profit</th>
              <th style={S.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {channels?.map((ch) => {
              const isOnline = ch.name === 'Online'
              const adSpendVal = parseFloat(ch.adSpend?.replace(/[$,]/g,'') || 0)
              const grossProfitVal = parseFloat(ch.net?.replace(/[$,]/g,'') || 0)
              const contribVal = grossProfitVal - adSpendVal
              const revenueVal = parseFloat(ch.revenue?.replace(/[$,]/g,'') || 0)
              const contribPct = revenueVal > 0 ? ((contribVal / revenueVal) * 100).toFixed(1) : null
              return (
                <>
                  <tr key={ch.name}>
                    <td style={S.td}><strong>{ch.name}</strong></td>
                    <td style={S.td}>{ch.revenue}</td>
                    <td style={S.td}>{ch.cogs}</td>
                    <td style={{ ...S.td, color: parseFloat(ch.margin) >= 70 ? C.green : ch.margin === '—' ? C.sub : C.red }}>
                      {ch.margin}
                    </td>
                    <td style={S.td}>{ch.adSpend || '—'}</td>
                    <td style={S.td}>{ch.net}</td>
                    <td style={S.td}>
                      <span style={S.badge(ch.status === 'ok' ? C.green : ch.status === 'warn' ? C.yellow : C.red)}>
                        {ch.status}
                      </span>
                    </td>
                  </tr>
                  {isOnline && adSpendVal > 0 && (
                    <tr key="contrib" style={{ background: C.bg }}>
                      <td style={{ ...S.td, paddingLeft: 28, fontSize: 11.5, color: C.sub, borderLeft: `2px solid ${C.pink}`, fontStyle: 'italic' }}>
                        ↳ After Ad Spend
                      </td>
                      <td style={{ ...S.td, fontSize: 11.5, color: C.sub }}>—</td>
                      <td style={{ ...S.td, fontSize: 11.5, color: C.sub }}>—</td>
                      <td style={{ ...S.td, fontSize: 11.5, color: contribPct >= 50 ? C.green : C.yellow }}>
                        {contribPct ? `${contribPct}%` : '—'}
                      </td>
                      <td style={{ ...S.td, fontSize: 11.5, color: C.sub }}>—</td>
                      <td style={{ ...S.td, fontSize: 11.5, fontWeight: 700, color: contribVal >= 0 ? C.green : C.red }}>
                        ${contribVal.toFixed(2)}
                      </td>
                      <td style={{ ...S.td, fontSize: 11.5, color: C.sub }}>—</td>
                    </tr>
                  )}
                </>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Blended Contribution Margin callout */}
      {channels && (() => {
        const totalRevenue = channels.reduce((s, ch) => s + parseFloat(ch.revenue?.replace(/[$,]/g,'') || 0), 0)
        const totalCogs    = channels.reduce((s, ch) => s + parseFloat(ch.cogs?.replace(/[$,]/g,'') || 0), 0)
        const totalAd      = channels.reduce((s, ch) => s + parseFloat(ch.adSpend?.replace(/[$,]/g,'') || 0), 0)
        const contrib      = totalRevenue - totalCogs - totalAd
        const contribPct   = totalRevenue > 0 ? ((contrib / totalRevenue) * 100).toFixed(1) : null
        if (!contribPct) return null
        return (
          <div className="ncmd-cm-callout" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: C.surface, border: `1px solid ${C.border}`, borderLeft: `3px solid ${C.pink}`, borderRadius: 10, padding: '12px 20px', marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.sub, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Blended Contribution Margin</div>
            <div className="ncmd-cm-right" style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
              <span style={{ fontSize: 12, color: C.sub }}>Ad Spend <strong style={{ color: C.text }}>${totalAd.toFixed(2)}</strong></span>
              <span style={{ fontSize: 12, color: C.sub }}>Margin <strong style={{ color: contribPct >= 50 ? C.green : C.yellow }}>{contribPct}%</strong></span>
              <span style={{ fontSize: 16, fontWeight: 700, color: contrib >= 0 ? C.green : C.red }}>${contrib.toFixed(2)}</span>
            </div>
          </div>
        )
      })()}

      {/* Receivables aging */}
      <SectionTitle>Receivables Aging</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Partner</th>
              <th style={S.th}>Amount Owed</th>
              <th style={S.th}>Invoice Date</th>
              <th style={S.th}>Days Overdue</th>
              <th style={S.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {receivables?.map((r) => (
              <tr key={r.partner}>
                <td style={S.td}>{r.partner}</td>
                <td style={S.td}>{r.amount}</td>
                <td style={S.td}>{r.invoiceDate}</td>
                <td style={{ ...S.td, color: r.daysOverdue > 30 ? C.red : r.daysOverdue > 14 ? C.yellow : C.text }}>
                  {r.daysOverdue}d
                </td>
                <td style={S.td}>
                  <span style={S.badge(r.daysOverdue > 30 ? C.red : r.daysOverdue > 14 ? C.yellow : C.green)}>
                    {r.daysOverdue > 30 ? 'overdue' : r.daysOverdue > 14 ? 'follow up' : 'current'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Alerts */}
      {alerts?.length > 0 && (
        <>
          <SectionTitle>Alerts</SectionTitle>
          {alerts.map((a, i) => (
            <AlertBanner key={i} color={a.priority === 'red' ? C.red : C.yellow} icon={a.priority === 'red' ? '🔴' : '🟡'}>
              <strong>{a.title}:</strong> {a.detail}
            </AlertBanner>
          ))}
        </>
      )}
    </div>
  )
}

// ─── Tab: Store Performance ────────────────────────────────────────────────────

const STORES = [
  { id: 'venetian',       name: 'Venetian' },
  { id: 'nyny',           name: 'New York New York' },
  { id: 'caesars',        name: 'Caesars' },
  { id: 'mgm',            name: 'MGM Grand' },
  { id: 'resorts_world',  name: 'Resorts World' },
  { id: 'downtown_disney',name: 'Downtown Disney' },
]

function StorePerformance({ data, loading }) {
  if (loading) return <EmptyState loading />
  if (!data) return <EmptyState label="Run briefing to load store traffic and conversion data." />

  const { stores, alerts, topStore, bottomStore } = data

  return (
    <div>
      <div style={S.row} className="ncmd-row">
        <StatCard label="Best Conversion" value={topStore?.name} sub={topStore?.conversion} color={C.green} />
        <StatCard label="Needs Attention" value={bottomStore?.name} sub={bottomStore?.conversion} color={C.red} />
        <StatCard label="Total Foot Traffic Today" value={data.totalTraffic} sub="All 6 locations combined" />
        <StatCard label="Total Transactions Today" value={data.totalTransactions} sub="All 6 locations combined" />
      </div>

      <SectionTitle>Location Breakdown</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Location</th>
              <th style={S.th}>Traffic</th>
              <th style={S.th}>Transactions</th>
              <th style={S.th}>Conversion</th>
              <th style={S.th}>Revenue</th>
              <th style={S.th}>ATV</th>
              <th style={S.th}>vs Yesterday</th>
            </tr>
          </thead>
          <tbody>
            {(stores || STORES.map(s => ({ ...s, traffic: null }))).map((store) => (
              <tr key={store.id || store.name}>
                <td style={S.td}><strong>{store.name}</strong></td>
                <td style={S.td}>{store.traffic ?? '—'}</td>
                <td style={S.td}>{store.transactions ?? '—'}</td>
                <td style={{
                  ...S.td,
                  color: store.conversion
                    ? parseFloat(store.conversion) >= 20 ? C.green
                    : parseFloat(store.conversion) >= 12 ? C.yellow : C.red
                    : C.sub
                }}>
                  {store.conversion ?? '—'}
                </td>
                <td style={S.td}>{store.revenue ?? '—'}</td>
                <td style={S.td}>{store.atv ?? '—'}</td>
                <td style={{ ...S.td, color: store.vsYesterday?.startsWith('-') ? C.red : store.vsYesterday ? C.green : C.sub }}>
                  {store.vsYesterday ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {alerts?.length > 0 && (
        <>
          <SectionTitle>Location Alerts</SectionTitle>
          {alerts.map((a, i) => (
            <AlertBanner key={i} color={C.yellow} icon="⚠️">
              <strong>{a.store}:</strong> {a.message}
            </AlertBanner>
          ))}
        </>
      )}
    </div>
  )
}

// ─── Tab: Growth Intelligence ─────────────────────────────────────────────────

function GrowthIntelligence({ data, loading }) {
  if (loading) return <EmptyState loading />
  if (!data) return <EmptyState label="Run briefing to load paid media and email performance." />

  const { paid, email, retention, alerts } = data

  return (
    <div>
      <div style={S.row} className="ncmd-row">
        <StatCard label="Blended ROAS" value={paid?.blendedRoas} sub="Meta + TikTok + Google combined" color={parseFloat(paid?.blendedRoas) >= 3.5 ? C.green : C.red} />
        <StatCard label="Total Ad Spend" value={paid?.totalSpend} sub="Last 7 days" />
        <StatCard label="Email Revenue Per Recipient" value={email?.rpr} sub="Revenue per recipient" color={parseFloat(email?.rpr?.replace('$','')) >= 0.20 ? C.green : C.yellow} />
        <StatCard label="Repeat Purchase Rate" value={retention?.repeatRate} sub={`Target: 25% · Gap: ${retention?.gapRevenue}`} color={parseFloat(retention?.repeatRate) >= 25 ? C.green : C.yellow} />
      </div>

      <SectionTitle>Paid Channels</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Channel</th>
              <th style={S.th}>Spend</th>
              <th style={S.th}>ROAS</th>
              <th style={S.th}>CPA</th>
              <th style={S.th}>Purchases</th>
              <th style={S.th}>CTR</th>
              <th style={S.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {paid?.channels?.map((ch) => (
              <tr key={ch.name}>
                <td style={S.td}><strong>{ch.name}</strong></td>
                <td style={S.td}>{ch.spend}</td>
                <td style={{ ...S.td, color: parseFloat(ch.roas) >= 3.5 ? C.green : C.red }}>{ch.roas}x</td>
                <td style={{ ...S.td, color: parseFloat(ch.cpa?.replace('$','')) <= 50 ? C.green : C.red }}>{ch.cpa}</td>
                <td style={S.td}>{ch.purchases}</td>
                <td style={S.td}>{ch.ctr}</td>
                <td style={S.td}>
                  <span style={S.badge(ch.status === 'ok' ? C.green : ch.status === 'warn' ? C.yellow : C.red)}>
                    {ch.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>Email & SMS Performance</SectionTitle>
      <div style={S.row} className="ncmd-row">
        <StatCard label="Open Rate" value={email?.openRate} sub="Floor: 55% · Target: 65%+" color={parseFloat(email?.openRate) >= 65 ? C.green : parseFloat(email?.openRate) >= 55 ? C.yellow : C.red} />
        <StatCard label="Click Rate" value={email?.clickRate} sub="Floor: 1.5% · Target: 3%+" color={parseFloat(email?.clickRate) >= 3 ? C.green : parseFloat(email?.clickRate) >= 1.5 ? C.yellow : C.red} />
        <StatCard label="Revenue Per Recipient" value={email?.rpr} sub="Floor: $0.08 · Target: $0.20+" />
        <StatCard label="Unsubscribe Rate" value={email?.unsubRate} sub="Max: 0.3%" color={parseFloat(email?.unsubRate) > 0.3 ? C.red : C.green} />
      </div>

      {alerts?.length > 0 && (
        <>
          <SectionTitle>Growth Alerts</SectionTitle>
          {alerts.map((a, i) => (
            <AlertBanner key={i} color={a.priority === 'red' ? C.red : C.yellow} icon={a.priority === 'red' ? '🔴' : '🟡'}>
              <strong>{a.title}:</strong> {a.detail}
            </AlertBanner>
          ))}
        </>
      )}
    </div>
  )
}

// ─── Tab: Compliance + Admin ──────────────────────────────────────────────────

function ComplianceAdmin({ data, loading }) {
  if (loading) return <EmptyState loading />
  if (!data) return <EmptyState label="Run briefing to load lease calendar, partner obligations, and admin alerts." />

  const { leases, partnerActions, auditObligations, alerts } = data

  return (
    <div>
      {alerts?.filter(a => a.priority === 'red').length > 0 && (
        <>
          <SectionTitle>Urgent</SectionTitle>
          {alerts.filter(a => a.priority === 'red').map((a, i) => (
            <AlertBanner key={i} color={C.red} icon="🔴">
              <strong>{a.title}:</strong> {a.detail}
            </AlertBanner>
          ))}
        </>
      )}

      <SectionTitle>Sublease Calendar</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Location</th>
              <th style={S.th}>Rent Expected</th>
              <th style={S.th}>Rent Collected</th>
              <th style={S.th}>Next Due</th>
              <th style={S.th}>Lease Expiry</th>
              <th style={S.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {leases?.map((l) => (
              <tr key={l.location}>
                <td style={S.td}><strong>{l.location}</strong></td>
                <td style={S.td}>{l.rentExpected}</td>
                <td style={{ ...S.td, color: l.rentCollected === l.rentExpected ? C.green : C.red }}>{l.rentCollected}</td>
                <td style={S.td}>{l.nextDue}</td>
                <td style={S.td}>{l.leaseExpiry}</td>
                <td style={S.td}>
                  <span style={S.badge(l.status === 'current' ? C.green : l.status === 'due-soon' ? C.yellow : C.red)}>
                    {l.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>Partner Actions Required</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Partner</th>
              <th style={S.th}>Action</th>
              <th style={S.th}>Due Date</th>
              <th style={S.th}>Priority</th>
            </tr>
          </thead>
          <tbody>
            {partnerActions?.map((p, i) => (
              <tr key={i}>
                <td style={S.td}><strong>{p.partner}</strong></td>
                <td style={S.td}>{p.action}</td>
                <td style={S.td}>{p.dueDate}</td>
                <td style={S.td}>
                  <PriorityDot priority={p.priority} />
                  {p.priority}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>Audit Obligations</SectionTitle>
      <div style={S.card} className="ncmd-table-wrap">
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Obligation</th>
              <th style={S.th}>Frequency</th>
              <th style={S.th}>Next Due</th>
              <th style={S.th}>Owner</th>
              <th style={S.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {auditObligations?.map((a, i) => (
              <tr key={i}>
                <td style={S.td}>{a.obligation}</td>
                <td style={S.td}>{a.frequency}</td>
                <td style={S.td}>{a.nextDue}</td>
                <td style={S.td}>{a.owner}</td>
                <td style={S.td}>
                  <span style={S.badge(a.status === 'complete' ? C.green : a.status === 'upcoming' ? C.yellow : C.red)}>
                    {a.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Tab: Decision Briefer ─────────────────────────────────────────────────────

function DecisionBriefer({ data, loading, lastRun }) {
  if (loading) return <EmptyState loading />
  if (!data) return (
    <div style={S.emptyState}>
      No brief generated yet. Hit <strong>Run Briefing</strong> to generate the Sunday CEO brief.
    </div>
  )

  const { headline, keyMetrics, topActions, decisionsNeeded, agentSummaries } = data

  return (
    <div>
      {/* Headline */}
      <div style={{ ...S.card, marginBottom: 16, borderLeft: `3px solid ${C.pink}` }}>
        <div style={S.cardLabel}>Weekly Headline</div>
        <div style={{ fontSize: 18, fontWeight: 600, color: C.text, lineHeight: 1.5, marginTop: 6 }}>
          {headline}
        </div>
        {lastRun && (
          <div style={{ ...S.cardSub, marginTop: 8 }}>Generated {lastRun}</div>
        )}
      </div>

      {/* Key metrics */}
      <SectionTitle>Key Metrics</SectionTitle>
      <div style={S.row} className="ncmd-row">
        {keyMetrics?.map((m) => (
          <StatCard
            key={m.label}
            label={m.label}
            value={m.value}
            sub={m.context}
            color={m.status === 'red' ? C.red : m.status === 'yellow' ? C.yellow : m.status === 'green' ? C.green : undefined}
          />
        ))}
      </div>

      {/* Decisions needed — most prominent */}
      {decisionsNeeded?.length > 0 && (
        <>
          <SectionTitle>Decisions That Need You</SectionTitle>
          {decisionsNeeded.map((d, i) => (
            <div key={i} style={{ ...S.card, marginBottom: 12, borderLeft: `3px solid ${C.red}` }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{d.title}</div>
              <div style={{ fontSize: 13, color: C.sub, lineHeight: 1.6 }}>{d.detail}</div>
            </div>
          ))}
        </>
      )}

      {/* Top 3 actions */}
      <SectionTitle>Top Actions This Week</SectionTitle>
      {topActions?.map((a, i) => (
        <div key={i} style={{ ...S.card, marginBottom: 10, display: 'flex', gap: 16, alignItems: 'flex-start' }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
            background: a.priority === 'red' ? C.red + '22' : a.priority === 'yellow' ? C.yellow + '22' : C.green + '22',
            color: a.priority === 'red' ? C.red : a.priority === 'yellow' ? C.yellow : C.green,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 700,
          }}>
            {i + 1}
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 3 }}>
              <PriorityDot priority={a.priority} />{a.title}
            </div>
            <div style={{ fontSize: 13, color: C.sub, lineHeight: 1.6 }}>{a.detail}</div>
            {a.metric && (
              <div style={{ fontSize: 12, color: C.pink, marginTop: 4, fontWeight: 500 }}>{a.metric}</div>
            )}
          </div>
        </div>
      ))}

      {/* Agent summaries (collapsible) */}
      <SectionTitle>Agent Summaries</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {agentSummaries?.map((ag) => (
          <AgentSummaryRow key={ag.agent} summary={ag} />
        ))}
      </div>
    </div>
  )
}

function AgentSummaryRow({ summary }) {
  const [open, setOpen] = useState(false)
  const color = summary.priority === 'red' ? C.red : summary.priority === 'yellow' ? C.yellow : C.green

  return (
    <div style={{ ...S.card, padding: '14px 20px' }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={S.badge(color)}>{summary.priority}</span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{summary.agent}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 12, color: C.sub }}>{summary.summary}</span>
          <span style={{ color: C.sub, fontSize: 11 }}>{open ? '▲' : '▼'}</span>
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
          {summary.details?.map((d, i) => (
            <div key={i} style={{ fontSize: 13, color: C.sub, marginBottom: 6, paddingLeft: 8, borderLeft: `2px solid ${color}44` }}>
              {d}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Tab: Opportunities ───────────────────────────────────────────────────────

const OPP_TYPES  = ['Brand Deal', 'Wholesale / Retail', 'Partnership', 'Press / Media', 'Grant', 'Speaking / Event', 'Other']
const OPP_STAGES = ['Prospect', 'In Conversation', 'Proposal Sent', 'Negotiating', 'Won', 'Passed']

const stageColor = (s) => ({
  'Prospect':       C.sub,
  'In Conversation':C.blue,
  'Proposal Sent':  C.yellow,
  'Negotiating':    C.pink,
  'Won':            C.green,
  'Passed':         C.red,
}[s] || C.sub)

const BLANK = { name: '', type: OPP_TYPES[0], stage: 'Prospect', value: '', owner: '', notes: '' }

function Opportunities() {
  const stored = () => {
    try { return JSON.parse(localStorage.getItem('ncmd_opportunities') || '[]') } catch { return [] }
  }
  const [items, setItems]   = useState(stored)
  const [form, setForm]     = useState(null)   // null = closed, BLANK = new, {...} = editing
  const [editId, setEditId] = useState(null)

  const save = (next) => {
    setItems(next)
    localStorage.setItem('ncmd_opportunities', JSON.stringify(next))
  }

  const openNew  = () => { setForm({ ...BLANK }); setEditId(null) }
  const openEdit = (item) => { setForm({ ...item }); setEditId(item.id) }
  const closeForm= () => { setForm(null); setEditId(null) }

  const submit = () => {
    if (!form.name.trim()) return
    if (editId) {
      save(items.map(i => i.id === editId ? { ...form, id: editId } : i))
    } else {
      save([...items, { ...form, id: Date.now() }])
    }
    closeForm()
  }

  const remove = (id) => save(items.filter(i => i.id !== id))

  const inputStyle = {
    fontFamily: FONT.sans,
    background: '#0F1117',
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    color: C.text,
    fontSize: 13,
    padding: '8px 12px',
    width: '100%',
    outline: 'none',
  }
  const labelStyle = {
    fontSize: 10.5,
    fontWeight: 700,
    color: C.sub,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    marginBottom: 6,
    display: 'block',
  }

  // sort: Won/Passed last, then by id desc
  const sorted = [...items].sort((a, b) => {
    const rank = (s) => s === 'Won' ? 10 : s === 'Passed' ? 11 : OPP_STAGES.indexOf(s)
    return rank(a.stage) - rank(b.stage) || b.id - a.id
  })

  return (
    <div>
      <div className="ncmd-opp-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={S.sectionTitle}>Pipeline & Opportunities</div>
        <button style={S.btn} onClick={openNew}>+ Add Opportunity</button>
      </div>

      {/* Add / Edit form */}
      {form && (
        <div style={{
          ...S.card,
          marginBottom: 24,
          borderLeft: `3px solid ${C.pink}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}>
          <div style={{ fontFamily: FONT.serif, fontSize: 15, fontWeight: 600, color: C.text, marginBottom: 4 }}>
            {editId ? 'Edit Opportunity' : 'New Opportunity'}
          </div>

          {/* Row 1 */}
          <div className="ncmd-grid-a" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 14 }}>
            <div>
              <label style={labelStyle}>Opportunity Name *</label>
              <input style={inputStyle} placeholder="e.g. Brand deal with Sephora" value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Type</label>
              <select style={inputStyle} value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                {OPP_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Stage</label>
              <select style={inputStyle} value={form.stage}
                onChange={e => setForm(f => ({ ...f, stage: e.target.value }))}>
                {OPP_STAGES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Row 2 */}
          <div className="ncmd-grid-b" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: 14 }}>
            <div>
              <label style={labelStyle}>Est. Value</label>
              <input style={inputStyle} placeholder="e.g. $5,000 / mo" value={form.value}
                onChange={e => setForm(f => ({ ...f, value: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Owner</label>
              <input style={inputStyle} placeholder="Kelsey / Tom" value={form.owner}
                onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Notes</label>
              <input style={inputStyle} placeholder="Context, next steps, timing…" value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button style={S.btnGhost} onClick={closeForm}>Cancel</button>
            <button style={S.btn} onClick={submit}>{editId ? 'Save Changes' : 'Add to Pipeline'}</button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {sorted.length === 0 && !form && (
        <div style={S.emptyState}>
          No opportunities yet — hit <strong>+ Add Opportunity</strong> to start tracking deals and partnerships.
        </div>
      )}

      {/* Table */}
      {sorted.length > 0 && (
        <div style={S.card} className="ncmd-table-wrap">
          <table style={S.table}>
            <thead>
              <tr>
                <th style={S.th}>Opportunity</th>
                <th style={S.th}>Type</th>
                <th style={S.th}>Stage</th>
                <th style={S.th}>Est. Value</th>
                <th style={S.th}>Owner</th>
                <th style={S.th}>Notes</th>
                <th style={S.th}></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(item => (
                <tr key={item.id}>
                  <td style={{ ...S.td, fontWeight: 600 }}>{item.name}</td>
                  <td style={{ ...S.td, color: C.sub }}>{item.type}</td>
                  <td style={S.td}>
                    <span style={S.badge(stageColor(item.stage))}>{item.stage}</span>
                  </td>
                  <td style={{ ...S.td, fontFamily: FONT.serif }}>{item.value || '—'}</td>
                  <td style={{ ...S.td, color: C.sub }}>{item.owner || '—'}</td>
                  <td style={{ ...S.td, color: C.sub, maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.notes || '—'}
                  </td>
                  <td style={{ ...S.td, whiteSpace: 'nowrap' }}>
                    <button onClick={() => openEdit(item)}
                      style={{ background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: 12, fontFamily: FONT.sans, fontWeight: 600, marginRight: 12 }}>
                      Edit
                    </button>
                    <button onClick={() => remove(item.id)}
                      style={{ background: 'none', border: 'none', color: C.red, cursor: 'pointer', fontSize: 12, fontFamily: FONT.sans, fontWeight: 600 }}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary strip */}
      {sorted.length > 0 && (
        <div className="ncmd-opp-summary" style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          {['In Conversation', 'Proposal Sent', 'Negotiating', 'Won'].map(s => {
            const count = items.filter(i => i.stage === s).length
            if (!count) return null
            return (
              <div key={s} style={{ ...S.card, flex: 'none', padding: '12px 20px', borderLeft: `3px solid ${stageColor(s)}` }}>
                <div style={{ ...S.cardLabel, marginBottom: 4 }}>{s}</div>
                <div style={{ fontFamily: FONT.serif, fontSize: 22, fontWeight: 600, color: stageColor(s) }}>{count}</div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── App shell ────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'profit',        label: 'Profit Pulse' },
  { id: 'stores',        label: 'Store Performance' },
  { id: 'growth',        label: 'Growth Intelligence' },
  { id: 'compliance',    label: 'Compliance + Admin' },
  { id: 'opportunities', label: 'Opportunities' },
  { id: 'briefer',       label: 'Decision Briefer' },
]

export default function App() {
  const [tab, setTab]         = useState('briefer')
  const [loading, setLoading] = useState(false)
  const [lastRun, setLastRun] = useState(null)
  const [data, setData]       = useState({
    profit:     null,
    stores:     null,
    growth:     null,
    compliance: null,
    briefer:    null,
  })

  async function runBriefing() {
    setLoading(true)
    try {
      // Fetch all agents in parallel, then synthesize
      const [profit, stores, growth, compliance] = await Promise.all([
        fetch('/api/profit-pulse').then(r => r.json()).catch(() => null),
        fetch('/api/store-performance').then(r => r.json()).catch(() => null),
        fetch('/api/growth-intelligence').then(r => r.json()).catch(() => null),
        fetch('/api/compliance-admin').then(r => r.json()).catch(() => null),
      ])

      // Decision briefer gets the summaries from all agents
      const briefer = await fetch('/api/decision-briefer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profit, stores, growth, compliance }),
      }).then(r => r.json()).catch(() => null)

      const now = new Date().toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit',
      })

      setData({ profit, stores, growth, compliance, briefer })
      setLastRun(now)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={S.app}>
      <style>{`
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-Regular.otf') format('opentype');font-weight:400;font-style:normal}
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-Italic.otf') format('opentype');font-weight:400;font-style:italic}
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-Light.otf') format('opentype');font-weight:300;font-style:normal}
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-Medium.otf') format('opentype');font-weight:500;font-style:normal}
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-SemiBold.otf') format('opentype');font-weight:600;font-style:normal}
        @font-face{font-family:'Gelica';src:url('/fonts/Gelica-Bold.otf') format('opentype');font-weight:700;font-style:normal}
        @font-face{font-family:'MuseoSansRounded';src:url('/fonts/MuseoSansRounded100.otf') format('opentype');font-weight:100}
        @font-face{font-family:'MuseoSansRounded';src:url('/fonts/MuseoSansRounded300.otf') format('opentype');font-weight:300}
        @font-face{font-family:'MuseoSansRounded';src:url('/fonts/MuseoSansRounded500.otf') format('opentype');font-weight:500}
        @font-face{font-family:'MuseoSansRounded';src:url('/fonts/MuseoSansRounded700.otf') format('opentype');font-weight:700}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#F05380;border-radius:2px}
        .ncmd-nav{overflow-x:auto;-webkit-overflow-scrolling:touch;white-space:nowrap}
        .ncmd-nav button{flex-shrink:0}
        .ncmd-row{display:flex}
        .ncmd-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
        @media(max-width:700px){
          .ncmd-header{flex-wrap:wrap;gap:10px;height:auto!important;padding:14px 16px!important}
          .ncmd-body{padding:16px!important}
          .ncmd-row{flex-direction:column!important;gap:0!important}
          .ncmd-row>*{margin-bottom:12px}
          .ncmd-cm-callout{flex-direction:column!important;align-items:flex-start!important;gap:10px!important}
          .ncmd-cm-right{flex-direction:column!important;align-items:flex-start!important;gap:6px!important}
          .ncmd-opp-header{flex-direction:column!important;align-items:flex-start!important;gap:10px!important}
          .ncmd-opp-summary{flex-wrap:wrap!important}
          .ncmd-grid-a{grid-template-columns:1fr!important}
          .ncmd-grid-b{grid-template-columns:1fr!important}
        }
      `}</style>
      {/* Header */}
      <div style={S.header} className="ncmd-header">
        <div style={S.logo}>
          <img src="/Heart_Pink.png" alt="Nectar" style={S.logoMark} />
          <div>
            <div style={S.logoText}>Nectar Command</div>
            <div style={S.logoSub}>Executive Intelligence</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {lastRun && (
            <span style={{ fontSize: 12, color: C.sub }}>Last run: {lastRun}</span>
          )}
          <button
            style={{ ...S.btn, opacity: loading ? 0.6 : 1 }}
            onClick={runBriefing}
            disabled={loading}
          >
            {loading ? 'Running…' : 'Run Briefing'}
          </button>
        </div>
      </div>

      {/* Navigation */}
      <div style={S.nav} className="ncmd-nav">
        {TABS.map(t => (
          <button
            key={t.id}
            style={S.tab(tab === t.id)}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div style={S.body} className="ncmd-body">
        {tab === 'profit'        && <ProfitPulse        data={data.profit}     loading={loading} />}
        {tab === 'stores'        && <StorePerformance   data={data.stores}     loading={loading} />}
        {tab === 'growth'        && <GrowthIntelligence data={data.growth}     loading={loading} />}
        {tab === 'compliance'    && <ComplianceAdmin     data={data.compliance} loading={loading} />}
        {tab === 'opportunities' && <Opportunities />}
        {tab === 'briefer'       && <DecisionBriefer    data={data.briefer}    loading={loading} lastRun={lastRun} />}
      </div>
    </div>
  )
}
