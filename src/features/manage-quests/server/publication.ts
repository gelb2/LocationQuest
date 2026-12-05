import 'server-only'
import type { PoolClient } from 'pg'
import { checkMissionSpec, DraftBlocked } from '@/entities/quest/server/course/mission-spec'
import { publishCourse } from '@/entities/quest/server/course/repository.mjs'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { DraftBlocker } from '../contract'
import { editorialRoles, withEditorialTransaction } from './access'
import { readDraft } from './drafts'
import { availabilityInput, publishInput, readInput } from './input'

export async function previewDraft(actor: string, id: string) {
  return withEditorialTransaction(actor, editorialRoles, async client => {
    const draft = await readDraft(id, client)
    if (draft.state !== 'draft') throw new HttpError(409, 'DRAFT_CHANGED')
    return (await checkMissionSpec(client, draft)).preview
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
    const { course, missions, preview } = await checkMissionSpec(client, draft)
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

export { DraftBlocked }
