// 정본: [장소 등록·수정](../../../PLACE-DATA-CANON.md#등록수정-정책)
import 'server-only'
import { HttpError, requireUuid } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { AffectedPlace, PlaceDetails, PlaceFeature } from './contract'
import { placeInput, reviewInput } from './place-input.server'


const errors: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  not_found: [404, 'NOT_FOUND'],
  invalid_target: [400, 'INVALID_PLACE_TARGET'],
  stale_place_version: [409, 'STALE_PLACE_VERSION'],
  state_changed: [409, 'STATE_CHANGED'],
  idempotency_conflict: [409, 'IDEMPOTENCY_CONFLICT'],
  reports_paused: [409, 'REPORTS_PAUSED'],
}

function writeStatus(outcome: string) {
  if (outcome === 'saved') return 201
  if (outcome === 'replay') return 200
  const error = errors[outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected place outcome')
}

export async function submitPlace(actor: string, key: string, input: Record<string, unknown>) {
  const { place, base, proposal, publishReason } = placeInput(input)
  try {
    const { rows: [row] } = await db().query<{ outcome: string; submission_id: string }>(
      'SELECT * FROM submit_place($1, $2, $3, $4, $5, $6)',
      [actor, key, place, base, JSON.stringify(proposal), publishReason],
    )
    return { status: writeStatus(row.outcome), submissionId: row.submission_id }
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'LQ001') writeStatus(error.message)
    throw error
  }
}

export async function reviewPlace(actor: string, id: string, key: string, input: Record<string, unknown>) {
  const { decision, reason } = reviewInput(input)
  const { rows: [row] } = await db().query<{ outcome: string }>(
    'SELECT review_place_submission($1, $2, $3, $4, $5) AS outcome', [actor, id, key, decision, reason],
  )
  return { status: writeStatus(row.outcome), state: decision }
}

const submissionFields = `
  submission_id AS "submissionId", place_id AS "placeId",
  base_version_id AS "baseVersionId", state, submitted_at AS "submittedAt",
  reviewed_at AS "reviewedAt", reason,
  published_version_id AS "publishedVersionId"`

export async function readPlaceSubmission(actor: string, id: string, operatorVerified: boolean) {
  const { rows: [row] } = await db().query(`
    SELECT ${submissionFields}, proposal FROM place_submissions
    WHERE submission_id = $2 AND (
      submitted_by = $1 OR ($3 AND EXISTS (
        SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'place_admin'
      ))
    )`, [actor, id, operatorVerified])
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  return row
}

interface SubmissionRow {
  submissionId: string; state: string; submittedAt: Date; reason: string | null
  operation: string; name: string | null
}

const submissionTitle = `proposal->>'operation' AS operation, coalesce(proposal#>>'{details,name}', (
  SELECT name FROM place_versions WHERE place_version_id = base_version_id)) AS name`

export async function pendingPlaceSubmissions() {
  const { rows } = await db().query<SubmissionRow>(`
    SELECT ${submissionFields}, ${submissionTitle} FROM place_submissions WHERE state = 'submitted'
    ORDER BY submitted_at DESC, submission_id DESC LIMIT 50`)
  return rows
}

export async function ownPlaceSubmissions(actor: string) {
  const { rows } = await db().query<SubmissionRow>(`
    SELECT ${submissionFields}, ${submissionTitle} FROM place_submissions WHERE submitted_by = $1
    ORDER BY submitted_at DESC, submission_id DESC LIMIT 20`, [actor])
  return rows
}

/** Reports waiting for review, oldest first so none is left behind the newer ones, and how many wait in all. */
export async function placeReportQueue() {
  const { rows } = await db().query<SubmissionRow & { total: number }>(`
    SELECT ${submissionFields}, ${submissionTitle}, count(*) OVER ()::integer AS total FROM place_submissions WHERE state = 'submitted'
    ORDER BY submitted_at, submission_id LIMIT 50`)
  return { rows, total: rows[0]?.total ?? 0 }
}

const placePage = 100

/**
 * Public and paused places for the operator list, by name, a hundred after the place `after`. `total` counts every place whose name
 * holds `search`, so no place falls off the list as their number grows. OPERATOR-SECURITY-CANON.md#운영-목록
 */
