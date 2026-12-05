// 정본: [퀘스트 관리와 판본](../../../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
import 'server-only'
import type { PoolClient } from 'pg'
import type { DraftBlocker, MissionSpec, QuestPreview } from '../../mission-spec'
import { collectCourse } from './repository.mjs'
import { CourseValidationError, digest, readApprovedCourse } from './reviewed-input.mjs'

interface Checked {
  position: number
  status: string | null
  current: boolean
  area: boolean
  entrance: boolean
  groups: number
  target: string | null
  item: boolean
  feature: 'missing' | 'template' | 'unchecked' | null
}

/**
 * Every reason the publish transaction would refuse this draft, one line for each mission, read without locks. The conditions are
 * those of collectCourse and collectPreview; the caller still runs the real validation when this list is empty.
 */
export async function specBlockers(client: Pick<PoolClient, 'query'>, draft: Pick<MissionSpec, 'areaCode' | 'missions'>): Promise<DraftBlocker[]> {
  if (!draft.missions.length) return [{ mission: null, reason: '미션을 1개 이상 넣으세요.' }]
  const { rows } = await client.query<Checked>(
    `SELECT chosen.position::integer AS position, place.status,
       coalesce(place.current_public_version_id = (chosen.mission->>'placeVersionId')::uuid, false) AS current,
       coalesce(version.area_code = $2, false) AS area,
       EXISTS (SELECT 1 FROM place_entrance_versions entrance WHERE entrance.place_version_id = place.current_public_version_id
         AND entrance.entrance_id = (chosen.mission->>'entranceId')::uuid AND entrance.verified_at <= statement_timestamp()) AS entrance,
       coalesce(anchor.groups, 0) AS groups, coalesce(anchor.target, chosen.mission->>'entranceId') AS target,
       chosen.mission->>'kind' <> 'product-price' OR EXISTS (
         SELECT 1 FROM place_items item JOIN place_observations observation USING (place_id, item_id)
         WHERE item.place_id = place.place_id AND observation.place_version_id = place.current_public_version_id
           AND item.item_id = (chosen.mission->>'itemId')::uuid AND observation.observation_id = (chosen.mission->>'observationId')::uuid
           AND item.active AND observation.observed_at <= statement_timestamp() AND observation.valid_until > statement_timestamp()) AS item,
       CASE WHEN chosen.mission->>'kind' <> 'feature' THEN NULL WHEN fx.status IS NULL THEN 'missing' WHEN NOT fx.fits THEN 'template'
         WHEN fx.status <> 'field_check' THEN 'unchecked' END AS feature
     FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS chosen (mission, position)
     LEFT JOIN places place ON place.place_id = (chosen.mission->>'placeId')::uuid
     LEFT JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     LEFT JOIN LATERAL (
       SELECT min(identity.target_id::text) AS target, count(DISTINCT coalesce(alias.canonical_id, identity.quest_identity_id))::integer AS groups
       FROM quest_definitions definition JOIN quest_identities identity USING (quest_identity_id)
       LEFT JOIN quest_identity_aliases alias ON alias.alias_id = identity.quest_identity_id
       WHERE definition.place_id = place.place_id AND definition.entrance_id = (chosen.mission->>'entranceId')::uuid
         AND identity.action_family_id = 'sign' AND identity.criteria_family_id = 'whole'
     ) anchor ON chosen.mission->>'kind' = 'entrance-sign'
     LEFT JOIN LATERAL (
       SELECT f.status, coalesce(f.kind = t.needs AND t.active AND t.version = (SELECT max(version) FROM action_templates
         WHERE template_id = t.template_id), false) AS fits
       FROM place_features f LEFT JOIN action_templates t
         ON t.template_id = chosen.mission->>'templateId' AND t.version = (chosen.mission->>'templateVersion')::integer
       WHERE f.feature_id = (chosen.mission->>'featureId')::uuid AND f.place_id = place.place_id
     ) fx ON chosen.mission->>'kind' = 'feature'
     ORDER BY chosen.position`, [JSON.stringify(draft.missions), draft.areaCode],
  )
  const blockers: DraftBlocker[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const mission = draft.missions[row.position - 1]
    const say = (reason: string) => blockers.push({ mission: row.position, reason })
    if (!row.status) say('장소를 고르세요.')
    else if (row.status === 'paused') say('장소의 새 발급이 중지돼 있습니다. 장소 화면에서 재개하거나 다른 장소를 고르세요.')
    else if (row.status !== 'active') say('폐점하거나 다른 장소와 합친 장소입니다. 다른 장소를 고르세요.')
    else if (!row.current) say('장소 정보가 바뀌었습니다. 장소를 다시 고르세요.')
    else if (!row.area) say('코스 지역과 다른 지역의 장소입니다.')
    else if (!row.entrance) say('검수한 입구를 고르세요.')
    else if (row.groups > 1) say('이 입구에 표지 대상이 여러 개 연결돼 있습니다. 장소 검수에서 하나로 정리하세요.')
    else if (!row.item) say('상품 가격 관측이 없거나 유효 기한이 지났습니다.')
    else if (row.feature === 'missing') say('이 장소에 그 특징이 없습니다. 미션 후보를 다시 고르세요.')
    else if (row.feature === 'template') say('행동 양식이 바뀌었거나 이 특징에 맞지 않습니다. 미션 후보를 다시 고르세요.')
    else if (row.feature === 'unchecked') say('현장에서 확인하지 않은 특징입니다. 장소 화면에서 현장 확인을 기록한 뒤 고르세요.')
    const key = [mission.kind, mission.placeId,
      mission.kind === 'product-price' ? mission.itemId : mission.kind === 'feature' ? mission.templateId + ':' + mission.featureId : row.target].join(':')
    if (row.status && seen.has(key)) say('앞 미션과 같은 미션입니다.')
    seen.add(key)
  }
  return blockers
}

