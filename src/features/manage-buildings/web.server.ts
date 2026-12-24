// 정본: 서울 건물 자동 제작기와 편집기. 설정 형식은 src/shared/buildings/contract.mjs, 저장 함수는 db/migrations/065_building_factory.sql.
import 'server-only'
import { gunzipSync } from 'node:zlib'
import { HttpError } from '@/shared/http/response'
import { checkSettings, isBuildingKey, normalizeSettings, type BuildingSettings } from '@/shared/buildings/contract.mjs'
import { editsOf, publishBuildings, rollbackBuildings, type BuildingFiles } from '@/shared/buildings/publish.mjs'
import { evidenceStore } from '@/shared/server/evidence-store.mjs'
import { db } from '@/shared/server/postgres'

export const city = 'seoul'
export const bodyLimit = 32 * 1024
const states = ['waiting', 'working', 'passed', 'deferred']

function files(): BuildingFiles {
  const store = evidenceStore()
  if (!store) throw new HttpError(503, 'STORE_UNAVAILABLE')
  return store as BuildingFiles
}

const failures: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_SETTINGS'],
  conflict: [409, 'BUILDING_CHANGED'],
  not_found: [404, 'NOT_FOUND'],
  unused_reason_required: [409, 'UNUSED_REASON_REQUIRED'],
  model_missing: [409, 'MODEL_MISSING'],
  reason_required: [400, 'REASON_REQUIRED'],
}

function fail(outcome: string): never {
  const known = failures[outcome]
  if (known) throw new HttpError(...known)
  throw new Error('Unexpected building outcome')
}

function asKey(value: unknown) {
  if (!isBuildingKey(value)) throw new HttpError(400, 'INVALID_KEY')
  return value
}

function asInt(value: unknown, min: number, max: number, code: string) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new HttpError(400, code)
  return value
}

const latestRevision = '(SELECT max(revision) FROM building_use WHERE city = l.city)'
/** The landmarks behind each number on the first screen: the same conditions the counts use. */
const countFilters: Record<string, string> = {
  autoLandmarks: `EXISTS (SELECT 1 FROM building_use u WHERE u.city = l.city AND u.building_key = ANY (l.building_keys) AND u.kind = 'auto' AND u.revision = ${latestRevision})`,
  emptyFaceLandmarks: `EXISTS (SELECT 1 FROM unnest(ARRAY['front', 'left', 'right', 'rear']) face WHERE NOT EXISTS (
      SELECT 1 FROM building_references r WHERE r.landmark_id = l.landmark_id AND r.state <> 'unused' AND face = ANY (r.faces)))`,
  unusedReferences: `EXISTS (SELECT 1 FROM building_references r WHERE r.landmark_id = l.landmark_id AND r.state = 'unused')`,
  fallbacks: `EXISTS (SELECT 1 FROM building_use u WHERE u.city = l.city AND u.building_key = ANY (l.building_keys) AND u.fallback IS NOT NULL AND u.revision = ${latestRevision})`,
}

