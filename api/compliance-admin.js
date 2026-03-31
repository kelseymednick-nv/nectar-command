/**
 * Compliance + Admin Agent
 *
 * Aggregates data from:
 *   - Google Sheets       → Sublease lease terms, renewal dates, audit obligations
 *   - Google Calendar     → Upcoming deadlines, lease renewals, audit dates
 *   - Gmail               → Partner communications (UAE distributor, Japan pipeline)
 *   - QuickBooks          → Sublease income vs expected
 *
 * Required env vars:
 *   GOOGLE_SERVICE_ACCOUNT_KEY   — JSON service account key (base64 encoded)
 *   SUBLEASE_SHEET_ID            — Google Sheets ID for lease/obligation tracker
 *   GOOGLE_CALENDAR_ID           — Calendar ID for compliance events
 *   GMAIL_ACCESS_TOKEN           — OAuth2 token for Gmail monitoring
 *   QUICKBOOKS_REFRESH_TOKEN, QUICKBOOKS_CLIENT_ID, QUICKBOOKS_CLIENT_SECRET, QUICKBOOKS_REALM_ID
 *
 * Sublease locations (3 stores):
 *   Configure in Google Sheets with columns:
 *   Location | Rent Expected | Payment Day | Lease Expiry | Audit Obligations
 *
 * Produces:
 *   → Rent collected vs expected per location
 *   → Lease compliance and renewal risk calendar (flag if < 90 days to expiry)
 *   → Audit obligation tracking
 *   → Partner follow-up actions from Gmail threads
 */

const SUBLEASE_LOCATIONS = [
  'Location A',  // TODO: replace with real sublease location names
  'Location B',
  'Location C',
]

const PARTNER_KEYWORDS = [
  'UAE', 'Exotic Colors', 'distributor',
  'Japan', 'pipeline', 'gifting', 'contract',
]

const RENEWAL_WARNING_DAYS = 90  // flag leases expiring within 90 days

export default async function handler(req, res) {
  try {
    const [leases, partnerActions, auditObligations, alerts] = await Promise.all([
      fetchLeaseData(),
      fetchPartnerActions(),
      fetchAuditObligations(),
      Promise.resolve([]),  // populated after above
    ])

    const allAlerts = buildComplianceAlerts({ leases, partnerActions, auditObligations })

    res.status(200).json({ leases, partnerActions, auditObligations, alerts: allAlerts })
  } catch (err) {
    console.error('[compliance-admin]', err)
    res.status(500).json({ error: err.message })
  }
}

// ─── Sublease lease data from Google Sheets ───────────────────────────────────

async function fetchLeaseData() {
  // TODO: Google Sheets API v4
  // Docs: https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/get
  //
  // GET https://sheets.googleapis.com/v4/spreadsheets/{sheetId}/values/Leases!A:F
  // Auth: Service account or OAuth2
  //
  // const resp = await fetch(
  //   `https://sheets.googleapis.com/v4/spreadsheets/${process.env.SUBLEASE_SHEET_ID}/values/Leases!A:F`,
  //   { headers: { Authorization: `Bearer ${await getGoogleToken()}` } }
  // ).then(r => r.json())
  //
  // Also cross-reference QuickBooks income by Class: Sublease
  // to verify actual rent received vs expected

  return SUBLEASE_LOCATIONS.map(loc => ({
    location:      loc,
    rentExpected:  '$0',     // from Sheets
    rentCollected: '$0',     // from QB income class
    nextDue:       '—',      // from Sheets payment day
    leaseExpiry:   '—',      // from Sheets
    status:        'current',
  }))
}

// ─── Partner actions from Gmail ───────────────────────────────────────────────

async function fetchPartnerActions() {
  // TODO: Gmail API v1 — search threads for partner keywords
  // Docs: https://developers.google.com/gmail/api/reference/rest/v1/users.messages/list
  //
  // Search query: "from:(uae OR exotic OR japan) is:unread" OR
  //               "subject:(distributor OR invoice OR contract) newer_than:7d"
  //
  // const resp = await fetch(
  //   `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread+newer_than:7d+${PARTNER_KEYWORDS.join('+')}`,
  //   { headers: { Authorization: `Bearer ${process.env.GMAIL_ACCESS_TOKEN}` } }
  // ).then(r => r.json())
  //
  // For each thread: extract subject, sender, date, snippet
  // Classify urgency by keyword matching:
  //   'invoice', 'overdue', 'payment' → priority: red
  //   'follow up', 'update', 'renewal' → priority: yellow
  //   else → priority: green

  return [
    { partner: 'UAE Distributor (Exotic Colors)', action: 'Monitor for payment confirmation', dueDate: '—', priority: 'yellow' },
    { partner: 'Japan Pipeline',                  action: 'Follow up on distribution agreement', dueDate: '—', priority: 'yellow' },
  ]
}

// ─── Audit obligations from Google Sheets ────────────────────────────────────

async function fetchAuditObligations() {
  // TODO: Separate tab in the same Google Sheet: Obligations!A:E
  // Columns: Obligation | Frequency | Next Due | Owner | Status
  //
  // Also pull from Google Calendar: events tagged with "audit" or "compliance"
  // GET https://www.googleapis.com/calendar/v3/calendars/{calendarId}/events
  //   ?timeMin={now}&timeMax={90daysFromNow}&q=audit

  return [
    { obligation: 'Sublease Location A — lease audit',   frequency: 'Annual',    nextDue: '—', owner: 'Tom',   status: 'upcoming' },
    { obligation: 'Sublease Location B — rent reconcile', frequency: 'Monthly',  nextDue: '—', owner: 'Tom',   status: 'upcoming' },
    { obligation: 'Sublease Location C — rent reconcile', frequency: 'Monthly',  nextDue: '—', owner: 'Tom',   status: 'upcoming' },
    { obligation: 'UAE distributor contract review',      frequency: 'Quarterly', nextDue: '—', owner: 'Tom',   status: 'upcoming' },
    { obligation: 'QB channel reconciliation',            frequency: 'Monthly',   nextDue: '—', owner: 'Finance', status: 'upcoming' },
  ]
}

// ─── Alert logic ─────────────────────────────────────────────────────────────

function buildComplianceAlerts({ leases, partnerActions, auditObligations }) {
  const alerts = []

  leases.forEach(l => {
    // Lease expiry within 90 days
    if (l.leaseExpiry && l.leaseExpiry !== '—') {
      const daysToExpiry = Math.floor((new Date(l.leaseExpiry) - new Date()) / 86400000)
      if (daysToExpiry < RENEWAL_WARNING_DAYS && daysToExpiry > 0) {
        alerts.push({ priority: 'yellow', title: `${l.location} lease expiring`, detail: `${daysToExpiry} days until expiry — start renewal discussions.` })
      }
    }
    // Rent gap
    if (l.rentCollected !== l.rentExpected && l.rentExpected !== '$0') {
      alerts.push({ priority: 'red', title: `${l.location} rent shortfall`, detail: `Expected ${l.rentExpected}, collected ${l.rentCollected}.` })
    }
  })

  partnerActions.forEach(p => {
    if (p.priority === 'red') {
      alerts.push({ priority: 'red', title: `${p.partner} — action required`, detail: p.action })
    }
  })

  return alerts
}
