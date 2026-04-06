/**
 * Shopify OAuth callback — captures access token for Retail store
 * One-time use: install the app, get the token, save to Vercel env vars
 */
export default async function handler(req, res) {
  const { code, shop, hmac, state } = req.query

  if (!code || !shop) {
    return res.status(400).send('Missing code or shop parameter')
  }

  const clientId     = process.env.SHOPIFY_RETAIL_CLIENT_ID
  const clientSecret = process.env.SHOPIFY_RETAIL_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return res.status(500).send('SHOPIFY_RETAIL_CLIENT_ID and SHOPIFY_RETAIL_CLIENT_SECRET must be set in Vercel env vars')
  }

  try {
    const tokenResp = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id:     clientId,
        client_secret: clientSecret,
        code,
      }),
    }).then(r => r.json())

    if (!tokenResp.access_token) {
      return res.status(500).json({ error: 'Token exchange failed', details: tokenResp })
    }

    // Display token so it can be saved to Vercel env vars
    return res.status(200).send(`
      <html><body style="font-family:monospace;padding:40px;background:#111;color:#fff">
        <h2>✅ Shopify Access Token Retrieved</h2>
        <p>Shop: <strong>${shop}</strong></p>
        <p>Add this to Vercel as <strong>SHOPIFY_RETAIL_TOKEN</strong>:</p>
        <pre style="background:#222;padding:20px;font-size:16px;word-break:break-all">${tokenResp.access_token}</pre>
        <p style="color:#aaa">Save it to Vercel env vars, then this endpoint is no longer needed.</p>
      </body></html>
    `)
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
