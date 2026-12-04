import 'server-only'

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu

function httpsAddress(value: string | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash ? url : undefined
  } catch {
    return undefined
  }
}

export function webSignInConfig() {
  const origin = httpsAddress(process.env.LOCATIONQUEST_WEB_ORIGIN)
  const issuer = process.env.LOCATIONQUEST_OIDC_ISSUER
  const issuerUrl = httpsAddress(issuer)
  const clientId = process.env.LOCATIONQUEST_OIDC_CLIENT_ID
  const clientSecret = process.env.LOCATIONQUEST_OIDC_CLIENT_SECRET
  const seal = process.env.LOCATIONQUEST_OIDC_COOKIE_KEY
  const runId = process.env.LOCATIONQUEST_OIDC_RUN_ID
  const acr = process.env.LOCATIONQUEST_OPERATOR_OIDC_ACR
  if (!origin || origin.pathname !== '/' || !issuer || !issuerUrl || !clientId || !clientSecret ||
      !seal || !/^[A-Za-z0-9_-]{43}$/u.test(seal) || !runId || !uuid.test(runId)) return undefined
  return {
    origin: origin.origin, issuer, issuerUrl, clientId, clientSecret, key: Buffer.from(seal, 'base64url'),
    callback: origin.origin + '/api/session/callback', runId: runId.toLowerCase(),
    operatorAcr: acr && /^[a-zA-Z0-9:_./-]{1,180}$/u.test(acr) ? acr : undefined,
  }
}

export type WebSignInConfig = NonNullable<ReturnType<typeof webSignInConfig>>
