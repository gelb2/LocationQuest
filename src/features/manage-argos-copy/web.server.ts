// 정본: [아르고스 문구](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구). 저장 함수는 db/migrations/068_argos_copy.sql, 칸 검사는 src/shared/argos-copy/contract.mjs.
import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import {
  applyRow, fullItem, itemId, limits, newItemId, parseUpload, publishedEntry, storedContent, switchedVersions, toCsv, uploadRow,
  type Content, type CopyItem, type Fallback, type Status, type UploadRow,
} from '@/shared/argos-copy/contract.mjs'
import defaults from '@/shared/argos-copy/defaults.mjs'
import { knowPlaces } from '@/shared/argos-copy/own-places.mjs'
import {
  applyTalk, fullTalk, newTalkId, publishedTalk, slotOf, storedTalk, talkCsv, talkRow, talksFromCsv, type TalkFallback, type TalkItem,
} from '@/shared/argos-copy/talk.mjs'
import talkDefaults from '@/shared/argos-copy/talk-defaults.mjs'
import { courseFrom } from '@/shared/argos-course/own.mjs'
import { HttpError } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { evidenceStore } from '@/shared/server/evidence-store.mjs'
import { courseContent } from '@/shared/server/map-course'
import { db } from '@/shared/server/postgres'
import type { BulkChange, CopyKind, CopyList, CopyVersion, ImportResult, Release, RowError } from './contract'

/** 저장과 올리기 본문의 상한. 한 문구를 고치는 요청은 네 언어를 합쳐도 이 안이다. */
export const bodyLimit = 64 * 1024
const storedAt = 'argos-copy/current.json'

/** 티커 문구와 말풍선·로그 문구는 표, 판본, 승인, 내보내기를 함께 쓰고 칸과 검사만 다르다. */
type Form<Base, Item> = {
  fallbacks: Map<string, Base>; prefix: string; newId: RegExp
  full(base: Base | undefined, content?: Content): Item; apply(current: Item, row: UploadRow, base: Base | undefined): { item: Item; errors: string[] }
  stored(item: Item, base: Base | undefined): Content; published(id: string, content: Content, base: Base | undefined): Record<string, unknown> | null
  row(id: string, item: Item, status: Status): UploadRow; csv(rows: UploadRow[]): string; fromCsv?: (text: string) => UploadRow[]
}
const ticker: Form<Fallback, CopyItem> = { fallbacks: new Map(defaults.map(item => [item.id, item])), prefix: 'c-', newId: newItemId,
  full: fullItem, apply: applyRow, stored: storedContent, published: publishedEntry, row: uploadRow, csv: toCsv }
const talk: Form<TalkFallback, TalkItem> = { fallbacks: new Map(talkDefaults.map(item => [item.id, item])), prefix: 't-', newId: newTalkId,
  full: fullTalk, apply: applyTalk, stored: storedTalk, published: publishedTalk, row: talkRow, csv: talkCsv, fromCsv: talksFromCsv }
type AnyForm = Form<{ id: string }, CopyItem | TalkItem>
const forms = { ticker, talk } as unknown as Record<CopyKind, AnyForm>
export const copyKindOf = (id: string): CopyKind => talk.fallbacks.has(id) || newTalkId.test(id) ? 'talk' : 'ticker'

export function asKind(value: unknown): CopyKind {
  if (value === undefined || value === null || value === '') return 'ticker'
  if (value !== 'ticker' && value !== 'talk') throw new HttpError(400, 'INVALID_KIND')
  return value
}
/** 다른 문구 안에 들어가는 이름은 끄거나 지우지 못한다. */
function keepsName(item: CopyItem | TalkItem) {
  if ('slot' in item && slotOf(item.slot)?.fixed) throw new HttpError(400, 'COPY_FIXED')
}

/** 게임 코스 화면에서 더한 장소를 말풍선 자리와 티커 상황에 넣는다. 저장하고 올리는 글의 자리를 가리기 전에 부른다. */
async function ownPlaces() {
  const places = courseFrom((await courseContent('argos'))?.content).places.map(({ id, name, tier }) => ({ id, name, tier }))
  knowPlaces(places)
  return places
}