export async function findPlaces(search: string, after?: string) {
  const pattern = '%' + search.replace(/[\\%_]/gu, character => '\\' + character) + '%'
  const { rows: [found] } = await db().query<{ total: number; before: number; rows: { id: string; name: string; areaCode: string; paused: boolean }[] }>(`
    WITH matched AS (
      SELECT place.place_id AS id, version.name, version.area_code AS "areaCode", place.status = 'paused' AS paused
      FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
      WHERE place.status IN ('active', 'paused') AND version.name ILIKE $1),
    mark AS (
      SELECT version.name, place.place_id AS id FROM places place
      JOIN place_versions version ON version.place_version_id = place.current_public_version_id WHERE place.place_id = $2::uuid)
    SELECT (SELECT count(*)::integer FROM matched) AS total,
      (SELECT count(*)::integer FROM matched, mark WHERE (matched.name, matched.id) <= (mark.name, mark.id)) AS before,
      coalesce((SELECT json_agg(page ORDER BY page.name, page.id) FROM (
        SELECT matched.* FROM matched WHERE $2::uuid IS NULL OR (matched.name, matched.id) > (SELECT name, id FROM mark)
        ORDER BY matched.name, matched.id LIMIT $3) page), '[]') AS rows`, [pattern, after ?? null, placePage + 1])
  const rows = found.rows.slice(0, placePage)
  return { rows, total: found.total, before: found.before, next: found.rows.length > placePage ? rows[rows.length - 1].id : undefined }
}

export async function listPlaces(includePaused: boolean) {
  const { rows } = await db().query<{ id: string; name: string; areaCode: string; paused: boolean }>(`
    SELECT place.place_id AS id, version.name, version.area_code AS "areaCode", place.status = 'paused' AS paused
    FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
    WHERE place.status = 'active' OR ($1 AND place.status = 'paused')
    ORDER BY version.name, place.place_id LIMIT 200`, [includePaused])
  return rows
}

/** The current version as the publish target. With `from`, the form is filled from that earlier version of the same place. */
export async function editablePlace(id: string, includePaused: boolean, from?: string) {
  const statuses = includePaused ? ['active', 'paused'] : ['active']
  const current = await readPlace(id, statuses)
  const place = from ? { ...await readPlace(id, statuses, from), placeId: current.placeId, versionId: current.versionId } : current
  const { rows: [usage] } = await db().query<{ paused: boolean; missions: number }>(`
    SELECT status = 'paused' AS paused, (SELECT count(*)::int FROM quest_definitions definition
      WHERE definition.place_version_id = place.current_public_version_id) AS missions
    FROM places place WHERE place_id = $1`, [id])
  const details: PlaceDetails = { ...place, source: place.sources[0] ?? { provider: '', reuseScope: '' } }
  return { target: { placeId: place.placeId, baseVersionId: place.versionId }, details, ...usage }
}

/** Pausing and cancelling the place's open missions happen in one transaction. */
export async function changePlaceAvailability(actor: string, place: string, input: Record<string, unknown>) {
  const { paused, reason, stopActive = false } = input
  if (typeof paused !== 'boolean' || typeof reason !== 'string' || typeof stopActive !== 'boolean' || (stopActive && !paused)) throw new HttpError(400, 'INVALID_PLACE_REASON')
  const { rows: [row] } = await db().query<{ outcome: string; stopped: number }>(
    'SELECT * FROM set_place_availability($1, $2, $3, $4, $5)', [actor, place, paused, reason, stopActive],
  )
  if (row.outcome === 'invalid') throw new HttpError(400, 'INVALID_PLACE_REASON')
  if (row.outcome !== 'changed' && row.outcome !== 'unchanged') writeStatus(row.outcome)
  return { paused, stopped: row.stopped }
}