type ValidatedMission = { action: string; place: { name: string; entrance: string }; durationSeconds: number }

async function collectPreview(client: PoolClient, draft: MissionSpec) {
  const { rows: [edition] } = await client.query<{ next_version: number }>(
    'SELECT coalesce(max(course_version), 0) + 1 AS next_version FROM course_runs WHERE program_id = $1', [draft.programId],
  )
  await client.query('SELECT pg_advisory_xact_lock_shared(710113628)')
  const { rows: anchors } = await client.query<{ place_id: string; entrance_id: string; target_id: string; groups: number }>(
    `SELECT definition.place_id, definition.entrance_id, min(identity.target_id::text) AS target_id,
       count(DISTINCT coalesce(alias.canonical_id, identity.quest_identity_id))::int AS groups
     FROM unnest($1::uuid[], $2::uuid[]) AS chosen(place_id, entrance_id)
     JOIN quest_definitions definition USING (place_id, entrance_id)
     JOIN quest_identities identity USING (quest_identity_id)
     LEFT JOIN quest_identity_aliases alias ON alias.alias_id = identity.quest_identity_id
     WHERE identity.action_family_id = 'sign' AND identity.criteria_family_id = 'whole'
     GROUP BY definition.place_id, definition.entrance_id`,
    [draft.missions.map(mission => mission.placeId), draft.missions.map(mission => mission.entranceId)],
  )
  const byEntrance = new Map(anchors.map(row => [row.place_id + ':' + row.entrance_id, row]))
  const input = draft.missions.map(mission => {
    if (mission.kind !== 'entrance-sign') return mission
    const known = byEntrance.get(mission.placeId + ':' + mission.entranceId)
    if (known && known.groups > 1) throw new CourseValidationError('입구에 연결된 표지 대상을 다시 검수하세요.')
    return { ...mission, targetId: known?.target_id ?? mission.entranceId }
  })
  const course = readApprovedCourse({ programId: draft.programId, runId: draft.id, version: edition.next_version,
    areaCode: draft.areaCode, missions: input })
  const missions: ValidatedMission[] = await collectCourse(client, course)
  const preview: QuestPreview = {
    blockers: [],
    digest: digest({ ...course, missions }),
    revision: draft.revision,
    edition: course.version,
    missions: missions.map(mission => ({ action: mission.action, place: mission.place.name,
      entrance: mission.place.entrance, durationSeconds: mission.durationSeconds })),
  }
  return { preview, course, missions }
}

/** The publish refusal with every reason the checklist found. */
export class DraftBlocked extends CourseValidationError {
  constructor(readonly blockers: DraftBlocker[]) {
    super(blockers.map(blocker => (blocker.mission ? `미션 ${blocker.mission}: ` : '') + blocker.reason).join(' '))
  }
}

/** The checklist, then the same validation the publish transaction runs, so an empty list means the preview passes. */
/**
 * The one validator for a mission spec: the checklist, then the publish transaction's own checks. The CMS draft screen, the preview,
 * the publish and an MCP `preview_draft` call it. An empty `blockers` means the preview and digest are what a publish would store.
 */
export async function checkMissionSpec(client: PoolClient, draft: MissionSpec) {
  const blockers = await specBlockers(client, draft)
  if (blockers.length) throw new DraftBlocked(blockers)
  try {
    return await collectPreview(client, draft)
  } catch (error) {
    if (error instanceof CourseValidationError && !(error instanceof DraftBlocked)) throw new DraftBlocked([{ mission: null, reason: error.message }])
    throw error
  }
}
