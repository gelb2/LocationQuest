// 정본: [현장 확인](../../../SOURCE-PIPELINE-CANON.md#현장-확인)
import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { evidenceStore } from '@/shared/server/evidence-store.mjs'
import { maxEvidenceBytes, putEvidence, readBoundedBody, readPreview, removeEvidence, removePreview } from '@/shared/server/object-storage'
import { db } from '@/shared/server/postgres'
import type { CheckBoard, CheckCourse, CheckPlace, SourceDifference } from './contract'

/** The photo inspection's preview maker. The app route hands it over, because one feature does not import another. */
export type PreparePreview = (file: Buffer) => Promise<{ result: string; preview?: Buffer; blank?: boolean }>

const waiting = ['unverified', 'location_matched', 'second_source']
const pageSize = 50

const refusals: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_FEATURE_CHECK'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'FEATURE_CHANGED'],
  decided: [409, 'FEATURE_DECIDED'],
  exists: [409, 'FEATURE_EXISTS'],
  no_shot_point: [409, 'NO_SHOT_POINT'],
  inaccurate: [409, 'LOCATION_INACCURATE'],
  too_far: [409, 'TOO_FAR'],
}

async function readForm(request: Request) {
  const type = request.headers.get('content-type') ?? ''
  if (!type.toLowerCase().startsWith('multipart/form-data')) throw new HttpError(400, 'INVALID_FEATURE_CHECK')
  const body = await readBoundedBody(request, maxEvidenceBytes + 16_384)
  try {
    return await new Response(new Uint8Array(body), { headers: { 'content-type': type } }).formData()
  } catch {
    throw new HttpError(400, 'INVALID_FEATURE_CHECK')
  }
}

const text = (form: FormData, name: string) => {
  const value = form.get(name)
  return typeof value === 'string' ? value : ''
}

/** Where the phone stood when the photo was taken. Only the distance to the photo point is kept. */
function readLocation(form: FormData) {
  const [latitude, longitude, accuracy] = ['latitude', 'longitude', 'accuracy'].map(name => text(form, name).trim() ? Number(text(form, name)) : NaN)
  if (![latitude, longitude, accuracy].every(Number.isFinite)) throw new HttpError(400, 'LOCATION_REQUIRED')
  return [latitude, longitude, accuracy]
}

/** Stores the photo and its preview the way participant photos are stored, before the database decides. */
async function storePhoto(form: FormData, prepare: PreparePreview) {
  const file = form.get('photo')
  if (!(file instanceof Blob) || !file.size) throw new HttpError(400, 'PHOTO_REQUIRED')
  if (file.size > maxEvidenceBytes) throw new HttpError(413, 'BODY_TOO_LARGE')
  const bytes = Buffer.from(await file.arrayBuffer())
  const { result, preview, blank } = await prepare(bytes)
  if (result !== 'ready' || !preview) throw new HttpError(415, 'UNSUPPORTED_MEDIA')
  if (blank) throw new HttpError(422, 'BLANK_PHOTO')
  const key = randomUUID(), previewVersion = createHash('sha256').update(preview).digest('hex')
  await putEvidence(key, bytes)
  const saved = await evidenceStore()?.create(`previews/${key}.${previewVersion}`, preview, 'image/jpeg')
  if (!saved) {
    await removeEvidence(key)
    throw new Error('Preview not stored')
  }
  return { key, sha256: createHash('sha256').update(bytes).digest(), bytes: bytes.length, previewVersion,
    remove: () => Promise.all([removeEvidence(key), removePreview(key, previewVersion)]).catch(() => undefined) }
}

type Decision = { outcome: string; id: string | null; distanceM: number | null }

/** The database's answer: the outcome with the new row's ID and the distance, or a refusal, after which the photo is removed. */
async function decide(photo: Awaited<ReturnType<typeof storePhoto>>, done: string[], query: () => Promise<Decision>) {
  let row: Decision
  try {
    row = await query()
  } catch (error) {
    await photo.remove()
    throw error
  }
  if (done.includes(row.outcome)) return { status: 200, body: row as object }
  await photo.remove()
  const refusal = refusals[row.outcome]
  if (!refusal) throw new Error('Unexpected feature check outcome')
  return { status: refusal[0], body: { code: refusal[1], ...row.distanceM === null ? {} : { distanceM: row.distanceM } } }
}

