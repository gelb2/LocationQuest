// 정본: [게시 전 확인 목록](../../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
import 'server-only'
import type { PoolClient } from 'pg'
import type { DraftBlocker, QuestDraft } from '../contract'

interface Checked {
  position: number
  status: string | null
  current: boolean
  area: boolean
  entrance: boolean
  groups: number
  target: string | null
  item: boolean
}

/**
 * Every reason the publish transaction would refuse this draft, one line for each mission, read without locks. The conditions are
 * those of collectCourse and collectPreview; the caller still runs the real validation when this list is empty.
 */
export async function draftBlockers(client: Pick<PoolClient, 'query'>, draft: QuestDraft): Promise<DraftBlocker[]> {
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
           AND item.active AND observation.observed_at <= statement_timestamp() AND observation.valid_until > statement_timestamp()) AS item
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
    const key = [mission.kind, mission.placeId, mission.kind === 'product-price' ? mission.itemId : row.target].join(':')
    if (row.status && seen.has(key)) say('앞 미션과 같은 미션입니다.')
    seen.add(key)
  }
  return blockers
}
