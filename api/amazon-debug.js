/**
 * Amazon SP-API Debug — temporary endpoint to surface raw errors
 * Hit: /api/amazon-debug
 * Delete this file once Amazon is working.
 */

import { createHmac, createHash } from 'crypto'

export default async function handler(req, res) {
  const clientId     = process.env.AMAZON_SP_CLIENT_ID
  const clientSecret = process.env.AMAZON_SP_CLIENT_SECRET
  const refreshToken = process.env.AMAZON_SP_REFRESH_TOKEN
  const awsKeyId     = process.env.AMAZON_SP_AWS_ACCESS_KEY_ID
  const awsSecret    = process.env.AMAZON_SP_AWS_SECRET_ACCESS_KEY

  const envCheck = {
    AMAZON_SP_CLIENT_ID:          clientId     ? `set (${clientId.slice(0,20)}...)` : 'MISSING',
    AMAZON_SP_CLIENT_SECRET:      clientSecret ? 'set' : 'MISSING',
    AMAZON_SP_REFRESH_TOKEN:      refreshToken ? `set (${refreshToken.slice(0,20)}...)` : 'MISSING',
    AMAZON_SP_AWS_ACCESS_KEY_ID:  awsKeyId     ? `set (${awsKeyId.slice(0,10)}...)` : 'MISSING',
    AMAZON_SP_AWS_SECRET_ACCESS_KEY: awsSecret ? 'set' : 'MISSING',
  }

  if (!clientId || !clientSecret || !refreshToken || !awsKeyId || !awsSecret) {
    return res.status(200).json({ step: 'env_check', envCheck, error: 'One or more env vars missing' })
  }

  // Step 1: LWA token exchange
  let accessToken
  try {
    const tokenRes = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type:    'refresh_token',
        refresh_token: refreshToken,
        client_id:     clientId,
        client_secret: clientSecret,
      }),
    })
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) {
      return res.status(200).json({ step: 'lwa_token', envCheck, lwaResponse: tokenData, error: 'No access_token in LWA response' })
    }
    accessToken = tokenData.access_token
  } catch (err) {
    return res.status(200).json({ step: 'lwa_token', envCheck, error: err.message })
  }

  // Step 2: Build + sign SP-API request
  const today  = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const host   = 'sellingpartnerapi-na.amazon.com'
  const path   = '/orders/v0/orders'
  const region = 'us-east-1'
  const service = 'execute-api'

  const now        = new Date()
  const twoMinsAgo = new Date(now.getTime() - 3 * 60 * 1000).toISOString().replace(/\.\d{3}/, '')
  const rawParams = {
    CreatedAfter:      `${today}T00:00:00Z`,
    CreatedBefore:     twoMinsAgo,
    MarketplaceIds:    'ATVPDKIKX0DER',
    MaxResultsPerPage: '10',
  }
  const queryString = Object.keys(rawParams)
    .sort()
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(rawParams[k])}`)
    .join('&')

  const amzDate   = now.toISOString().replace(/[:-]/g, '').replace(/\.\d{3}/, '')
  const dateStamp = amzDate.slice(0, 8)

  const canonicalHeaders = `host:${host}\nx-amz-access-token:${accessToken}\nx-amz-date:${amzDate}\n`
  const signedHeaders    = 'host;x-amz-access-token;x-amz-date'
  const payloadHash      = createHash('sha256').update('').digest('hex')
  const canonicalRequest = ['GET', path, queryString, canonicalHeaders, signedHeaders, payloadHash].join('\n')

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, createHash('sha256').update(canonicalRequest).digest('hex')].join('\n')

  const hmac = (key, data) => createHmac('sha256', key).update(data).digest()
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${awsSecret}`, dateStamp), region), service), 'aws4_request')
  const signature  = createHmac('sha256', signingKey).update(stringToSign).digest('hex')
  const authHeader = `AWS4-HMAC-SHA256 Credential=${awsKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

  // Step 3: Call SP-API
  let apiData, apiStatus
  try {
    const apiRes = await fetch(`https://${host}${path}?${queryString}`, {
      method: 'GET',
      headers: {
        'x-amz-access-token': accessToken,
        'x-amz-date':         amzDate,
        Authorization:        authHeader,
      },
    })
    apiStatus = apiRes.status
    apiData   = await apiRes.json()
  } catch (err) {
    return res.status(200).json({ step: 'sp_api_call', envCheck, error: err.message })
  }

  return res.status(200).json({
    step:         'complete',
    envCheck,
    today,
    queryString,
    apiStatus,
    apiResponse:  apiData,
  })
}
