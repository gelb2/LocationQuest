// 정본: [원천 자료 파이프라인](../../../SOURCE-PIPELINE-CANON.md)
import 'server-only'
import type { PoolClient } from 'pg'
import { createHash } from 'node:crypto'
import { HttpError, requireUuid } from '@/shared/http/response'
import type { OperatorRole } from '@/shared/operator-roles'
import { readOperatorRoles, requireOperatorActor } from '@/shared/server/auth'
import { db } from '@/shared/server/postgres'
import { findDataset, mapSource, maxSourceBytes, SourceFileError } from './datasets'
import { composeCourse, type ComposablePlace } from './compose'
import { missionSeconds, walkGridReady } from '@/entities/quest/walk'
import type { CandidateDetail, CandidateRow, MissingPlace, SnapshotChange, SnapshotDetail, SnapshotRow } from './contract'

export const sourceRoles: OperatorRole[] = ['place_admin', 'quest_editor']

export async function sourceActor(roles: readonly OperatorRole[]) {
  const actor = await requireOperatorActor()
  if (!(await readOperatorRoles(actor.accountId)).some(role => roles.includes(role))) throw new HttpError(403, 'SOURCE_OPERATOR_REQUIRED')
  return actor
}

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'SOURCE_OPERATOR_REQUIRED'],
  invalid: [400, 'INVALID_SOURCE_DECISION'],
  conflict: [409, 'SOURCE_CHANGED'],
  not_found: [404, 'NOT_FOUND'],
  decided: [409, 'CANDIDATE_DECIDED'],
  already_published: [409, 'CANDIDATE_ALREADY_PUBLISHED'],
  duplicate_place: [409, 'PLACE_ALREADY_PUBLIC'],
  no_second_source: [409, 'NO_SECOND_SOURCE'],
  shrunk: [400, 'SOURCE_SHRUNK'],
}

function fail(outcome: string): never {
  const error = errors[outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected source outcome')
}

const area = /^[a-z0-9-]{1,80}$/u
export const archiveFolder = 'public-data/world2/'

/** Saves the uploaded bytes and the candidates found in them. The same file for the same dataset returns the first snapshot. */
export async function receiveSource(actor: string, params: URLSearchParams, bytes: Buffer) {
  const dataset = findDataset(params.get('dataset'))
  const id = requireUuid(params.get('id') ?? '')
  const areaCode = params.get('area') ?? ''
  const fileName = (params.get('name') ?? '').trim()
  if (!dataset || !area.test(areaCode) || !/^[A-Za-z0-9._-]{1,120}$/u.test(fileName)) throw new HttpError(400, 'INVALID_SOURCE')
  if (!bytes.length || bytes.length > maxSourceBytes) throw new HttpError(413, 'BODY_TOO_LARGE')
  let mapping
  try {
    mapping = mapSource(dataset, bytes)
  } catch (error) {
    if (error instanceof SourceFileError) throw new HttpError(400, 'SOURCE_' + error.message)
    throw error
  }
  // The file itself is not stored. The operator keeps it in the archive folder named here.
  const meta = { dataset: dataset.id, title: dataset.title, provider: dataset.provider, url: dataset.url, reuseScope: dataset.reuseScope,
    areaCode, fileName, archivePath: archiveFolder + fileName, byteSize: bytes.length, dataDate: mapping.dataDate, parserVersion: dataset.parser,
    rowCount: mapping.rowCount, excluded: mapping.excluded }
  const { rows: [result] } = await db().query<{ outcome: string; snapshot_id: string | null }>(
    'SELECT * FROM receive_source_snapshot($1, $2, $3, $4, $5)',
    [actor, id, meta, createHash('sha256').update(bytes).digest('hex'), JSON.stringify(mapping.candidates.map(candidate => ({
      row_no: candidate.rowNo, record: candidate.record, name: candidate.name, kind: candidate.kind, address: candidate.address,
      latitude: candidate.latitude, longitude: candidate.longitude, labels: candidate.labels, facts: candidate.facts, source_row: candidate.row,
      shape: candidate.shape ?? null,
    })))],
  )
  if (result.outcome === 'created' || result.outcome === 'existing') {
    return { snapshotId: result.snapshot_id!, status: result.outcome === 'created' ? 201 : 200 }
  }
  fail(result.outcome)
}

export async function decideCandidate(actor: string, candidate: string, input: Record<string, unknown>) {
  const { version, decision, basis = null, label = null, reason } = input
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1 || version > 2_147_483_646 ||
    (decision !== 'published' && decision !== 'rejected') || typeof reason !== 'string' || !reason.trim() || reason.length > 300 ||
    (basis !== null && basis !== 'second_source' && basis !== 'field_check') || (label !== null && (typeof label !== 'string' || label.length > 200))) {
    throw new HttpError(400, 'INVALID_SOURCE_DECISION')
  }
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT decide_place_candidate($1, $2, $3, $4, $5, $6, $7) AS outcome',
    [actor, requireUuid(candidate), version, decision, basis, label, reason.trim()],
  )
  if (result.outcome === 'published' || result.outcome === 'rejected') return { outcome: result.outcome }
  fail(result.outcome)
}

