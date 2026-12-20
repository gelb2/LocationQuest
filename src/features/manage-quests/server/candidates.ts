// 정본: [규칙 미션 후보](../../../../SOURCE-PIPELINE-CANON.md#규칙-미션-후보)
import 'server-only'
import { createHash } from 'node:crypto'
import { reviewMission } from '@/entities/quest/server/course/reviewed-input.mjs'
import { missionSeconds, walkGridReady } from '@/entities/quest/walk'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { DraftMission, MissionCandidates } from '../contract'
import { readDraft } from './drafts'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

interface Place {
  placeId: string
  versionId: string
  name: string
  status: string
  areaCode: string
  entranceId: string | null
  entrance: string | null
  latitude: number | null
  longitude: number | null
}

interface Combination {
  placeId: string
  templateId: string
  version: number
  copy: string
  actionFamily: string
  criteriaFamily: string
  featureId: string
  kind: string
  value: string
  status: 'unverified' | 'location_matched' | 'second_source' | 'field_check' | 'mismatch' | 'absent'
  sources: { title: string; record: string; sha256: string }[]
}

const statusLabel = { unverified: '자료만', location_matched: '위치 일치', second_source: '두 자료 일치', field_check: '현장 확인',
  mismatch: '현장과 다름', absent: '현장에 없음' } as const
/** Why a feature is not a candidate: not checked yet, or checked and found different or missing, which keeps it out for good. */
const leftOut = (status: Combination['status']) => status === 'mismatch' ? '현장과 다름' : status === 'absent' ? '현장에 없음' : '현장 확인 전'

function readRequest(input: Record<string, unknown>) {
  const { placeIds, seed } = input
  if (!Array.isArray(placeIds) || placeIds.length < 1 || placeIds.length > 10 || placeIds.some(id => typeof id !== 'string' || !uuid.test(id)) ||
    new Set(placeIds).size !== placeIds.length || typeof seed !== 'string' || !/^[\w-]{1,40}$/u.test(seed)) {
    throw new HttpError(400, 'INVALID_CANDIDATE_REQUEST')
  }
  return { placeIds: (placeIds as string[]).map(id => id.toLowerCase()), seed }
}

const rank = (seed: string, ...parts: string[]) => createHash('sha256').update([seed, ...parts].join(':')).digest('hex')

/**
 * Mission candidates for the chosen places, in their order: the entrance sign and every checked feature in each template it fits.
 * A feature not checked on site is listed with the reason instead. Same places, order, seed and data give the same list. Nothing is written.
 */
export async function missionCandidates(draftId: string, input: Record<string, unknown>): Promise<MissionCandidates> {
  const { placeIds, seed } = readRequest(input)
  const draft = await readDraft(draftId)
  if (draft.state !== 'draft') throw new HttpError(409, 'DRAFT_CHANGED')
  const [{ rows: places }, { rows: combinations }] = await Promise.all([
    db().query<Place>(
      `SELECT place.place_id AS "placeId", version.place_version_id AS "versionId", version.name, place.status, version.area_code AS "areaCode",
         entrance.entrance_id AS "entranceId", entrance.label AS entrance, entrance.latitude, entrance.longitude
       FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       LEFT JOIN LATERAL (SELECT entrance_id, label, latitude, longitude FROM place_entrance_versions
         WHERE place_version_id = version.place_version_id AND verified_at <= statement_timestamp() ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
       WHERE place.place_id = ANY ($1::uuid[])`, [placeIds]),
    db().query<Combination>(
      `SELECT f.place_id AS "placeId", t.template_id AS "templateId", t.version, t.copy, t.action_family AS "actionFamily",
         t.criteria_family AS "criteriaFamily", f.feature_id AS "featureId", f.kind, f.value, f.status,
         ARRAY(SELECT jsonb_build_object('title', title, 'record', record, 'sha256', sha256) FROM place_feature_sources
           WHERE feature_id = f.feature_id ORDER BY position) AS sources
       FROM place_features f
       JOIN (SELECT DISTINCT ON (template_id) * FROM action_templates ORDER BY template_id, version DESC) t ON t.needs = f.kind AND t.active
       WHERE f.place_id = ANY ($1::uuid[])`, [placeIds]),
  ])
  const byId = new Map(places.map(place => [place.placeId, place]))
  const usable = placeIds.map(id => byId.get(id)).filter((place): place is Place & { latitude: number; longitude: number } =>
    !!place && place.status === 'active' && place.areaCode === draft.areaCode && !!place.entranceId)
  await walkGridReady()
  const seconds = usable.length ? missionSeconds(usable) : []
  return {
    seed,
    places: placeIds.map(id => {
      const place = byId.get(id)
      if (!place) return { placeId: id, name: null, reason: '공개 장소가 아닙니다.', candidates: [], unchecked: [] }
      const base = { placeId: id, name: place.name }
      if (place.status !== 'active') return { ...base, reason: '새 발급이 중지됐거나 닫은 장소입니다.', candidates: [], unchecked: [] }
      if (place.areaCode !== draft.areaCode) return { ...base, reason: '코스 지역과 다른 지역의 장소입니다.', candidates: [], unchecked: [] }
      if (!place.entranceId || !place.entrance) return { ...base, reason: '검수한 입구가 없습니다.', candidates: [], unchecked: [] }
      const durationSeconds = seconds[usable.findIndex(stop => stop.placeId === id)]
      const at = { placeId: id, placeVersionId: place.versionId, entranceId: place.entranceId, durationSeconds, origin: 'rule' as const }
      const shown = { name: place.name, entrance: place.entrance }
      const sign: DraftMission = { ...at, kind: 'entrance-sign' }
      const own = combinations.filter(row => row.placeId === id)
      const candidates = [
        { order: rank(seed, id, 'sign/whole', place.entranceId), templateId: 'sign/whole', mission: sign, feature: null,
          action: reviewMission({ ...sign, targetId: place.entranceId }, shown, null).action as string },
        ...own.filter(row => row.status === 'field_check').map(row => {
          const mission: DraftMission = { ...at, kind: 'feature', templateId: row.templateId, templateVersion: row.version, featureId: row.featureId }
          return { order: rank(seed, id, row.templateId, row.featureId), templateId: row.templateId, mission,
            feature: { kind: row.kind, value: row.value, status: statusLabel[row.status], sources: row.sources },
            action: reviewMission({ ...mission, targetId: row.featureId }, shown, null,
              { value: row.value, copy: row.copy, action_family: row.actionFamily, criteria_family: row.criteriaFamily }).action as string }
        }),
      ].sort((a, b) => a.order.localeCompare(b.order)).map(({ order: _, ...candidate }) => candidate)
      const unchecked = own.filter(row => row.status !== 'field_check')
        .sort((a, b) => rank(seed, id, a.templateId, a.featureId).localeCompare(rank(seed, id, b.templateId, b.featureId)))
        .map(row => ({ templateId: row.templateId, kind: row.kind, value: row.value, status: statusLabel[row.status], reason: leftOut(row.status) }))
      return { ...base, reason: null, candidates, unchecked }
    }),
  }
}
