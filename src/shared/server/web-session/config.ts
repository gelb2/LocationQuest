import 'server-only'
import { webOrigin } from './origin'

const snsTypes: Record<string, string> = { 'accounts.google.com': 'google', 'kauth.kakao.com': 'kakao' }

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
  const origin = webOrigin()
  const issuer = process.env.LOCATIONQUEST_OIDC_ISSUER
  const issuerUrl = httpsAddress(issuer)
  const clientId = process.env.LOCATIONQUEST_OIDC_CLIENT_ID
  const clientSecret = process.env.LOCATIONQUEST_OIDC_CLIENT_SECRET
  const seal = process.env.LOCATIONQUEST_OIDC_COOKIE_KEY
  const acr = process.env.LOCATIONQUEST_OPERATOR_OIDC_ACR
  if (!origin || !issuer || !issuerUrl || !clientId || !clientSecret ||
      !seal || !/^[A-Za-z0-9_-]{43}$/u.test(seal)) return undefined
  return {
    origin, issuer, snsType: snsTypes[issuerUrl.host] ?? issuerUrl.host.replace(/:/gu, '-'), issuerUrl, clientId, clientSecret, key: Buffer.from(seal, 'base64url'),
    callback: origin + '/api/session/callback',
    operatorAcr: acr && /^[a-zA-Z0-9:_./-]{1,180}$/u.test(acr) ? acr : undefined,
  }
}

export type WebSignInConfig = NonNullable<ReturnType<typeof webSignInConfig>>
