import 'server-only'
import type { PoolClient } from 'pg'
import { collectCourse, publishCourse } from '@/entities/quest/server/course/repository.mjs'
import { CourseValidationError, digest, readApprovedCourse } from '@/entities/quest/server/course/reviewed-input.mjs'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { DraftBlocker, QuestDraft, QuestPreview } from '../contract'
import { editorialRoles, withEditorialTransaction } from './access'
import { draftBlockers } from './checklist'
import { readDraft } from './drafts'
import { availabilityInput, publishInput, readInput } from './input'

type ValidatedMission = { action: string; place: { name: string; entrance: string }; durationSeconds: number }

async function collectPreview(client: PoolClient, draft: QuestDraft) {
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
async function checkDraft(client: PoolClient, draft: QuestDraft) {
  const blockers = await draftBlockers(client, draft)
  if (blockers.length) throw new DraftBlocked(blockers)
  try {
    return await collectPreview(client, draft)
  } catch (error) {
    if (error instanceof CourseValidationError && !(error instanceof DraftBlocked)) throw new DraftBlocked([{ mission: null, reason: error.message }])
    throw error
  }
}

export async function previewDraft(actor: string, id: string) {
  return withEditorialTransaction(actor, editorialRoles, async client => {
    const draft = await readDraft(id, client)
    if (draft.state !== 'draft') throw new HttpError(409, 'DRAFT_CHANGED')
    return (await checkDraft(client, draft)).preview
  })
}

/** For the draft screen: an empty list when the draft is ready to publish. */
export async function draftChecklist(actor: string, id: string): Promise<DraftBlocker[]> {
  try {
    await previewDraft(actor, id)
    return []
  } catch (error) {
    if (error instanceof DraftBlocked) return error.blockers
    throw error
  }
}

export async function publishDraft(actor: string, id: string, input: unknown) {
  const approved = readInput(publishInput, input)
  return withEditorialTransaction(actor, ['quest_publisher'], async client => {
    const draft = await readDraft(id, client)
    if (draft.state === 'published' && draft.revision === approved.revision + 1) {
      const { rows: [course] } = await client.query<{ digest: string }>(
        "SELECT encode(reviewed_source_digest, 'hex') AS digest FROM course_runs WHERE run_id = $1", [draft.publishedRunId],
      )
      if (course?.digest === approved.digest) return { outcome: 'existing', runId: draft.publishedRunId }
    }
    if (draft.state !== 'draft' || draft.revision !== approved.revision) throw new HttpError(409, 'DRAFT_CHANGED')

    const { rows: [program] } = await client.query<{ exists: boolean }>('SELECT lock_course_program($1) AS exists', [draft.programId])
    if (!program.exists) throw new HttpError(404, 'NOT_FOUND')
    const { course, missions, preview } = await checkDraft(client, draft)
    if (preview.digest !== approved.digest) throw new HttpError(409, 'PREVIEW_CHANGED')
    const outcome = await publishCourse(client, course, missions, preview.digest)
    await client.query(`UPDATE quest_course_drafts SET state = 'published', revision = revision + 1, published_run_id = $1,
      updated_by = $2, updated_at = clock_timestamp() WHERE draft_id = $1`, [draft.id, actor])
    return { outcome, runId: draft.id }
  })
}

export async function changeAvailability(actor: string, runId: string, input: unknown) {
  const data = readInput(availabilityInput, input)
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT change_course_availability($1, $2, $3, $4, $5) AS outcome', [actor, runId, data.version, data.paused, data.reason],
  )
  if (result.outcome === 'changed' || result.outcome === 'unchanged') return result
  if (result.outcome === 'forbidden') throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
  if (result.outcome === 'conflict') throw new HttpError(409, 'COURSE_STATE_CHANGED')
  if (result.outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  throw new HttpError(400, 'INVALID_DRAFT_INPUT')
}