/** Landmarks, 50 at a time, and (when `q` is set) buildings that have settings: `q` matches the name, the address, the id or a building key. */
export async function listBuildings(query: URLSearchParams) {
  const zone = query.get('zone') ?? '', state = query.get('state') ?? '', q = (query.get('q') ?? '').trim(), cursor = query.get('cursor') ?? '', count = query.get('count') ?? ''
  if (state && !states.includes(state)) throw new HttpError(400, 'INVALID_STATE')
  if (count && !Object.hasOwn(countFilters, count)) throw new HttpError(400, 'INVALID_COUNT')
  if (zone.length > 40 || q.length > 80 || cursor.length > 80) throw new HttpError(400, 'INVALID_QUERY')
  const like = '%' + q.replace(/[\\%_]/gu, '\\$&') + '%'
  const { rows } = await db().query(
    `SELECT l.landmark_id AS id, l.name, l.zone, l.kind, l.class, l.state, l.reason, l.building_keys AS "buildingKeys", l.latitude, l.longitude,
       (SELECT max(s.version) FROM building_settings s WHERE s.building_key = ANY (l.building_keys)) AS version
     FROM building_landmarks l
     WHERE l.city = $1 AND ($2 = '' OR l.zone = $2) AND ($3 = '' OR l.state = $3)
       AND ($4 = '' OR l.name ILIKE $5 OR l.landmark_id ILIKE $5 OR EXISTS (SELECT 1 FROM unnest(l.building_keys) k WHERE k ILIKE $5))
       AND ($6 = '' OR l.landmark_id > $6) AND ($7 = '' OR ${count ? countFilters[count] : 'true'})
     ORDER BY l.landmark_id LIMIT 51`,
    [city, zone, state, q, like, cursor, count])
  const items = rows.slice(0, 50)
  let buildings: unknown[] = []
  if (q && !cursor) {
    buildings = (await db().query(
      `SELECT DISTINCT ON (s.building_key) s.building_key AS key, s.version, s.identity ->> 'name' AS name, s.identity ->> 'address' AS address, s.identity ->> 'tile' AS tile
       FROM building_settings s
       WHERE s.city = $1 AND (s.building_key ILIKE $2 OR s.identity ->> 'name' ILIKE $2 OR s.identity ->> 'address' ILIKE $2)
         AND ($3 = '' OR s.identity ->> 'zone' = $3)
       ORDER BY s.building_key, s.version DESC LIMIT 50`, [city, like, zone])).rows
  }
  return { items, buildings, next: rows.length > 50 ? items[49].id : null }
}

/** First screen: counts and the zone table. The counts come from what the pipeline recorded, nothing is guessed. */
export async function buildingSummary() {
  const { rows: [counts] } = await db().query(
    `SELECT
       (SELECT count(*) FROM building_landmarks l WHERE l.city = $1 AND EXISTS (
          SELECT 1 FROM building_use u WHERE u.city = l.city AND u.building_key = ANY (l.building_keys) AND u.kind = 'auto'
            AND u.revision = (SELECT max(revision) FROM building_use WHERE city = l.city))) AS "autoLandmarks",
       (SELECT count(*) FROM building_landmarks l WHERE l.city = $1 AND EXISTS (
          SELECT 1 FROM unnest(ARRAY['front', 'left', 'right', 'rear']) face WHERE NOT EXISTS (
            SELECT 1 FROM building_references r WHERE r.landmark_id = l.landmark_id AND r.state <> 'unused' AND face = ANY (r.faces)))) AS "emptyFaceLandmarks",
       (SELECT count(*) FROM building_references WHERE state = 'unused') AS "unusedReferences",
       (SELECT count(*) FROM building_zone_results WHERE result = 'fail' AND check_id NOT LIKE 'B%') AS mismatched,
       (SELECT count(*) FROM building_use u WHERE u.city = $1 AND u.fallback IS NOT NULL
          AND u.revision = (SELECT max(revision) FROM building_use WHERE city = u.city)) AS fallbacks,
       (SELECT count(*) FROM building_zone_results WHERE result = 'fail' AND check_id LIKE 'B%') AS "belowGwangju",
       (SELECT max(revision) FROM building_releases WHERE city = $1) AS revision`, [city])
  const { rows: zones } = await db().query(
    `SELECT z.zone, z.stage, z.check_id AS "checkId", z.result, z.summary, z.recorded_at AS "recordedAt"
     FROM building_zone_results z
     WHERE z.run_id = (SELECT run_id FROM building_zone_results z2 WHERE z2.zone = z.zone ORDER BY z2.recorded_at DESC LIMIT 1)
     ORDER BY z.zone, z.stage, z.check_id`)
  const { rows: landmarks } = await db().query(
    'SELECT zone, state, count(*)::int AS count FROM building_landmarks WHERE city = $1 GROUP BY zone, state ORDER BY zone, state', [city])
  const missingStages = new Map<string, number[]>()
  for (const zone of new Set(zones.map(row => row.zone as string))) {
    const seen = new Set(zones.filter(row => row.zone === zone).map(row => row.stage as number))
    missingStages.set(zone, [1, 2, 3, 4, 5, 6, 7].filter(stage => !seen.has(stage)))
  }
  const { rows: sources } = await db().query(
    `SELECT source, layer, sum(rows_read)::text AS "rowsRead", sum(in_zone)::text AS "inZone", sum(values_adopted)::text AS adopted, sum(fallbacks)::text AS fallbacks
     FROM building_source_use u
     WHERE u.run_id = (SELECT run_id FROM building_source_use u2 WHERE u2.zone = u.zone ORDER BY u2.recorded_at DESC LIMIT 1)
     GROUP BY source, layer ORDER BY source, layer`)
  return { counts, zones, landmarks, sources, missingStages: Object.fromEntries(missingStages) }
}