/** Open courses and open missions for each place, so the operator sees what a pause would touch. */
export async function affectedPlaces(changes: { placeId: string; name: string; change: AffectedPlace['change'] }[]) {
  const { rows } = await db().query<Omit<AffectedPlace, 'name' | 'change'>>(
    `SELECT place.place_id AS "placeId", place.current_public_version_id AS "versionId", place.status = 'paused' AS paused,
       ARRAY(SELECT DISTINCT coalesce(draft.title, program.name) FROM course_runs course JOIN programs program USING (program_id)
         LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
         JOIN course_slots slot USING (run_id) JOIN quest_definitions definition USING (definition_id)
         WHERE definition.place_id = place.place_id AND course.paused_at IS NULL ORDER BY 1) AS courses,
       (SELECT count(*)::int FROM quest_issues issue JOIN quest_definitions definition USING (definition_id)
         WHERE definition.place_id = place.place_id AND issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= statement_timestamp()) AS open
     FROM places place WHERE place.place_id = ANY($1::uuid[]) AND place.status IN ('active', 'paused')`, [changes.map(change => change.placeId)])
  return rows.flatMap(row => {
    const change = changes.find(entry => entry.placeId === row.placeId)
    return change ? [{ ...row, name: change.name, change: change.change }] : []
  })
}

/** Pauses up to 50 places with one reason. Any place already changed since the operator looked stops the whole request. */
export async function pausePlaces(actor: string, input: Record<string, unknown>) {
  const { places, reason, stopActive = false } = input
  if (!Array.isArray(places) || places.length < 1 || places.length > 50 || typeof reason !== 'string' || !reason.trim() ||
    reason.length > 500 || typeof stopActive !== 'boolean') throw new HttpError(400, 'INVALID_PLACE_REASON')
  const ids: string[] = [], versions: string[] = []
  for (const place of places) {
    if (!place || typeof place !== 'object' || typeof place.placeId !== 'string' || typeof place.versionId !== 'string') throw new HttpError(400, 'INVALID_PLACE_REASON')
    ids.push(requireUuid(place.placeId))
    versions.push(requireUuid(place.versionId))
  }
  const { rows: [{ result }] } = await db().query<{ result: { outcome: string; places: unknown } }>(
    'SELECT pause_places($1, $2, $3, $4, $5) AS result', [actor, ids, versions, reason.trim(), stopActive])
  if (result.outcome === 'done') return { status: 200, body: { places: result.places } }
  if (result.outcome === 'stale_place_version') return { status: 409, body: { code: 'STALE_PLACE_VERSION', places: result.places } }
  if (result.outcome === 'invalid') throw new HttpError(400, 'INVALID_PLACE_REASON')
  writeStatus(result.outcome)
  throw new Error('Unexpected batch outcome')
}

interface PublishedPlace extends Omit<PlaceDetails, 'source'> {
  placeId: string; versionId: string; versionNo: number; sources: PlaceDetails['source'][]
}

export function publicPlace(id: string) {
  return readPlace(id, ['active'])
}

async function readPlace(id: string, statuses: string[], versionId?: string) {
  const { rows: [row] } = await db().query<PublishedPlace>(`
    SELECT place.place_id AS "placeId", version.place_version_id AS "versionId",
      version.version_no AS "versionNo", version.name, version.kind, version.area_code AS "areaCode",
      version.address, version.published_at AS "publishedAt",
      ARRAY(SELECT jsonb_build_object('id', entrance_id, 'label', label, 'latitude', latitude,
                                     'longitude', longitude, 'verifiedAt', verified_at)
        FROM place_entrance_versions WHERE place_version_id = version.place_version_id ORDER BY entrance_id) AS entrances,
      ARRAY(SELECT jsonb_build_object('id', observation.item_id, 'name', coalesce(observation.item_name, item.name),
                                     'priceKrw', value_krw, 'unit', unit, 'observedAt', observed_at,
                                     'validUntil', valid_until, 'sourceId', source_id)
        FROM place_observations observation JOIN place_items item USING (place_id, item_id)
        WHERE place_version_id = version.place_version_id ORDER BY observation_id) AS items,
      ARRAY(SELECT jsonb_build_object('id', source_id, 'provider', provider, 'reuseScope', reuse_scope,
                                     'url', url, 'externalId', external_id, 'acquiredAt', acquired_at)
        FROM place_sources src WHERE EXISTS (SELECT 1 FROM place_version_sources link
          WHERE link.place_version_id = version.place_version_id AND link.source_id = src.source_id)
        ORDER BY source_id) AS sources
    FROM places place JOIN place_versions version ON version.place_id = place.place_id
      AND version.place_version_id = coalesce($3::uuid, place.current_public_version_id)
    WHERE place.status = ANY($2::text[]) AND place.place_id = $1`, [id, statuses, versionId ?? null])
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  return row
}

