import 'server-only'
import { collectCourse, publishCourse } from '@/entities/quest/server/course/repository.mjs'
import { CourseValidationError, digest, editionId, readApprovedCourse, reviewMission } from '@/entities/quest/server/course/reviewed-input.mjs'
import { placeMaps } from '@/entities/quest/place-maps'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { OutdatedCourse } from '../ui/OutdatedCourses'
import { withEditorialTransaction } from './access'

const recorded = Object.keys(placeMaps)

/** Open courses that cannot be finished because a place was edited or closed after the course was published. */
export async function outdatedCourses() {
  const { rows } = await db().query<OutdatedCourse>(
    `SELECT course.run_id AS id, coalesce(draft.title, program.name) AS title,
       jsonb_agg(DISTINCT jsonb_build_object('id', place.place_id, 'name', fresh.name)) AS places
     FROM course_runs course JOIN programs program USING (program_id)
     LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
     JOIN course_slots slot USING (run_id) JOIN quest_definitions definition USING (definition_id)
     JOIN places place ON place.place_id = definition.place_id
     JOIN place_versions fresh ON fresh.place_version_id = place.current_public_version_id
     WHERE course.paused_at IS NULL AND (place.status IN ('archived', 'merged') OR place.current_public_version_id <> definition.place_version_id)
     GROUP BY course.run_id, draft.title, program.name ORDER BY title, id`)
  return rows
}

interface Slot {
  kind: 'entrance-sign' | 'product-price' | 'feature'
  placeId: string
  placeVersionId: string
  entranceId: string
  targetId: string
  itemId: string | null
  observationId: string | null
  templateId: string | null
  templateVersion: number | null
  featureId: string | null
  durationSeconds: number
  status: string
  areaCode: string
  oldName: string
  name: string
  entrance: string | null
}

/** Publishes the course again with the current place information. Missions already accepted continue. */
export async function republishCourse(actor: string, runId: string) {
  return withEditorialTransaction(actor, ['quest_publisher'], async client => {
    const { rows: [old] } = await client.query<{ programId: string; distribution: number; paused: boolean; title: string | null; order: { placeId: string }[] | null }>(
      `SELECT course.program_id AS "programId", distribution_version AS distribution, paused_at IS NOT NULL AS paused,
         coalesce(draft.title, program.name) AS title, draft.missions AS order
       FROM course_runs course JOIN programs program USING (program_id) LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
       WHERE course.run_id = $1`, [runId])
    if (!old) throw new HttpError(404, 'NOT_FOUND')
    if (old.paused) throw new HttpError(409, 'COURSE_STATE_CHANGED')
    await client.query('SELECT lock_course_program($1)', [old.programId])
    const { rows: slots } = await client.query<Slot>(
      `SELECT CASE WHEN (identity.action_family_id, identity.criteria_family_id) = ('sign', 'whole') THEN 'entrance-sign'
         WHEN identity.action_family_id = 'item-price' THEN 'product-price' ELSE 'feature' END AS kind, definition.place_id AS "placeId",
         place.current_public_version_id AS "placeVersionId", definition.entrance_id AS "entranceId", identity.target_id AS "targetId",
         definition.item_id AS "itemId", price.observation_id AS "observationId", definition.duration_seconds AS "durationSeconds",
         template.template_id AS "templateId", template.version AS "templateVersion",
         CASE WHEN template.template_id IS NOT NULL THEN identity.target_id END AS "featureId",
         place.status, fresh.area_code AS "areaCode", previous.name AS "oldName", fresh.name, entry.label AS entrance
       FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_identities identity USING (quest_identity_id)
       JOIN places place ON place.place_id = definition.place_id JOIN place_versions fresh ON fresh.place_version_id = place.current_public_version_id
       JOIN place_versions previous ON previous.place_version_id = definition.place_version_id
       LEFT JOIN place_entrance_versions entry ON entry.place_version_id = fresh.place_version_id AND entry.entrance_id = definition.entrance_id
       LEFT JOIN LATERAL (SELECT observation_id FROM place_observations WHERE place_version_id = fresh.place_version_id AND item_id = definition.item_id
         ORDER BY observed_at DESC LIMIT 1) price ON TRUE
       LEFT JOIN LATERAL (SELECT template_id, version FROM action_templates
         WHERE template_id = identity.action_family_id || '/' || identity.criteria_family_id AND active
           AND (identity.action_family_id, identity.criteria_family_id) <> ('sign', 'whole') ORDER BY version DESC LIMIT 1) template ON TRUE
       WHERE slot.run_id = $1 AND place.status IN ('active', 'paused')`, [runId])
    const place = (slot: Slot) => old.order?.findIndex(mission => mission.placeId === slot.placeId) ?? recorded.indexOf(slot.oldName)
    slots.sort((a, b) => place(a) - place(b))
    const gone = slots.find(slot => !slot.entrance)
    if (gone) throw new CourseValidationError(gone.name + '에서 미션에 쓰던 입구를 찾지 못했습니다. 입구를 다시 넣거나 새 코스를 만드세요.')

    const { rows: runs } = await client.query<{ id: string; version: number }>(
      'SELECT run_id AS id, course_version AS version FROM course_runs WHERE program_id = $1 ORDER BY course_version DESC', [old.programId])
    const version = runs[0].version + 1, own = runs.find(run => run.id === runId)!.version
    const first = runs.find(run => editionId(run.id, own) === runId)?.id ?? runId
    const course = readApprovedCourse({ programId: old.programId, runId: editionId(first, version), version, areaCode: slots[0]?.areaCode, missions: slots })
    const open = course.missions.filter((_: unknown, index: number) => slots[index].status === 'active')
    const checked = await collectCourse(client, { ...course, missions: open })
    const missions = course.missions.map((mission: Slot, index: number) => checked[open.indexOf(mission)] ?? paused(mission, slots[index]))
    const approved = digest({ ...course, missions })
    await publishCourse(client, course, missions, approved)
    await client.query(
      `INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, state, published_run_id, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, 'published', $1, $6, $6)`,
      [course.runId, old.programId, old.title ?? '코스', course.areaCode, JSON.stringify(course.missions.map(({ targetId, ...mission }: Slot) => mission.kind === 'feature' ? { ...mission, featureId: targetId } : mission)), actor])
    const { rows: [{ outcome }] } = await client.query<{ outcome: string }>(
      'SELECT change_course_availability($1, $2, $3, true, $4) AS outcome', [actor, runId, old.distribution, '새 장소 정보로 교체'])
    if (outcome !== 'changed') throw new HttpError(409, 'COURSE_STATE_CHANGED')
    return { runId: course.runId }
  })
}

/** A paused place keeps its slot, and its mission comes back when the place is opened again. */
function paused(mission: Slot, slot: Slot) {
  if (mission.kind !== 'entrance-sign') throw new CourseValidationError(slot.name + '이 일시 중지 상태입니다. 먼저 재개하세요.')
  return reviewMission(mission, slot, null)
}