export async function sourceAreas() {
  const { rows } = await db().query<{ code: string }>('SELECT DISTINCT area_code AS code FROM place_versions ORDER BY code LIMIT 100')
  return rows.length ? rows.map(row => row.code) : ['gyeongan']
}

/** The candidates added, removed or changed between two snapshots of a dataset, matched by their record number. A change in the
 * data date alone is not a change. `renumbered` is the new record of a removed one: same kind and name, within 15 m, only in the new
 * file. `placeId` is the public place that a removed or changed record became: through an approved
 * candidate, or a registered place of the snapshot's area whose source names the record and this dataset's address. */
const changes = (fresh: string, old: string) => `
  SELECT CASE WHEN old.record IS NULL THEN 'added' WHEN fresh.record IS NULL THEN 'removed' ELSE 'changed' END AS change,
    coalesce(fresh.record, old.record) AS record, coalesce(fresh.name, old.name) AS name, old.name AS "oldName",
    coalesce(fresh.candidate_id, old.candidate_id) AS "candidateId",
    CASE WHEN fresh.record IS NULL THEN (SELECT added.record FROM place_candidates gone, place_candidates added
      WHERE gone.candidate_id = old.candidate_id AND added.snapshot_id = ${fresh}
        AND abs(added.latitude - gone.latitude) < 0.001 AND abs(added.longitude - gone.longitude) < 0.0013
        AND NOT EXISTS (SELECT 1 FROM place_candidates before WHERE before.snapshot_id = ${old} AND before.record = added.record)
        AND source_second_source_m(gone, added) IS NOT NULL
      ORDER BY source_second_source_m(gone, added), added.record LIMIT 1) END AS renumbered,
    CASE WHEN fresh.record IS NOT NULL AND old.record IS NOT NULL THEN array_remove(ARRAY[
      CASE WHEN fresh.name <> old.name THEN '이름' END, CASE WHEN fresh.address <> old.address THEN '주소' END,
      CASE WHEN source_distance_m(old.latitude, old.longitude, fresh.latitude, fresh.longitude) > 1
        THEN '좌표 ' || round(source_distance_m(old.latitude, old.longitude, fresh.latitude, fresh.longitude)::numeric) || 'm' END,
      CASE WHEN fresh.labels <> old.labels THEN '찍을 것' END,
      CASE WHEN (fresh.facts - '데이터기준일자') <> (old.facts - '데이터기준일자') THEN '사실' END], NULL) ELSE '{}' END AS fields,
    coalesce((SELECT report.place_id FROM place_candidates done JOIN place_submissions report ON report.submission_id = done.submission_id
       JOIN places place ON place.place_id = report.place_id AND place.status IN ('active', 'paused')
     WHERE done.record = coalesce(fresh.record, old.record) AND done.state = 'published' LIMIT 1),
     (SELECT place.place_id FROM source_snapshots this, place_sources source
       JOIN place_version_sources link ON link.source_id = source.source_id
       JOIN places place ON place.current_public_version_id = link.place_version_id AND place.status IN ('active', 'paused')
       JOIN place_versions version ON version.place_version_id = link.place_version_id
     WHERE this.snapshot_id = ${fresh} AND source.external_id = coalesce(fresh.record, old.record)
       AND source.url LIKE '%/data/' || this.dataset || '/%' AND version.area_code = this.area_code
     ORDER BY place.place_id LIMIT 1)) AS "placeId"
  FROM (SELECT * FROM place_candidates WHERE snapshot_id = ${fresh}) fresh
  FULL JOIN (SELECT * FROM place_candidates WHERE snapshot_id = ${old}) old ON old.record = fresh.record
  WHERE old.record IS NULL OR fresh.record IS NULL OR fresh.name <> old.name OR fresh.address <> old.address
    OR source_distance_m(old.latitude, old.longitude, fresh.latitude, fresh.longitude) > 1 OR fresh.labels <> old.labels
    OR (fresh.facts - '데이터기준일자') <> (old.facts - '데이터기준일자')`

