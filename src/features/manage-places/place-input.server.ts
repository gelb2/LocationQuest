import 'server-only'
import { HttpError, requireUuid } from '@/shared/http/response'

function invalid(): never {
  throw new HttpError(400, 'INVALID_PLACE_INPUT')
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function string(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || value.includes('\0')) invalid()
  return value.trim()
}

function optional(value: unknown, max: number) {
  return value === undefined ? undefined : string(value, max)
}

function number(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid()
  return value
}

function timestamp(value: unknown) {
  const input = string(value, 24)
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(input) ||
      !Number.isFinite(Date.parse(input))) invalid()
  const iso = new Date(input).toISOString()
  if (!iso.startsWith(input.slice(0, 19))) invalid()
  return iso
}

function entries<T>(value: unknown, min: number, parse: (entry: Record<string, unknown>) => T) {
  if (!Array.isArray(value) || value.length < min || value.length > 20) invalid()
  const ids = new Set<string>()
  return value.map(element => {
    const entry = record(element)
    if (entry.id === undefined) return parse(entry)
    const id = requireUuid(string(entry.id, 36))
    if (ids.has(id)) invalid()
    ids.add(id)
    return { ...parse(entry), id }
  })
}

function placeDetails(input: unknown) {
  const value = record(input)
  const source = record(value.source)
  const url = optional(source.url, 500)
  if (url) {
    const parsed = URL.parse(url)
    if (!parsed || !['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) invalid()
  }
  return {
    name: string(value.name, 120),
    kind: string(value.kind, 60),
    areaCode: string(value.areaCode, 40),
    address: string(value.address, 240),
    source: { provider: string(source.provider, 120), reuseScope: string(source.reuseScope, 240),
      externalId: optional(source.externalId, 160), url },
    entrances: entries(value.entrances, 1, entry => ({
      label: string(entry.label, 120),
      latitude: number(entry.latitude, -90, 90),
      longitude: number(entry.longitude, -180, 180),
    })),
    items: entries(value.items ?? [], 0, entry => {
      const observedAt = timestamp(entry.observedAt)
      const validUntil = timestamp(entry.validUntil)
      const priceKrw = number(entry.priceKrw, 0, 2147483647)
      if (validUntil <= observedAt || !Number.isInteger(priceKrw)) invalid()
      return { name: string(entry.name, 120), unit: string(entry.unit, 60), priceKrw, observedAt, validUntil }
    }),
  }
}

export function placeInput(value: Record<string, unknown>) {
  const operation = value.operation
  if (operation !== 'create' && operation !== 'update' && operation !== 'close') invalid()
  if (operation === 'create' && (value.placeId !== undefined || value.baseVersionId !== undefined)) invalid()
  return {
    place: operation === 'create' ? null : requireUuid(string(value.placeId, 36)),
    base: operation === 'create' ? null : requireUuid(string(value.baseVersionId, 36)),
    proposal: { operation, details: operation === 'close' ? undefined : placeDetails(value.details) },
    publishReason: optional(value.publishReason, 500) ?? null,
  }
}

export function reviewInput(value: Record<string, unknown>) {
  const decision = value.decision
  if (decision !== 'published' && decision !== 'rejected' && decision !== 'revision_requested') invalid()
  return { decision, reason: string(value.reason, 500) }
}

export function placeRequestKey(request: Request) {
  const key = request.headers.get('idempotency-key')
  if (!key || !/^[A-Za-z0-9._-]{1,128}$/u.test(key)) throw new HttpError(400, 'INVALID_REQUEST_KEY')
  return key
}
