import 'server-only'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { placeInput, reviewInput } from './place-input.server'

export { placeRequestKey } from './place-input.server'

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  not_found: [404, 'NOT_FOUND'],
  invalid_target: [400, 'INVALID_PLACE_TARGET'],
  stale_place_version: [409, 'STALE_PLACE_VERSION'],
  state_changed: [409, 'STATE_CHANGED'],
  idempotency_conflict: [409, 'IDEMPOTENCY_CONFLICT'],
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
  submission_id AS "submissionId", submitted_by AS "submittedBy", place_id AS "placeId",
  base_version_id AS "baseVersionId", state, submitted_at AS "submittedAt",
  reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt", reason,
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

export async function pendingPlaceSubmissions() {
  const { rows } = await db().query(`
    SELECT ${submissionFields} FROM place_submissions WHERE state = 'submitted'
    ORDER BY submitted_at DESC, submission_id DESC LIMIT 50`)
  return rows
}

export async function publicPlace(id: string) {
  const { rows: [row] } = await db().query(`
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
    FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
    WHERE place.status = 'active' AND place.place_id = $1`, [id])
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  return row
}