export async function listSnapshots() {
  const { rows } = await db().query<SnapshotRow>(
    `SELECT snapshot_id AS id, dataset, title, file_name AS "fileName", content_sha256 AS sha256, byte_size AS "byteSize",
       to_char(data_date, 'YYYY-MM-DD') AS "dataDate", row_count AS "rowCount", received_at AS "receivedAt", area_code AS "areaCode",
       previous_snapshot_id AS "previousId",
       (SELECT count(*)::int FROM place_candidates c WHERE c.snapshot_id = s.snapshot_id) AS candidates,
       (SELECT count(*)::int FROM place_candidates c WHERE c.snapshot_id = s.snapshot_id AND c.state = 'pending') AS pending,
       (SELECT count(*)::int FROM place_candidates c WHERE c.snapshot_id = s.snapshot_id AND c.state = 'published') AS published,
       coalesce(diff.added, 0) AS added, coalesce(diff.removed, 0) AS removed, coalesce(diff.changed, 0) AS changed,
       coalesce(diff.gone, 0) AS gone
     FROM source_snapshots s
     LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE change = 'added')::int AS added, count(*) FILTER (WHERE change = 'removed')::int AS removed,
         count(*) FILTER (WHERE change = 'changed')::int AS changed, count("placeId") FILTER (WHERE change = 'removed' AND renumbered IS NULL)::int AS gone
       FROM (${changes('s.snapshot_id', 's.previous_snapshot_id')}) d) diff ON s.previous_snapshot_id IS NOT NULL
     ORDER BY received_at DESC, snapshot_id LIMIT 50`,
  )
  return rows
}

/** Public places whose record number is not in the latest file of the dataset they came from: places approved from a candidate, and
 * registered places whose source names a record and the address of a dataset with a file uploaded for their area. They stay public
 * until a place administrator decides. */
export async function missingPlaces(placeId?: string) {
  const { rows } = await db().query<MissingPlace>(
    `SELECT DISTINCT ON ("placeId") * FROM (
       SELECT report.place_id AS "placeId", version.name, done.record, latest.snapshot_id AS "snapshotId", latest.file_name AS "fileName", latest.title
       FROM place_candidates done
       JOIN source_snapshots origin ON origin.snapshot_id = done.snapshot_id
       JOIN place_submissions report ON report.submission_id = done.submission_id
       JOIN places place ON place.place_id = report.place_id AND place.status IN ('active', 'paused')
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       JOIN LATERAL (SELECT snapshot_id, file_name, title FROM source_snapshots s WHERE s.dataset = origin.dataset AND s.area_code = origin.area_code
         ORDER BY s.received_at DESC, s.snapshot_id DESC LIMIT 1) latest ON latest.snapshot_id <> origin.snapshot_id
       LEFT JOIN place_candidates fresh ON fresh.snapshot_id = latest.snapshot_id AND fresh.record = done.record
       WHERE done.state = 'published' AND fresh.record IS NULL AND ($1::uuid IS NULL OR report.place_id = $1)
       UNION ALL
       SELECT place.place_id, version.name, source.external_id, latest.snapshot_id, latest.file_name, latest.title
       FROM places place
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       JOIN place_version_sources link ON link.place_version_id = version.place_version_id
       JOIN place_sources source ON source.source_id = link.source_id
       JOIN LATERAL (SELECT snapshot_id, file_name, title,
           (SELECT split_part(record, '/', 1) FROM place_candidates c WHERE c.snapshot_id = s.snapshot_id LIMIT 1) AS scheme
         FROM source_snapshots s WHERE source.url LIKE '%/data/' || s.dataset || '/%' AND s.area_code = version.area_code
         ORDER BY s.received_at DESC, s.snapshot_id DESC LIMIT 1) latest ON split_part(source.external_id, '/', 1) = latest.scheme
       WHERE place.status IN ('active', 'paused') AND ($1::uuid IS NULL OR place.place_id = $1)
         AND NOT EXISTS (SELECT 1 FROM place_candidates fresh WHERE fresh.snapshot_id = latest.snapshot_id AND fresh.record = source.external_id)
         AND NOT EXISTS (SELECT 1 FROM place_candidates done JOIN place_submissions report USING (submission_id)
           WHERE report.place_id = place.place_id AND done.state = 'published')) missing
     ORDER BY "placeId" LIMIT 200`, [placeId ? requireUuid(placeId) : null],
  )
  return rows
}

