// 정본: [새 판본이 바꾼 장소 특징](../../../SOURCE-PIPELINE-CANON.md#새-판본이-바꾼-장소-특징)
import 'server-only'
import { HttpError, requireUuid } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { featureChangeText, type FeatureChange } from './contract'

/**
 * Features of the snapshot area's public places read from another file of its dataset whose record the snapshot dropped or changed against the
 * snapshot before it: gone (or renumbered: a new record of the same kind and name within 15 m), renamed, moved more than 15 m, or a
 * facility no longer listed. Each comes with the open courses whose missions at that place use the value. Nothing is written.
 */
export async function featureChanges(snapshotId: string): Promise<FeatureChange[]> {
  const { rows } = await db().query<Omit<FeatureChange, 'change'>>(
    `WITH snap AS (
       SELECT snapshot_id, dataset, area_code, content_sha256, previous_snapshot_id FROM source_snapshots WHERE snapshot_id = $1),
     used AS (
       SELECT DISTINCT ON (f.feature_id) f.feature_id, f.place_id, f.kind, f.value, f.status, f.revision, file.record
       FROM snap JOIN place_feature_sources file ON file.dataset = snap.dataset AND file.sha256 <> snap.content_sha256
       JOIN place_features f USING (feature_id) JOIN places p ON p.place_id = f.place_id AND p.status IN ('active', 'paused')
       JOIN place_versions v ON v.place_version_id = p.current_public_version_id AND v.area_code = snap.area_code
       ORDER BY f.feature_id, file.position),
     compared AS (
       SELECT used.*, old.name AS old_name, fresh.name AS fresh_name, fresh.record IS NOT NULL AS in_fresh,
         CASE WHEN old.record IS NOT NULL AND fresh.record IS NOT NULL
           THEN round(source_distance_m(old.latitude, old.longitude, fresh.latitude, fresh.longitude)::numeric)::integer END AS moved,
         CASE WHEN fresh.record IS NULL AND old.record IS NOT NULL THEN (
           SELECT added.record FROM place_candidates added
           WHERE added.snapshot_id = snap.snapshot_id AND abs(added.latitude - old.latitude) < 0.001 AND abs(added.longitude - old.longitude) < 0.0013
             AND NOT EXISTS (SELECT 1 FROM place_candidates before WHERE before.snapshot_id = snap.previous_snapshot_id AND before.record = added.record)
             AND source_second_source_m(old, added) IS NOT NULL
           ORDER BY source_second_source_m(old, added), added.record LIMIT 1) END AS renumbered,
         used.kind = 'facility' AND fresh.record IS NOT NULL
           AND EXISTS (SELECT 1 FROM unnest(old.labels) label WHERE substring(label FROM '^안에서 (.+)[이가] 보이게$') = used.value)
           AND NOT EXISTS (SELECT 1 FROM unnest(fresh.labels) label WHERE substring(label FROM '^안에서 (.+)[이가] 보이게$') = used.value) AS facility_gone,
         (SELECT jsonb_build_object('at', r.decided_at, 'by', coalesce(n.nickname, r.decided_by::text)) FROM place_feature_rechecks r
            LEFT JOIN account_credentials n ON n.account_id = r.decided_by WHERE r.feature_id = used.feature_id AND r.snapshot_id = snap.snapshot_id) AS marked
       FROM used CROSS JOIN snap
       LEFT JOIN place_candidates old ON old.snapshot_id = snap.previous_snapshot_id AND old.record = used.record
       LEFT JOIN place_candidates fresh ON fresh.snapshot_id = snap.snapshot_id AND fresh.record = used.record)
     SELECT c.feature_id AS "featureId", c.place_id AS "placeId", version.name AS place, c.kind, c.value, c.status, c.revision, c.record,
       c.old_name AS "oldName", c.fresh_name AS "freshName", c.in_fresh AS "inFresh", c.moved, c.renumbered, c.facility_gone AS "facilityGone",
       c.marked,
       ARRAY(SELECT DISTINCT coalesce(draft.title, program.name, '코스') FROM course_runs course JOIN programs program USING (program_id)
         LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
         JOIN course_slots slot USING (run_id) JOIN quest_definitions definition USING (definition_id)
         JOIN quest_identities identity USING (quest_identity_id) JOIN quest_copy_variants copy USING (copy_id)
         LEFT JOIN place_entrance_versions entry ON entry.place_version_id = definition.place_version_id AND entry.entrance_id = definition.entrance_id
         WHERE course.paused_at IS NULL AND definition.place_id = c.place_id
           AND (identity.target_id = c.feature_id OR CASE WHEN c.value ~ '^[0-9]+$'
             THEN concat_ws(' ', entry.label, copy.body) ~ ('(^|[^0-9])' || c.value || '($|[^0-9])')
             ELSE strpos(concat_ws(' ', entry.label, copy.body), c.value) > 0 END)
         ORDER BY 1) AS courses
     FROM compared c JOIN places place ON place.place_id = c.place_id
     JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE (NOT c.in_fresh OR (c.old_name IS NOT NULL AND (c.old_name <> c.fresh_name OR c.moved > 15 OR c.facility_gone)))
       AND (c.status NOT IN ('mismatch', 'absent') OR c.marked IS NOT NULL)
     ORDER BY version.name, c.kind, c.value, c.feature_id`, [requireUuid(snapshotId)])
  return rows.map(row => ({ ...row, change: featureChangeText(row) }))
}

const refusals: Record<string, [number, string]> = {
  forbidden: [403, 'PLACE_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_RECHECK'],
  not_found: [404, 'NOT_FOUND'],
}

/**
 * Puts the chosen features back to waiting for a field check, with one reason, because this snapshot changed the record they came from.
 * The server works the changes out again; a feature that is not among them, or changed since the operator looked, stops the request.
 */
export async function recheckFeatures(actor: string, snapshotId: string, input: Record<string, unknown>) {
  const { features, reason } = input
  if (!Array.isArray(features) || features.length < 1 || features.length > 50 || typeof reason !== 'string' || !reason.trim() || reason.length > 500 ||
    features.some(entry => !entry || typeof entry !== 'object' || typeof entry.featureId !== 'string' || !Number.isSafeInteger(entry.revision))) {
    throw new HttpError(400, 'INVALID_RECHECK')
  }
  const chosen = features.map(entry => ({ id: requireUuid(entry.featureId), revision: entry.revision as number }))
  const changes = new Map((await featureChanges(snapshotId)).map(change => [change.featureId, change]))
  const strangers = chosen.filter(entry => !changes.has(entry.id)).map(entry => entry.id)
  if (strangers.length) return { status: 409, body: { code: 'STALE_FEATURE', features: strangers } }
  const { rows: [{ result }] } = await db().query<{ result: { outcome: string; features?: unknown } }>(
    'SELECT recheck_source_features($1, $2, $3, $4, $5, $6) AS result',
    [actor, snapshotId, chosen.map(entry => entry.id), chosen.map(entry => entry.revision), chosen.map(entry => changes.get(entry.id)!.change), reason.trim()])
  if (result.outcome === 'done') return { status: 200, body: { features: result.features } }
  if (result.outcome === 'stale_feature') return { status: 409, body: { code: 'STALE_FEATURE', features: result.features } }
  const refusal = refusals[result.outcome]
  if (refusal) throw new HttpError(...refusal)
  throw new Error('Unexpected recheck outcome')
}
