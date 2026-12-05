// 정본: [퀘스트 관리와 판본](../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
import 'server-only'
import { CourseValidationError } from '@/entities/quest/server/course/reviewed-input.mjs'
import { errorResponse, json } from '@/shared/http/response'
import { DraftBlocked } from './server/publication'

export { editorActor } from './server/access'
export { missionCandidates } from './server/candidates'
export { archiveDraft, assistSaves, createDraft, draftRevisions, editDraft, listQuestWork, placeOptions, readDraft } from './server/drafts'
export { changeAvailability, draftChecklist, DraftBlocked, previewDraft, publishDraft } from './server/publication'

export function editErrorResponse(error: unknown) {
  if (error instanceof DraftBlocked) return json({ code: 'COURSE_INPUT_REJECTED', message: error.message, blockers: error.blockers }, 409)
  if (error instanceof CourseValidationError) return json({ code: 'COURSE_INPUT_REJECTED', message: error.message }, 409)
  return errorResponse(error)
}
