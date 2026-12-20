import 'server-only'
import { onCloudflare } from './host.mjs'

// 정본: [사용자가 할 일](../../../PRIVACY-CANON.md#사용자가-할-일)
const blank = '[사업자가 정함]'

function values() {
  const { LOCATIONQUEST_PROVIDER_NAME: name, LOCATIONQUEST_PROVIDER_ADDRESS: address, LOCATIONQUEST_PROVIDER_PHONE: phone,
    LOCATIONQUEST_PROVIDER_EMAIL: email, LOCATIONQUEST_PRIVACY_OFFICER: officer, LOCATIONQUEST_TERMS_DATE: date } = process.env
  return { name, address, phone, email, officer, date }
}

/**
 * Who runs the service, once the terms are published: LOCATIONQUEST_LEGAL_PAGES=on and every value set. Until then the privacy policy,
 * the location terms, their links and the location question stay closed.
 */
export function serviceProvider() {
  const provider = values()
  return process.env.LOCATIONQUEST_LEGAL_PAGES === 'on' && Object.values(provider).every(Boolean) ? provider as Record<keyof typeof provider, string> : undefined
}

/** The terms as a draft for review, with LOCATIONQUEST_LEGAL_PAGES=draft anywhere but the production deployment; a worker never shows it. Missing values read [사업자가 정함]. */
export function legalDraft() {
  if (process.env.LOCATIONQUEST_LEGAL_PAGES !== 'draft' || process.env.VERCEL_ENV === 'production' || onCloudflare) return undefined
  return Object.fromEntries(Object.entries(values()).map(([key, value]) => [key, value || blank])) as Record<keyof ReturnType<typeof values>, string>
}