/** 화면과 API는 최고관리자만 쓴다. 쓰기는 같은 출처의 요청만 받는다. */
export async function superAdmin(request: Request, write: boolean) {
  if (write) requireWriteOrigin(request)
  const actor = await requireOperatorActor()
  if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
  return actor.accountId
}

type Latest = { id: string; version: number; status: Status; content: Content; createdAt: Date; updatedAt: Date; actorName: string | null }

async function latestVersions() {
  const { rows } = await db().query<Latest>(
    `SELECT DISTINCT ON (item_id) item_id AS id, version, status, content, created_at AS "updatedAt", account_name(actor) AS "actorName",
       min(created_at) OVER (PARTITION BY item_id) AS "createdAt"
     FROM argos_copy_versions ORDER BY item_id, version DESC`)
  return new Map(rows.map(row => [row.id, row]))
}

async function recentReleases(count: number) {
  const { rows } = await db().query<Release>(
    `SELECT revision, item_count AS "itemCount", created_at AS "createdAt", account_name(actor) AS "actorName"
     FROM argos_copy_releases ORDER BY revision DESC LIMIT $1`, [count])
  return rows
}

/** 문구마다 마지막으로 승인한 판본. */
async function approvedVersions() {
  const { rows } = await db().query<{ id: string; version: number; content: Content }>(
    `SELECT DISTINCT ON (item_id) item_id AS id, version, content FROM argos_copy_versions WHERE status = 'approved' ORDER BY item_id, version DESC`)
  return rows
}

type Approved = Awaited<ReturnType<typeof approvedVersions>>

/** 게임에 내보낼 줄. 번호 순이라 같은 내용이면 같은 결과다. */
function approvedEntries(approved: Approved) {
  const rows = [...approved].sort((a, b) => a.id < b.id ? -1 : 1)
  const of = (kind: CopyKind) => rows.filter(row => copyKindOf(row.id) === kind)
    .map(row => forms[kind].published(row.id, row.content, forms[kind].fallbacks.get(row.id))).filter(entry => entry !== null)
  return { items: of('ticker'), talks: of('talk') }
}