const candidateFields = `candidate.candidate_id AS id, candidate.row_no AS "rowNo", candidate.record, candidate.name, candidate.kind,
  candidate.address, candidate.latitude, candidate.longitude, candidate.labels, candidate.state, candidate.state_version AS version,
  candidate.label, candidate.basis, candidate.reason, report.published_version_id AS "placeVersionId", report.place_id AS "placeId"`

export async function readSnapshot(id: string) {
  const snapshotId = requireUuid(id)
  const { rows: [snapshot] } = await db().query<SnapshotDetail>(
    `SELECT snapshot_id AS id, dataset, title, provider, url, reuse_scope AS "reuseScope", area_code AS "areaCode", file_name AS "fileName",
       archive_path AS "archivePath",
       content_sha256 AS sha256, byte_size AS "byteSize", to_char(data_date, 'YYYY-MM-DD') AS "dataDate", parser_version AS "parserVersion",
       row_count AS "rowCount", excluded, received_at AS "receivedAt", received_by AS "receivedBy",
       previous_snapshot_id AS "previousId",
       (SELECT file_name || ' · ' || to_char(received_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') FROM source_snapshots before
        WHERE before.snapshot_id = s.previous_snapshot_id) AS "previousLabel"
     FROM source_snapshots s WHERE snapshot_id = $1`, [snapshotId],
  )
  if (!snapshot) throw new HttpError(404, 'NOT_FOUND')
  // Every change and every candidate: the screen shows them a hundred at a time with the total, so none falls off the list.
  const { rows: changed } = snapshot.previousId ? await db().query<SnapshotChange>(
    `SELECT * FROM (${changes('$1', '$2')}) d ORDER BY "placeId" IS NULL, change DESC, name, record`, [snapshotId, snapshot.previousId]) : { rows: [] }
  const { rows: candidates } = await db().query<CandidateRow>(
    `SELECT ${candidateFields} FROM place_candidates candidate
     LEFT JOIN place_submissions report ON report.submission_id = candidate.submission_id
     WHERE candidate.snapshot_id = $1 ORDER BY candidate.row_no LIMIT 5000`, [snapshotId],
  )
  return { snapshot, candidates, changed }
}

/** The candidate with its original row, nearby public places and candidates from other datasets. */
export async function readCandidate(id: string) {
  const candidateId = requireUuid(id)
  const { rows: [candidate] } = await db().query<CandidateDetail>(
    `SELECT ${candidateFields}, candidate.facts, candidate.decided_at AS "decidedAt", candidate.snapshot_id AS "snapshotId",
       source.title AS "datasetTitle", source.dataset, source.content_sha256 AS sha256, source.area_code AS "areaCode",
       candidate.source_row AS row,
       coalesce((SELECT jsonb_agg(near ORDER BY near.meters) FROM (
         SELECT version.name, round(source_distance_m(candidate.latitude, candidate.longitude, entrance.latitude, entrance.longitude)::numeric, 1)::float AS meters
         FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
         JOIN place_entrance_versions entrance ON entrance.place_version_id = version.place_version_id
         WHERE place.status IN ('active', 'paused')
           AND abs(entrance.latitude - candidate.latitude) < 0.002 AND abs(entrance.longitude - candidate.longitude) < 0.0025
         ORDER BY meters LIMIT 5) near), '[]') AS nearby,
       coalesce((SELECT jsonb_agg(other ORDER BY other.meters) FROM (
         SELECT other.name, other_source.title AS dataset, round(source_second_source_m(candidate, other)::numeric, 1)::float AS meters
         FROM place_candidates other JOIN source_snapshots other_source ON other_source.snapshot_id = other.snapshot_id
         WHERE other_source.dataset <> source.dataset AND other.kind = candidate.kind
           AND abs(other.latitude - candidate.latitude) < 0.01 AND abs(other.longitude - candidate.longitude) < 0.012
           AND source_second_source_m(candidate, other) IS NOT NULL
         ORDER BY meters LIMIT 5) other), '[]') AS confirmations
     FROM place_candidates candidate
     JOIN source_snapshots source ON source.snapshot_id = candidate.snapshot_id
     LEFT JOIN place_submissions report ON report.submission_id = candidate.submission_id
     WHERE candidate.candidate_id = $1`, [candidateId],
  )
  if (!candidate) throw new HttpError(404, 'NOT_FOUND')
  return candidate
}