/** One building: versions, the landmark it belongs to, its references, searches, comparisons and the latest recorded use. `tile` adds the automatic settings. */
export async function buildingItem(key: string, tile: string | null) {
  asKey(key)
  const q = db().query.bind(db())
  const { rows: versions } = await q(
    `SELECT version, origin, settings, identity, landmark_id AS "landmarkId", account_name(actor) AS "actorName", agent_call AS "agentCall", note, created_at AS "createdAt"
     FROM building_settings WHERE building_key = $1 ORDER BY version DESC LIMIT 100`, [key])
  const { rows: [landmark] } = await q(
    `SELECT landmark_id AS id, name, zone, kind, class, state, reason, identity, listed_from AS "listedFrom", latitude, longitude FROM building_landmarks
     WHERE $1 = ANY (building_keys) ORDER BY landmark_id LIMIT 1`, [key])
  const id = landmark?.id ?? versions[0]?.landmarkId ?? null
  const references = id ? (await q(
    `SELECT reference_id AS id, step, faces, url, source_file AS "sourceFile", title, credit, taken_on AS "takenOn", found_on AS "foundOn", old_look AS "oldLook",
       camera, photo_key AS "photoKey", state, unused_reason AS "unusedReason"
     FROM building_references WHERE landmark_id = $1 ORDER BY step, found_on, reference_id`, [id])).rows : []
  const searches = id ? (await q(
    'SELECT face, round, step, queries, result, searched_at AS "searchedAt" FROM building_searches WHERE landmark_id = $1 ORDER BY face, round, step', [id])).rows : []
  const comparisons = id ? (await q(
    `SELECT comparison_id AS id, against, reference_id AS "referenceId", image_key AS "imageKey", camera, settings_hash AS "settingsHash", verdict, items, created_at AS "createdAt"
     FROM building_comparisons WHERE landmark_id = $1 ORDER BY created_at DESC LIMIT 50`, [id])).rows : []
  const { rows: [use] } = await q(
    `SELECT revision, kind, model, fallback, checks, recorded_at AS "recordedAt" FROM building_use
     WHERE city = $1 AND building_key = $2 ORDER BY revision DESC LIMIT 1`, [city, key])
  let auto: BuildingSettings | null = null
  let facts: unknown = null
  if (tile !== null) {
    if (!/^-?[0-9]+_-?[0-9]+$/u.test(tile)) throw new HttpError(400, 'INVALID_TILE')
    const { rows: [release] } = await q('SELECT manifest FROM building_releases WHERE city = $1 ORDER BY revision DESC LIMIT 1', [city])
    const hash = release?.manifest?.auto?.[tile]
    const bytes = hash ? await files().read(`buildings/${city}/auto/${tile}-${hash}.json.gz`) : undefined
    if (bytes) auto = (JSON.parse(gunzipSync(bytes).toString('utf8')).buildings?.[key] as BuildingSettings | undefined) ?? null
    // The published audit file of the tile (the sources table and the verification of each building, design 1.15) holds the comparison table.
    const auditHash = release?.manifest?.audit?.[tile]
    const audit = auditHash ? await files().read(`buildings/${city}/audit/${tile}-${auditHash}.json.gz`) : undefined
    if (audit) facts = JSON.parse(gunzipSync(audit).toString('utf8')).buildings?.[key] ?? null
  }
  return { key, versions, landmark: landmark ?? null, references, searches, comparisons, use: use ?? null, auto, facts }
}