/** jsonb는 키 순서를 바꾸므로 키를 정렬해 견준다. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])).join(',') + '}'
  return JSON.stringify(value) ?? 'null'
}

function store() {
  const found = evidenceStore()
  if (!found) throw new HttpError(503, 'STORE_UNAVAILABLE')
  return found
}

function listed(latest: Map<string, Latest>, kind: CopyKind, approved: Approved = []) {
  const live = new Map(approved.map(row => [row.id, row]))
  const { fallbacks, full } = forms[kind]
  const added = [...latest.values()].filter(row => copyKindOf(row.id) === kind && !fallbacks.has(row.id)).sort((a, b) => +a.createdAt - +b.createdAt || (a.id < b.id ? -1 : 1))
  return [...fallbacks.keys(), ...added.map(row => row.id)].map(id => {
    const fallback = fallbacks.get(id), row = latest.get(id), sent = live.get(id)
    return {
      id, isDefault: Boolean(fallback), version: row?.version ?? 0, status: row?.status ?? 'approved' as Status, item: full(fallback, row?.content),
      createdAt: row?.createdAt.toISOString() ?? null, updatedAt: row?.updatedAt.toISOString() ?? null, actorName: row?.actorName ?? null,
      ...(row?.status === 'pending' ? { live: sent || fallback ? { version: sent?.version ?? 0, item: full(fallback, sent?.content) } : null } : {}),
    }
  })
}

export async function listCopy<Kind extends CopyKind>(kind: Kind): Promise<CopyList<Kind>> {
  const [latest, releases, approved, published, places] = await Promise.all([latestVersions(), recentReleases(20), approvedVersions(), store().read(storedAt), ownPlaces()])
  const sent = published ? JSON.parse(published.toString('utf8')) as { items?: unknown[]; talks?: unknown[] } : {}
  const changed = canonical(approvedEntries(approved)) !== canonical({ items: sent.items ?? [], talks: sent.talks ?? [] })
  return { items: listed(latest, kind, approved), release: releases[0] ?? null, releases, changed, places } as CopyList<Kind>
}

type Save = { id: string; base: number; status: Status; content: Content }

async function saveRows(actor: string, origin: 'operator' | 'upload' | 'approve' | 'restore', rows: Save[], client: Pool | PoolClient = db()) {
  const { rows: done } = await client.query<{ outcome: string; item: string | null; saved_version: number | null }>(
    'SELECT * FROM save_argos_copy($1, $2, $3::jsonb)', [actor, origin, JSON.stringify(rows)])
  const outcome = done[0]?.outcome
  if (outcome === 'saved') return done.map(row => ({ id: row.item as string, version: row.saved_version as number }))
  if (outcome === 'forbidden') throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
  if (outcome === 'conflict') throw new HttpError(409, 'COPY_CHANGED')
  if (outcome === 'limit') throw new HttpError(409, 'COPY_LIMIT')
  if (outcome === 'invalid') throw new HttpError(400, 'INVALID_ITEM')
  throw new Error('Unexpected copy outcome')
}

const freshId = (kind: CopyKind) => forms[kind].prefix + randomBytes(6).toString('hex')
const knownId = (id: string) => itemId.test(id) && (forms[copyKindOf(id)].fallbacks.has(id) || forms[copyKindOf(id)].newId.test(id))

function asId(value: unknown) {
  if (typeof value !== 'string' || !knownId(value)) throw new HttpError(400, 'INVALID_ID')
  return value
}
function asInteger(value: unknown, low: number, code: string) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < low || value > 2_147_483_647) throw new HttpError(400, code)
  return value
}
function asStatus(value: unknown): Status {
  if (value !== 'pending' && value !== 'approved') throw new HttpError(400, 'INVALID_STATUS')
  return value
}

/** 한 문구를 저장한다. `reset` 이면 저장소 문구로 되돌린 판본을, `remove` 면 지운 판본을 남긴다. 틀린 칸은 `errors` 로 돌려준다. */
export async function saveCopy(actor: string, input: Record<string, unknown>): Promise<{ id: string; version: number } | { errors: string[] }> {
  const id = input.id === undefined || input.id === null || input.id === '' ? freshId(asKind(input.kind)) : asId(input.id)
  const base = asInteger(input.baseVersion, 0, 'INVALID_VERSION')
  const form = forms[copyKindOf(id)], fallback = form.fallbacks.get(id)
  if (input.reset === true) {
    if (!fallback) throw new HttpError(400, 'INVALID_ID')
    const [saved] = await saveRows(actor, 'operator', [{ id, base, status: 'approved', content: form.stored(form.full(fallback), fallback) }])
    return saved
  }
  const [latest] = await Promise.all([latestVersions(), ownPlaces()]), stored = latest.get(id)
  if ((stored?.version ?? 0) !== base) throw new HttpError(409, 'COPY_CHANGED')
  if (input.remove === true) {
    if (!stored && !fallback) throw new HttpError(404, 'NOT_FOUND')
    const [saved] = await saveRows(actor, 'operator', [removed(form, id, base, stored?.content)])
    return saved
  }
  const status = asStatus(input.status)
  if (!input.item || typeof input.item !== 'object' || Array.isArray(input.item)) throw new HttpError(400, 'INVALID_ITEM')
  const { item, errors } = form.apply(form.full(fallback, stored?.content), input.item as UploadRow, fallback)
  if (errors.length) return { errors }
  const [saved] = await saveRows(actor, 'operator', [{ id, base, status, content: form.stored(item, fallback) }])
  return saved
}

/** 지운 판본. 되살릴 때 보게 지금 글을 함께 남기고, 게임에서 바로 빠지게 승인으로 둔다. */
function removed(form: AnyForm, id: string, base: number, content: Content | undefined): Save {
  const fallback = form.fallbacks.get(id), item = form.full(fallback, content)
  keepsName(item)
  return { id, base, status: 'approved', content: form.stored({ ...item, deleted: true }, fallback) }
}

const changes = new Set<unknown>(['approve', 'off', 'on', 'remove'] satisfies BulkChange[])