/** A course draft from published candidates in the chosen order. The editor checks the times in the preview before publishing. */
export async function draftFromCandidates(actor: string, input: Record<string, unknown>) {
  const { id, programId, title, candidates } = input
  if (typeof id !== 'string' || typeof programId !== 'string' || typeof title !== 'string' || !title.trim() || title.length > 120 ||
    !Array.isArray(candidates) || !candidates.length || candidates.length > 50 || candidates.some(value => typeof value !== 'string')) {
    throw new HttpError(400, 'INVALID_DRAFT_INPUT')
  }
  const chosen = (candidates as string[]).map(requireUuid)
  if (new Set(chosen).size !== chosen.length) throw new HttpError(400, 'INVALID_DRAFT_INPUT')
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [locked] } = await client.query<{ allowed: boolean }>('SELECT lock_quest_operator($1, $2) AS allowed', [actor, ['quest_editor']])
    if (!locked.allowed) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
    const { rows: places } = await client.query<{ id: string; placeId: string; versionId: string; entranceId: string; areaCode: string;
      latitude: number; longitude: number }>(
      `SELECT candidate.candidate_id AS id, place.place_id AS "placeId", version.place_version_id AS "versionId",
         entrance.entrance_id AS "entranceId", version.area_code AS "areaCode", entrance.latitude, entrance.longitude
       FROM place_candidates candidate
       JOIN place_submissions report ON report.submission_id = candidate.submission_id
       JOIN places place ON place.place_id = report.place_id AND place.status = 'active'
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       JOIN LATERAL (SELECT entrance_id, latitude, longitude FROM place_entrance_versions
         WHERE place_version_id = version.place_version_id ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
       WHERE candidate.candidate_id = ANY($1::uuid[]) AND candidate.state = 'published'`, [chosen],
    )
    const ordered = chosen.map(candidate => places.find(place => place.id === candidate))
    if (ordered.some(place => !place)) throw new HttpError(409, 'CANDIDATE_NOT_PUBLIC')
    const areas = new Set(ordered.map(place => place!.areaCode))
    if (areas.size !== 1) throw new HttpError(409, 'CANDIDATE_AREAS_DIFFER')
    await walkGridReady()
    const seconds = missionSeconds(ordered.map(place => place!))
    const missions = ordered.map((place, index) => ({ kind: 'entrance-sign', placeId: place!.placeId, placeVersionId: place!.versionId,
      entranceId: place!.entranceId, durationSeconds: seconds[index] }))
    const result = await insertDraft(client, actor, id, programId, title, [...areas][0], missions)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}


/** Saves a new draft made by the rules once. The same request again returns it; a different one with the same ID is a conflict. */
async function insertDraft(client: PoolClient, actor: string, id: string, programId: string, title: string, areaCode: string, missions: object[]) {
  const { rows: [saved] } = await client.query<{ id: string }>(
    `INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by, origin)
     SELECT $1, program_id, $3, $4, $5, $6, $6, 'rule' FROM programs WHERE program_id = $2
     ON CONFLICT (draft_id) DO NOTHING RETURNING draft_id AS id`,
    [requireUuid(id), requireUuid(programId), title.trim(), areaCode, JSON.stringify(missions), actor],
  )
  if (saved) return { draftId: saved.id, status: 201 }
  const { rows: [same] } = await client.query<{ id: string }>(
    `SELECT draft_id AS id FROM quest_course_drafts WHERE draft_id = $1 AND created_by = $2 AND missions = $3::jsonb AND title = $4`,
    [id.toLowerCase(), actor, JSON.stringify(missions), title.trim()],
  )
  if (same) return { draftId: same.id, status: 200 }
  const { rows: [program] } = await client.query('SELECT 1 FROM programs WHERE program_id = $1', [programId.toLowerCase()])
  throw new HttpError(program ? 409 : 404, program ? 'DRAFT_CREATE_CONFLICT' : 'NOT_FOUND')
}

