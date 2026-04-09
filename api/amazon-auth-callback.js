/**
 * Amazon SP-API OAuth Callback
 *
 * After authorizing the app in Seller Central, Amazon redirects here with
 * an spapi_oauth_code. This endpoint exchanges it for a Refresh Token and
 * displays it so you can copy it into Vercel env vars.
 */

export default async function handler(req, res) {
  const { spapi_oauth_code, state, selling_partner_id } = req.query

  if (!spapi_oauth_code) {
    return res.status(400).send(`
      <h2>Missing authorization code</h2>
      <p>No spapi_oauth_code was received. Try the authorization URL again.</p>
    `)
  }

  const clientId     = process.env.AMAZON_SP_CLIENT_ID
  const clientSecret = process.env.AMAZON_SP_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return res.status(500).send(`
      <h2>Missing env vars</h2>
      <p>AMAZON_SP_CLIENT_ID or AMAZON_SP_CLIENT_SECRET not set in Vercel.</p>
    `)
  }

  try {
    const tokenRes = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type:    'authorization_code',
        code:          spapi_oauth_code,
        client_id:     clientId,
        client_secret: clientSecret,
      }),
    })

    const tokenData = await tokenRes.json()

    if (tokenData.refresh_token) {
      return res.status(200).send(`
        <html>
        <head><style>
          body { font-family: sans-serif; padding: 40px; background: #0F1117; color: #F0F2F7; }
          h2 { color: #F05380; }
          .token { background: #181C26; border: 1px solid #252A38; border-radius: 8px; padding: 16px; font-family: monospace; font-size: 13px; word-break: break-all; margin: 16px 0; }
          p { color: #8B92A8; line-height: 1.6; }
          strong { color: #F0F2F7; }
        </style></head>
        <body>
          <h2>Amazon Authorization Successful</h2>
          <p>Copy the Refresh Token below and add it to your <strong>Vercel environment variables</strong> as <strong>AMAZON_SP_REFRESH_TOKEN</strong>.</p>
          <div class="token">${tokenData.refresh_token}</div>
          <p>Also add <strong>AMAZON_SP_SELLER_ID</strong> = <code>${selling_partner_id || 'A113N84TMWRO16'}</code> if not already set.</p>
          <p style="color:#34D399; margin-top:24px;">✓ You can close this tab after copying the token.</p>
        </body>
        </html>
      `)
    } else {
      return res.status(400).send(`
        <html><body style="font-family:sans-serif;padding:40px;background:#0F1117;color:#F0F2F7;">
          <h2 style="color:#F87171;">Token exchange failed</h2>
          <pre style="background:#181C26;padding:16px;border-radius:8px;">${JSON.stringify(tokenData, null, 2)}</pre>
        </body></html>
      `)
    }
  } catch (err) {
    return res.status(500).send(`
      <html><body style="font-family:sans-serif;padding:40px;background:#0F1117;color:#F0F2F7;">
        <h2 style="color:#F87171;">Error</h2>
        <p>${err.message}</p>
      </body></html>
    `)
  }
}