/** 목록에서 고른 문구를 한 번에 승인, 끄기, 켜기, 지우기로 바꾼다. 게임은 마지막으로 승인한 글을 쓰므로 승인한 글을 대기로 돌려도 게임에서 빠지지 않는다. 빼는 것은 끄기와 지우기다. 끄기와 켜기는 마지막으로 승인한 내용의 켜짐만 바꾸고, 승인을 기다리는 내용은 대기로 남긴다. */
export async function bulkCopy(actor: string, input: Record<string, unknown>) {
  const change = input.change as BulkChange
  if (!changes.has(change)) throw new HttpError(400, 'INVALID_REQUEST')
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > limits.rows) throw new HttpError(400, 'INVALID_REQUEST')
  const [latest, approvedRows] = await Promise.all([latestVersions(), approvedVersions()])
  const approved = new Map(approvedRows.map(row => [row.id, row.content]))
  // 한 문구에 승인 판본과 대기 판본을 이어 남길 때가 있다. 저장 함수는 한 번에 문구마다 한 판본만 받는다.
  const first: Save[] = [], second: Save[] = []
  for (const chosen of input.items as { id?: unknown; baseVersion?: unknown }[]) {
    const id = asId(chosen?.id), base = asInteger(chosen?.baseVersion, 0, 'INVALID_VERSION'), stored = latest.get(id)
    const form = forms[copyKindOf(id)], fallback = form.fallbacks.get(id)
    if ((stored?.version ?? 0) !== base) throw new HttpError(409, 'COPY_CHANGED')
    if (!stored && !fallback) throw new HttpError(404, 'NOT_FOUND')
    const item = form.full(fallback, stored?.content)
    if (change === 'remove') {
      if (!item.deleted) first.push(removed(form, id, base, stored?.content))
      continue
    }
    if (change === 'off' || change === 'on') {
      if (change === 'off') keepsName(item)
      const [one, two] = switchedVersions(stored, approved.get(id), change === 'on', fallback, form)
      if (one) first.push({ id, base, ...one })
      if (two) second.push({ id, base: base + 1, ...two })
      continue
    }
    if (stored?.status !== 'pending') continue
    first.push({ id, base, status: 'approved', content: form.stored(item, fallback) })
  }
  if (first.length) {
    const client = await db().connect()
    try {
      await client.query('BEGIN')
      await saveRows(actor, change === 'remove' ? 'operator' : 'approve', first, client)
      if (second.length) await saveRows(actor, 'approve', second, client)
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally { client.release() }
  }
  return { changed: first.length }
}

/** JSON이나 CSV의 문구를 올린다. 한 줄이라도 틀리면 아무것도 저장하지 않는다. */
export async function importCopy(actor: string, bytes: Buffer, format: string, kind: CopyKind): Promise<ImportResult | { errors: RowError[] }> {
  const form = forms[kind]
  let rows: UploadRow[]
  try { rows = parseUpload(bytes.toString('utf8'), format, form.fromCsv) } catch (error) {
    return { errors: [{ row: 0, id: '', messages: [(error as Error).message] }] }
  }
  if (!rows.length) return { errors: [{ row: 0, id: '', messages: ['올릴 문구가 없다'] }] }
  if (rows.length > limits.rows) return { errors: [{ row: 0, id: '', messages: [`한 번에 ${limits.rows}개까지 올린다. 이 파일은 ${rows.length}개다`] }] }
  const [latest] = await Promise.all([latestVersions(), ownPlaces()])
  const errors: RowError[] = [], saves: Save[] = [], seen = new Set<string>()
  let added = 0, unchanged = 0
  for (const [index, row] of rows.entries()) {
    const given = typeof row.id === 'string' ? row.id.trim() : row.id === undefined || row.id === null ? '' : null
    const id = given === '' ? freshId(kind) : given
    const fail = (messages: string[]) => errors.push({ row: index + 1, id: String(given ?? '').slice(0, 64), messages })
    if (id === null || !knownId(id) || copyKindOf(id) !== kind) { fail([`번호는 ${form.prefix} 로 시작하는 영문 소문자·숫자·-_. 로 적는다`]); continue }
    if (seen.has(id)) { fail(['파일 안에 같은 번호가 두 번 있다']); continue }
    seen.add(id)
    const fallback = form.fallbacks.get(id), stored = latest.get(id)
    const { item, errors: wrong } = form.apply(form.full(fallback, stored?.content), row, fallback)
    const status = row.status === undefined || row.status === null || row.status === '' ? undefined
      : row.status === 'approved' || row.status === '승인' ? 'approved' : row.status === 'pending' || row.status === '대기' ? 'pending' : null
    if (status === null) wrong.push('승인 상태는 approved 나 pending 이다')
    if (wrong.length) { fail(wrong); continue }
    const content = form.stored(item, fallback)
    const before = stored ?? (fallback ? { version: 0, status: 'approved' as Status, content: form.stored(form.full(fallback), fallback) } : undefined)
    if (before && canonical(before.content) === canonical(content) && (status === undefined || status === before.status)) { unchanged++; continue }
    if (!before) added++
    saves.push({ id, base: before?.version ?? 0, status: status ?? 'pending', content })
  }
  if (errors.length) return { errors: errors.slice(0, 50) }
  if (saves.length) await saveRows(actor, 'upload', saves)
  return { added, changed: saves.length - added, unchanged }
}