export interface PlaceVersionRow {
  id: string
  versionNo: number
  current: boolean
  name: string
  kind: string
  areaCode: string
  address: string
  publishedAt: string
  entrances: string[]
  items: string[]
  reason: string | null
  reviewerId: string | null
  reviewerName: string | null
  changed: string[]
}

const compared: [keyof Omit<PlaceVersionRow, 'changed'>, string][] = [
  ['name', '이름'], ['kind', '종류'], ['areaCode', '지역'], ['address', '주소'], ['entrances', '입구'], ['items', '상품 가격'],
]

/** The place's public versions, newest first, with who published each, the reason and what changed from the one before. */
export async function placeHistory(id: string) {
  const { rows } = await db().query<Omit<PlaceVersionRow, 'changed'>>(`
    SELECT version.place_version_id AS id, version.version_no AS "versionNo", version.place_version_id = place.current_public_version_id AS current,
      version.name, version.kind, version.area_code AS "areaCode", version.address, version.published_at AS "publishedAt",
      ARRAY(SELECT label || ' ' || round(latitude::numeric, 6) || ', ' || round(longitude::numeric, 6)
        FROM place_entrance_versions WHERE place_version_id = version.place_version_id ORDER BY entrance_id) AS entrances,
      ARRAY(SELECT coalesce(observation.item_name, item.name) || ' ' || observation.value_krw || '원'
        FROM place_observations observation JOIN place_items item USING (place_id, item_id)
        WHERE observation.place_version_id = version.place_version_id ORDER BY observation.observation_id) AS items,
      report.reason, report.reviewed_by AS "reviewerId",
      (SELECT nickname FROM account_credentials WHERE account_id = report.reviewed_by) AS "reviewerName"
    FROM place_versions version JOIN places place USING (place_id)
    LEFT JOIN place_submissions report ON report.published_version_id = version.place_version_id
    WHERE version.place_id = $1 ORDER BY version.version_no DESC LIMIT 50`, [id])
  return rows.map((row, index): PlaceVersionRow => {
    const before = rows[index + 1]
    return { ...row, changed: before ? compared.filter(([field]) =>
      JSON.stringify(row[field]) !== JSON.stringify(before[field])).map(([, label]) => label) : [] }
  })
}

/** The place's features, checked ones first. [장소 특징](../../../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) */
export async function placeFeatures(placeId: string) {
  const { rows } = await db().query<PlaceFeature>(
    `SELECT feature_id AS id, kind, value, source, status, checked_at AS "checkedAt", check_note AS "checkNote", revision,
       (SELECT nickname FROM account_credentials WHERE account_id = checked_by) AS "checkedBy"
     FROM place_features WHERE place_id = $1 ORDER BY status = 'field_check' DESC, kind, value LIMIT 100`, [placeId])
  return rows
}

const featureErrors: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_FEATURE'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'FEATURE_CHANGED'],
}

function featureOutcome(outcome: string, done: string[]) {
  if (done.includes(outcome)) return { outcome }
  const error = featureErrors[outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected feature outcome')
}

export async function checkFeature(actor: string, place: string, feature: string, input: Record<string, unknown>) {
  const { revision, note } = input
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || typeof note !== 'string' || !note.trim() || note.length > 500) {
    throw new HttpError(400, 'INVALID_FEATURE')
  }
  const { rows: [owned] } = await db().query('SELECT 1 FROM place_features WHERE feature_id = $1 AND place_id = $2', [feature, place])
  if (!owned) throw new HttpError(404, 'NOT_FOUND')
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT check_place_feature($1, $2, $3, $4) AS outcome', [actor, feature, revision, note.trim()])
  return featureOutcome(row.outcome, ['checked', 'unchanged'])
}

export async function addFeature(actor: string, place: string, input: Record<string, unknown>) {
  const { kind, value, note } = input
  if (typeof kind !== 'string' || typeof value !== 'string' || typeof note !== 'string' || !value.trim() || value.length > 60 || !note.trim() || note.length > 500) {
    throw new HttpError(400, 'INVALID_FEATURE')
  }
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT add_place_feature($1, $2, $3, $4, $5) AS outcome', [actor, place, kind, value.trim(), note.trim()])
  return featureOutcome(row.outcome, ['added', 'exists'])
}