export async function saveSettings(actor: string, input: Record<string, unknown>) {
  const key = asKey(input.key)
  const base = asInt(input.baseVersion, 0, 2_147_483_647, 'INVALID_VERSION')
  const result = checkSettings(input.settings)
  if (!result.ok) throw Object.assign(new HttpError(400, 'INVALID_SETTINGS'), { details: result.errors.slice(0, 20) })
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) || null : null
  if (input.note !== undefined && input.note !== null && typeof input.note !== 'string') throw new HttpError(400, 'INVALID_NOTE')
  let identity = input.identity === undefined || input.identity === null ? null : input.identity
  if (identity !== null && (typeof identity !== 'object' || Array.isArray(identity) || JSON.stringify(identity).length > 2000)) throw new HttpError(400, 'INVALID_IDENTITY')
  // A building with no version yet takes the identity the client sent or, for a landmark's building, the landmark's own.
  const { rows: [known] } = await db().query<{ saved: boolean; identity: object | null }>(
    `SELECT EXISTS (SELECT 1 FROM building_settings WHERE building_key = $1) AS saved,
       (SELECT identity FROM building_landmarks WHERE $1 = ANY (building_keys) ORDER BY landmark_id LIMIT 1) AS identity`, [key])
  if (!known.saved && identity === null) identity = known.identity
  if (!known.saved && identity === null) throw new HttpError(400, 'IDENTITY_REQUIRED')
  const { rows: [row] } = await db().query<{ outcome: string; saved_version: number | null }>(
    'SELECT outcome, saved_version FROM save_building_settings($1, $2, $3, $4::jsonb, $5, NULL, NULL, $6, $7::jsonb)',
    [actor, key, base, JSON.stringify(normalizeSettings(input.settings as BuildingSettings)), 'operator', note, identity && JSON.stringify(identity)])
  if (row.outcome === 'saved') return { version: row.saved_version }
  fail(row.outcome)
}

export async function restoreSettings(actor: string, input: Record<string, unknown>) {
  const key = asKey(input.key)
  const version = asInt(input.version, 1, 2_147_483_647, 'INVALID_VERSION')
  const { rows: [row] } = await db().query<{ outcome: string; saved_version: number | null }>(
    'SELECT outcome, saved_version FROM restore_building_settings($1, $2, $3)', [actor, key, version])
  if (row.outcome === 'saved') return { version: row.saved_version }
  fail(row.outcome)
}

/** Why a tile could not be published (publish.mjs). Each has its own sentence in ui/building-request.ts. */
const blocked = ['AUTO_MISSING', 'MERGED_INVALID', 'TILE_TOO_LARGE']
const tileName = /^-?[0-9]+_-?[0-9]+$/u

export async function publish(actor: string, input: Record<string, unknown>) {
  const tiles = new Set<string>()
  if (input.tiles !== undefined) {
    if (!Array.isArray(input.tiles) || input.tiles.length > 50 || !input.tiles.every(tile => typeof tile === 'string' && tileName.test(tile))) throw new HttpError(400, 'INVALID_TILES')
    for (const tile of input.tiles) tiles.add(tile)
  }
  if (input.keys !== undefined) {
    if (!Array.isArray(input.keys) || input.keys.length < 1 || input.keys.length > 200 || !input.keys.every(isBuildingKey)) throw new HttpError(400, 'INVALID_KEY')
    const { rows } = await db().query<{ building_key: string; tile: string | null }>(
      `SELECT DISTINCT ON (building_key) building_key, identity ->> 'tile' AS tile FROM building_settings
       WHERE building_key = ANY ($1::text[]) ORDER BY building_key, version DESC`, [input.keys])
    if (rows.length !== new Set(input.keys).size) throw new HttpError(404, 'NOT_FOUND')
    for (const row of rows) {
      if (!row.tile || !tileName.test(row.tile)) throw new HttpError(400, 'TILE_UNKNOWN')
      tiles.add(row.tile)
    }
  }
  if (!tiles.size) throw new HttpError(400, 'INVALID_TILES')
  try {
    const done = await publishBuildings({ db: db(), store: files(), city, actor, origin: 'operator', tiles: [...tiles] })
    return { revision: done.revision }
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === 'RELEASE_CHANGED') throw new HttpError(409, 'RELEASE_CHANGED')
    if (code === 'forbidden') throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    if (code && blocked.includes(code)) throw new HttpError(409, code)
    throw error
  }
}