/** Public places of an area with their first checked entrance, for the composer. */
async function composablePlaces(areaCode: string) {
  const { rows } = await db().query<ComposablePlace>(
    `SELECT place.place_id AS "placeId", version.place_version_id AS "versionId", entrance.entrance_id AS "entranceId", version.name,
       version.kind, entrance.latitude, entrance.longitude
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     JOIN LATERAL (SELECT entrance_id, latitude, longitude FROM place_entrance_versions
       WHERE place_version_id = version.place_version_id ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
     WHERE place.status = 'active' AND version.area_code = $1 ORDER BY place.place_id LIMIT 500`, [areaCode])
  return rows
}

/** Areas and the kinds of public places in each, for the composer form. */
export async function composerAreas() {
  const { rows } = await db().query<{ code: string; kinds: string[]; places: number }>(
    `SELECT version.area_code AS code, array_agg(DISTINCT version.kind ORDER BY version.kind) AS kinds, count(*)::int AS places
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE place.status = 'active' GROUP BY version.area_code ORDER BY version.area_code LIMIT 100`)
  return rows
}

function compositionInput(input: Record<string, unknown>) {
  const { areaCode, minutes, kinds = [], stopShare = 0.5, seed } = input
  if (typeof areaCode !== 'string' || !/^[a-z0-9-]{1,80}$/u.test(areaCode) || typeof minutes !== 'number' || !Number.isInteger(minutes) ||
    minutes < 15 || minutes > 240 || !Array.isArray(kinds) || kinds.length > 30 || kinds.some(kind => typeof kind !== 'string' || kind.length > 40) ||
    typeof stopShare !== 'number' || stopShare < 0 || stopShare > 0.5 || typeof seed !== 'string' || !/^[\w-]{1,40}$/u.test(seed)) {
    throw new HttpError(400, 'INVALID_COMPOSITION')
  }
  return { areaCode, request: { minutes, kinds: kinds as string[], stopShare, seed, most: 20 } }
}

/** What the rules would make now. Nothing is written. */
export async function previewComposition(input: Record<string, unknown>) {
  const { areaCode, request } = compositionInput(input)
  await walkGridReady()
  const composed = composeCourse(await composablePlaces(areaCode), request)
  const seconds = composed.stops.length ? missionSeconds(composed.stops) : []
  return { ...composed, digest: compositionDigest(composed.stops), stops: composed.stops.map((stop, index) => ({ ...stop, durationSeconds: seconds[index] })) }
}

const compositionDigest = (stops: ComposablePlace[]) =>
  createHash('sha256').update(JSON.stringify(stops.map(stop => [stop.placeId, stop.versionId, stop.entranceId]))).digest('hex')

/** Composes again with the same request and saves the course as a draft, if it is still the one previewed. */
export async function saveComposition(actor: string, input: Record<string, unknown>) {
  const { areaCode, request } = compositionInput(input)
  const { id, programId, title, digest } = input
  if (typeof id !== 'string' || typeof programId !== 'string' || typeof title !== 'string' || !title.trim() || title.length > 120 ||
    typeof digest !== 'string') throw new HttpError(400, 'INVALID_DRAFT_INPUT')
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [locked] } = await client.query<{ allowed: boolean }>('SELECT lock_quest_operator($1, $2) AS allowed', [actor, ['quest_editor']])
    if (!locked.allowed) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
    await walkGridReady()
    const composed = composeCourse(await composablePlaces(areaCode), request)
    if (!composed.stops.length) throw new HttpError(409, 'EMPTY_COMPOSITION')
    if (compositionDigest(composed.stops) !== digest) throw new HttpError(409, 'COMPOSITION_CHANGED')
    const seconds = missionSeconds(composed.stops)
    const missions = composed.stops.map((stop, index) => ({ kind: 'entrance-sign', placeId: stop.placeId, placeVersionId: stop.versionId,
      entranceId: stop.entranceId, durationSeconds: seconds[index] }))
    const result = await insertDraft(client, actor, id, programId, title, areaCode, missions)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

/** The mission shapes in use (the highest version of each) and the feature each needs. [행동 양식](../../../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) */
export async function actionTemplates() {
  const { rows } = await db().query<{ id: string; version: number; needs: string; copy: string; judging: string; difficulty: number;
    fieldCheck: boolean; active: boolean }>(
    `SELECT * FROM (SELECT DISTINCT ON (template_id) template_id AS id, version, needs, copy, judging, difficulty, field_check AS "fieldCheck", active
       FROM action_templates ORDER BY template_id, version DESC) latest ORDER BY active DESC, id`)
  return rows
}