/** One field check of a feature waiting for it: confirmed, mismatch with the value seen, or absent. */
export async function recordFieldCheck(actor: string, place: string, feature: string, request: Request, prepare: PreparePreview) {
  const form = await readForm(request)
  const outcome = text(form, 'outcome'), revision = Number(text(form, 'revision')), note = text(form, 'note').trim(), seen = text(form, 'seen').trim()
  if (!['confirmed', 'mismatch', 'absent'].includes(outcome) || !Number.isSafeInteger(revision) || note.length > 500 || seen.length > 60 ||
    (outcome !== 'confirmed' && !note) || (outcome === 'mismatch') !== Boolean(seen)) throw new HttpError(400, 'INVALID_FEATURE_CHECK')
  const location = readLocation(form)
  const photo = await storePhoto(form, prepare)
  return decide(photo, ['confirmed', 'mismatch', 'absent'], async () => (await db().query<Decision>(
    `SELECT outcome, check_id AS id, round(distance_m)::integer AS "distanceM"
     FROM record_feature_check($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [actor, place, feature, revision, outcome, note || null, seen || null, photo.key, photo.sha256, photo.bytes, photo.previewVersion, ...location])).rows[0])
}

/** A feature seen on site that no file listed, checked with the same photo rules. */
export async function addFeatureOnSite(actor: string, place: string, request: Request, prepare: PreparePreview) {
  const form = await readForm(request)
  const kind = text(form, 'kind'), value = text(form, 'value').trim(), note = text(form, 'note').trim()
  if (!['facility', 'stream', 'stop_number'].includes(kind) || !value || value.length > 60 || note.length > 500) throw new HttpError(400, 'INVALID_FEATURE_CHECK')
  const location = readLocation(form)
  const photo = await storePhoto(form, prepare)
  return decide(photo, ['added'], async () => (await db().query<Decision>(
    `SELECT outcome, feature_id AS id, round(distance_m)::integer AS "distanceM"
     FROM add_feature_on_site($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [actor, place, kind, value, note || null, photo.key, photo.sha256, photo.bytes, photo.previewVersion, ...location])).rows[0])
}

/** The preview of a check photo, for place administrators. `small` is for lists. */
export async function checkPhoto(checkId: string, small: boolean) {
  const { rows: [row] } = await db().query<{ key: string; version: string }>(
    'SELECT photo_key AS key, preview_version AS version FROM place_feature_checks WHERE check_id = $1', [checkId])
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  const preview = await readPreview(row.key, row.version)
  if (!small) return preview
  const { default: sharp } = await import('sharp')
  return sharp(preview).resize({ width: 360, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()
}

const featureColumns = `jsonb_build_object('id', f.feature_id, 'kind', f.kind, 'value', f.value, 'status', f.status, 'revision', f.revision,
  'checkedAt', f.checked_at, 'checkedBy', coalesce((SELECT nickname FROM account_credentials WHERE account_id = f.checked_by), f.checked_by::text),
  'checkNote', f.check_note,
  'sources', ARRAY(SELECT jsonb_build_object('dataset', dataset, 'title', title, 'record', record, 'sha256', sha256)
    FROM place_feature_sources WHERE feature_id = f.feature_id ORDER BY position),
  'check', (SELECT jsonb_build_object('id', c.check_id, 'outcome', c.outcome, 'note', c.note, 'seen', c.seen, 'distanceM', round(c.distance_m),
      'sha256', encode(c.photo_sha256, 'hex'), 'at', c.checked_at, 'by', coalesce(n.nickname, c.checked_by::text))
    FROM place_feature_checks c LEFT JOIN account_credentials n ON n.account_id = c.checked_by
    WHERE c.feature_id = f.feature_id ORDER BY c.checked_at DESC, c.check_id LIMIT 1),
  'recheck', (SELECT jsonb_build_object('change', r.change, 'dataDate', to_char(s.data_date, 'YYYY-MM-DD'), 'title', s.title, 'at', r.decided_at)
    FROM place_feature_rechecks r JOIN source_snapshots s USING (snapshot_id)
    WHERE r.feature_id = f.feature_id AND f.status IN ('unverified', 'location_matched', 'second_source') ORDER BY r.decided_at DESC LIMIT 1))`

const placeColumns = `place.place_id AS id, version.name, version.address,
  ARRAY(SELECT jsonb_build_object('label', label, 'latitude', latitude, 'longitude', longitude) FROM place_entrance_versions
    WHERE place_version_id = version.place_version_id AND verified_at <= statement_timestamp() ORDER BY verified_at, entrance_id LIMIT 10) AS spots,
  ARRAY(SELECT ${featureColumns} FROM place_features f WHERE f.place_id = place.place_id
    ORDER BY array_position(ARRAY['second_source', 'location_matched', 'unverified', 'field_check', 'mismatch', 'absent'], f.status), f.kind, f.value LIMIT 100) AS features`

/** One public place with its photo points and features, for the place screen. */
export async function checkPlace(placeId: string) {
  const { rows: [row] } = await db().query<CheckPlace>(
    `SELECT ${placeColumns} FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE place.place_id = $1`, [placeId])
  return row
}

const openCourses = `SELECT DISTINCT course.run_id, coalesce(draft.title, program.name, '코스') AS title, definition.place_id
  FROM course_runs course JOIN programs program USING (program_id) LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
  JOIN course_slots slot USING (run_id) JOIN quest_definitions definition USING (definition_id)
  WHERE course.paused_at IS NULL`

/**
 * Open courses with how many of their places' features wait for a field check, were checked, or differ from the files, and the same for
 * public places in no open course. Courses with waiting features come first.
 */
export async function checkCourses() {
  const { rows } = await db().query<CheckCourse>(
    `WITH open_course AS (${openCourses}),
     feature AS (SELECT f.place_id, f.status FROM place_features f JOIN places p USING (place_id) WHERE p.status IN ('active', 'paused')),
     grouped AS (
       SELECT c.run_id::text AS id, c.title, f.status FROM open_course c JOIN feature f USING (place_id)
       UNION ALL
       SELECT 'none', NULL, f.status FROM feature f WHERE NOT EXISTS (SELECT 1 FROM open_course c WHERE c.place_id = f.place_id))
     SELECT id, title, count(*) FILTER (WHERE status = ANY ($1))::integer AS waiting,
       count(*) FILTER (WHERE status = 'field_check')::integer AS checked, count(*) FILTER (WHERE status IN ('mismatch', 'absent'))::integer AS differ
     FROM grouped GROUP BY id, title ORDER BY (count(*) FILTER (WHERE status = ANY ($1)) > 0) DESC, id = 'none', title, id`, [waiting])
  return rows
}

/** Features waiting for a field check, for the operator's first screen. */
export async function waitingFeatures() {
  const { rows: [row] } = await db().query<{ count: number }>(
    `SELECT count(*)::integer AS count FROM place_features f JOIN places p USING (place_id) WHERE p.status IN ('active', 'paused') AND f.status = ANY ($1)`, [waiting])
  return row.count
}

/** The places of one open course in course order, or public places with waiting features in no open course, 50 at a time by name. */
export async function checkBoard(actor: string, course: string, after?: string): Promise<CheckBoard> {
  if (course !== 'none') {
    const { rows: [head] } = await db().query<{ title: string }>(
      `SELECT coalesce(draft.title, program.name, '코스') AS title FROM course_runs course JOIN programs program USING (program_id)
       LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id WHERE course.run_id = $1 AND course.paused_at IS NULL`, [course])
    if (!head) throw new HttpError(404, 'NOT_FOUND')
    const { rows } = await db().query<CheckPlace>(
      `SELECT ${placeColumns} FROM course_check_places($2, $1) c JOIN places place USING (place_id)
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       WHERE place.status IN ('active', 'paused') ORDER BY c.slot_position LIMIT 100`, [course, actor])
    return { title: head.title, places: rows, total: rows.length, next: null }
  }
  const { rows } = await db().query<CheckPlace & { total: number }>(
    `WITH listed AS (
       SELECT place.place_id, version.name FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       WHERE place.status IN ('active', 'paused') AND EXISTS (SELECT 1 FROM place_features f WHERE f.place_id = place.place_id AND f.status = ANY ($1))
         AND NOT EXISTS (SELECT 1 FROM (${openCourses}) c WHERE c.place_id = place.place_id))
     SELECT ${placeColumns}, (SELECT count(*)::integer FROM listed) AS total
     FROM listed JOIN places place USING (place_id) JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE $2::uuid IS NULL OR (listed.name, listed.place_id) > (SELECT v.name, p.place_id FROM places p
       JOIN place_versions v ON v.place_version_id = p.current_public_version_id WHERE p.place_id = $2::uuid)
     ORDER BY listed.name, listed.place_id LIMIT $3`, [waiting, after ?? null, pageSize + 1])
  const places = rows.slice(0, pageSize).map(({ total: _, ...place }) => place)
  return { title: null, places, total: rows[0]?.total ?? 0, next: rows.length > pageSize ? places[places.length - 1].id : null }
}

/** Mismatched and absent features, the newest check first, 50 at a time. The files they came from are the source difference. */
export async function sourceDifferences(before?: string) {
  const { rows } = await db().query<SourceDifference & { total: number }>(
    `WITH listed AS (
       SELECT DISTINCT ON (f.feature_id) c.check_id, c.checked_at, f.feature_id, f.place_id
       FROM place_feature_checks c JOIN place_features f USING (feature_id)
       WHERE c.outcome IN ('mismatch', 'absent') AND f.status IN ('mismatch', 'absent') ORDER BY f.feature_id, c.checked_at DESC)
     SELECT place.place_id AS "placeId", version.name AS place, ${featureColumns} AS feature, (SELECT count(*)::integer FROM listed) AS total
     FROM listed JOIN place_features f USING (feature_id) JOIN places place ON place.place_id = listed.place_id
     JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE $1::uuid IS NULL OR (listed.checked_at, listed.check_id) < (SELECT checked_at, check_id FROM place_feature_checks WHERE check_id = $1::uuid)
     ORDER BY listed.checked_at DESC, listed.check_id DESC LIMIT $2`, [before ?? null, pageSize + 1])
  const items = rows.slice(0, pageSize).map(({ total: _, ...row }) => row)
  return { items, total: rows[0]?.total ?? 0, next: rows.length > pageSize ? items[items.length - 1].feature.check?.id ?? null : null }
}