export async function copyHistory(id: string): Promise<CopyVersion[]> {
  asId(id)
  const { rows } = await db().query<{ version: number; status: Status; origin: CopyVersion['origin']; content: Content; createdAt: Date; actorName: string | null }>(
    `SELECT version, status, origin, content, created_at AS "createdAt", account_name(actor) AS "actorName"
     FROM argos_copy_versions WHERE item_id = $1 ORDER BY version DESC LIMIT 100`, [id])
  const form = forms[copyKindOf(id)]
  return rows.map(({ content, createdAt, ...row }) => ({ ...row, createdAt: createdAt.toISOString(), item: form.full(form.fallbacks.get(id), content) }))
}

export async function restoreCopy(actor: string, input: Record<string, unknown>) {
  const id = asId(input.id), version = asInteger(input.version, 1, 'INVALID_VERSION'), base = asInteger(input.baseVersion, 1, 'INVALID_VERSION')
  const { rows: [old] } = await db().query<{ content: Content; status: Status }>(
    'SELECT content, status FROM argos_copy_versions WHERE item_id = $1 AND version = $2', [id, version])
  if (!old) throw new HttpError(404, 'NOT_FOUND')
  const [saved] = await saveRows(actor, 'restore', [{ id, base, status: old.status, content: old.content }])
  return saved
}

export async function exportCopy(format: string, kind: CopyKind) {
  if (format !== 'json' && format !== 'csv') throw new HttpError(400, 'INVALID_FORMAT')
  const form = forms[kind]
  // 새로 더했다가 지운 문구는 목록처럼 내려받는 파일에도 없다.
  const rows = listed(await latestVersions(), kind).filter(row => row.isDefault || !row.item.deleted).map(row => form.row(row.id, row.item, row.status))
  return format === 'csv' ? { body: form.csv(rows), type: 'text/csv; charset=utf-8' }
    : { body: JSON.stringify({ items: rows }, null, 1) + '\n', type: 'application/json; charset=utf-8' }
}

type Kept = { at: number; bytes: Buffer; tag: string }
// 관리 API와 공개 API가 다른 묶음으로 빌드돼도 같은 자리를 쓴다.
const shared = globalThis as typeof globalThis & { lqArgosCopy?: Kept }
const nothing = Buffer.from('{"v":1,"revision":0,"items":[],"talks":[]}')

/** 게임이 받는 파일. DB를 읽지 않고, 저장소도 1분에 한 번만 읽는다. */
export async function publishedCopy() {
  const now = Date.now()
  if (!shared.lqArgosCopy || now - shared.lqArgosCopy.at >= 60_000) {
    const bytes = await store().read(storedAt) ?? nothing
    shared.lqArgosCopy = { at: now, bytes, tag: '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '"' }
  }
  return shared.lqArgosCopy
}

export async function publishCopy(actor: string) {
  const files = store(), [approved, [release]] = await Promise.all([approvedVersions(), recentReleases(1)])
  const entries = approvedEntries(approved), based = release?.revision ?? 0, count = entries.items.length + entries.talks.length
  const { rows: [row] } = await db().query<{ outcome: string; release_revision: number }>(
    'SELECT * FROM record_argos_copy_release($1, $2, $3)', [actor, based, count])
  if (row.outcome === 'forbidden') throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
  if (row.outcome === 'conflict') throw new HttpError(409, 'COPY_CHANGED')
  if (row.outcome !== 'published') throw new Error('Unexpected release outcome')
  await files.replace(storedAt, Buffer.from(JSON.stringify({ v: 1, revision: row.release_revision, ...entries })), 'application/json')
  shared.lqArgosCopy = undefined
  return { revision: row.release_revision, items: count }
}
