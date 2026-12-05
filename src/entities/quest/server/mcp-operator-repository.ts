import 'server-only'
import { db } from '@/shared/server/postgres'

// What the operator MCP's reading tools read: public places with their checked entrances and priced items, place features with the
// files they came from, and the action templates in use. Nothing is written. [운영 MCP](../../../../USER-LLM-CANON.md#운영-mcp)

const placeLimit = 100

/** Areas with public places and the programs a draft can go into. */
export async function operatorAreas() {
  const [areas, programs] = await Promise.all([
    db().query<{ areaCode: string; places: number }>(
      `SELECT version.area_code AS "areaCode", count(*)::integer AS places FROM places place
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       WHERE place.status = 'active' GROUP BY version.area_code ORDER BY version.area_code LIMIT 100`),
    db().query<{ programId: string; name: string | null }>(
      'SELECT program_id AS "programId", left(name, 120) AS name FROM programs ORDER BY created_at DESC NULLS LAST, program_id LIMIT 50'),
  ])
  return { areas: areas.rows, programs: programs.rows }
}

export type OperatorPlace = {
  placeId: string; name: string; kind: string; entrances: { entranceId: string; label: string }[]
  items: { itemId: string; observationId: string; name: string; unit: string; priceKrw: number }[]; checkedFeatures: number
}

/** An area's public places as the CMS draft form offers them, a hundred at most, with how many features were checked on site. */
export async function operatorPlaces(areaCode: string, kind: string | null) {
  const { rows } = await db().query<OperatorPlace>(
    `SELECT place.place_id AS "placeId", left(v.name, 120) AS name, left(v.kind, 40) AS kind,
       coalesce((SELECT json_agg(json_build_object('entranceId', entrance_id, 'label', left(label, 80)) ORDER BY label, entrance_id)
         FROM (SELECT entrance_id, label FROM place_entrance_versions WHERE place_version_id = v.place_version_id
           AND verified_at <= statement_timestamp() ORDER BY label, entrance_id LIMIT 10) e), '[]') AS entrances,
       coalesce((SELECT json_agg(json_build_object('itemId', item_id, 'observationId', observation_id, 'name', left(name, 80),
           'unit', left(unit, 20), 'priceKrw', value_krw) ORDER BY observed_at DESC, observation_id)
         FROM (SELECT o.item_id, o.observation_id, coalesce(o.item_name, i.name) AS name, o.unit, o.value_krw, o.observed_at
           FROM place_observations o JOIN place_items i USING (place_id, item_id)
           WHERE o.place_version_id = v.place_version_id AND i.active AND o.observed_at <= statement_timestamp()
             AND o.valid_until > statement_timestamp() ORDER BY o.observed_at DESC, o.observation_id LIMIT 10) o), '[]') AS items,
       (SELECT count(*)::integer FROM place_features f WHERE f.place_id = place.place_id AND f.status = 'field_check') AS "checkedFeatures"
     FROM places place JOIN place_versions v ON v.place_version_id = place.current_public_version_id
     WHERE place.status = 'active' AND v.area_code = $1 AND ($2::text IS NULL OR v.kind = $2)
     ORDER BY v.name, place.place_id LIMIT $3`, [areaCode, kind, placeLimit + 1])
  return { places: rows.slice(0, placeLimit), more: rows.length > placeLimit }
}

/** Every feature of the places, whatever its status, with the files it was read from (the hash cut to 12 characters). */
export async function operatorFeatures(placeIds: string[]) {
  const { rows } = await db().query<{ featureId: string; placeId: string; kind: string; value: string; status: string
    sources: { dataset: string; title: string; record: string; sha256: string }[] }>(
    `SELECT f.feature_id AS "featureId", f.place_id AS "placeId", f.kind, f.value, f.status,
       coalesce((SELECT json_agg(json_build_object('dataset', s.dataset, 'title', left(s.title, 120), 'record', left(s.record, 120),
         'sha256', left(s.sha256, 12)) ORDER BY s.position) FROM place_feature_sources s WHERE s.feature_id = f.feature_id), '[]') AS sources
     FROM place_features f JOIN places place USING (place_id)
     WHERE f.place_id = ANY ($1::uuid[]) AND place.status = 'active' ORDER BY f.place_id, f.kind, f.value LIMIT 200`, [placeIds])
  return rows
}

/** The templates in use, each at its newest version. */
export async function operatorTemplates() {
  const { rows } = await db().query<{ templateId: string; version: number; needs: string; copy: string; judging: string; difficulty: number }>(
    `SELECT template_id AS "templateId", version, needs, copy, judging, difficulty FROM (
       SELECT DISTINCT ON (template_id) * FROM action_templates ORDER BY template_id, version DESC) newest
     WHERE active ORDER BY template_id`)
  return rows
}