export async function rollback(actor: string, input: Record<string, unknown>) {
  const revision = asInt(input.revision, 1, 2_147_483_647, 'INVALID_REVISION')
  try {
    const done = await rollbackBuildings({ db: db(), store: files(), city, actor, revision })
    return { revision: done.revision }
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === 'not_found') throw new HttpError(404, 'NOT_FOUND')
    if (code === 'RELEASE_CHANGED') throw new HttpError(409, 'RELEASE_CHANGED')
    if (code === 'forbidden') throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    throw error
  }
}

/** Camera of a reference photo, or the reason it goes unused, or its use. */
export async function changeReference(actor: string, input: Record<string, unknown>) {
  const id = typeof input.referenceId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(input.referenceId) ? input.referenceId.toLowerCase() : null
  if (!id) throw new HttpError(400, 'INVALID_ID')
  let sql: string, params: unknown[]
  if (input.camera !== undefined) {
    const camera = input.camera as Record<string, unknown> | null
    if (!camera || typeof camera !== 'object' || Array.isArray(camera) || JSON.stringify(camera).length > 2000) throw new HttpError(400, 'INVALID_CAMERA')
    ;[sql, params] = ['SELECT set_reference_camera($1, $2, $3::jsonb) AS outcome', [actor, id, JSON.stringify(camera)]]
  } else if (typeof input.unusedReason === 'string') {
    ;[sql, params] = ['SELECT mark_reference_unused($1, $2, $3) AS outcome', [actor, id, input.unusedReason]]
  } else if (input.used === true) {
    ;[sql, params] = ['SELECT mark_reference_used($1, $2) AS outcome', [actor, id]]
  } else {
    throw new HttpError(400, 'INVALID_REQUEST')
  }
  const { rows: [row] } = await db().query<{ outcome: string }>(sql, params)
  if (row.outcome === 'changed') return { outcome: 'changed' }
  fail(row.outcome)
}

/** Private pictures: a reference photo or a comparison image, only when the id is one the database knows. */
export async function privatePicture(kind: 'photo' | 'compare', id: string) {
  const { rows: [row] } = await db().query(
    kind === 'photo' ? 'SELECT 1 AS found FROM building_references WHERE photo_key = $1' : 'SELECT 1 AS found FROM building_comparisons WHERE image_key = $1', [id])
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  const bytes = await files().read(`buildings/${city}/${kind}/${id}`)
  if (!bytes) throw new HttpError(404, 'NOT_FOUND')
  const type = bytes.subarray(0, 2).equals(Buffer.from([0xff, 0xd8])) ? 'image/jpeg'
    : bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'image/png'
    : bytes.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : null
  if (!type) throw new HttpError(404, 'NOT_FOUND')
  return { bytes, type }
}

/** Published files for visitors: `current`, `edits`, `tiles/<tile>-<hash>`, `edits/<tile>-<hash>`, `models/<hash>`. No database. */
export async function publishedFile(cityName: string, parts: string[]) {
  if (cityName !== city) return undefined
  const path = parts.join('/')
  let stored: string, hashed = true
  if (path === 'current' || path === 'edits') { stored = 'current.json'; hashed = false }
  else if (/^(?:tiles|edits)\/-?[0-9]+_-?[0-9]+-[0-9a-f]{12}$/u.test(path) || /^models\/[0-9a-f]{12}$/u.test(path)) stored = path + '.json.gz'
  else return undefined
  const store = evidenceStore()
  if (!store) throw new HttpError(503, 'STORE_UNAVAILABLE')
  const bytes = await store.read(`buildings/${cityName}/${stored}`)
  // The list the map asks for once while it loads. Nothing published yet is an empty list, not an error on every visit.
  if (path === 'edits') return { bytes: Buffer.from(JSON.stringify(editsOf(cityName, bytes && JSON.parse(bytes.toString('utf8'))))), hashed }
  // The store keeps .gz files; the answer is plain JSON and the CDN compresses it for the browser.
  return bytes && { bytes: stored.endsWith('.gz') ? gunzipSync(bytes) : bytes, hashed }
}
