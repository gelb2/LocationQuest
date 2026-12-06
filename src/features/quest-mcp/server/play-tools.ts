// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
import 'server-only'
import { createHash } from 'node:crypto'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { coursePath } from '@/entities/quest/course-facts'
import { acceptForAiApp, AiPhotoRefusal, currentQuestBrief, mcpCourses, ownedQuest, submitAiPhoto } from '@/entities/quest/web.server'
import { HttpError } from '@/shared/http/response'
import { maxEvidenceBytes, putEvidence, readEvidence } from '@/shared/server/object-storage'
import type { TokenActor } from './authorization'
import { answered, failed, link, secured, showLink, uuid } from './course-tools'
import { fetchPublicImage, ImageFetchRefused } from './photo-fetch'

const photoRefusals: Record<string, string> = {
  DEADLINE_PASSED: '제출 시간이 지났습니다.', STATE_CHANGED: '사진을 낼 수 있는 상태가 아닙니다. 미션 화면에서 확인하세요.',
  CAPTURE_EXPIRED: '촬영 시간이 지났습니다. submit_photo를 다시 부르세요.', IDEMPOTENCY_CONFLICT: '같은 사진을 다른 미션에 냈습니다. 미션 화면에서 확인하세요.',
  UNSUPPORTED_MEDIA: '사진 형식은 JPEG·PNG·WebP만 받습니다.', BODY_TOO_LARGE: '사진은 4MB까지 받습니다.',
}

const untimedSeconds = 2147483647

/** Minutes left on a mission, or null for one without a time limit. */
function minutesLeft(deadlineAt: string, serverNow: string) {
  const seconds = (Date.parse(deadlineAt) - Date.parse(serverNow)) / 1000
  return seconds > untimedSeconds / 2 ? null : Math.max(0, Math.ceil(seconds / 60))
}

/**
 * Accepting a mission and sending its photo from the AI app (quest:play). Accepting starts the time limit as the game's 미션 수락 does;
 * the app has no location, so the mission is marked as received without one. Photos go to an operator, never to automatic approval.
 */
export function registerPlayTools(server: McpServer, origin: string, actor: TokenActor) {
  const { accountId } = actor, home = origin + '/'
  server.registerTool('accept_mission', {
    title: '미션 수락',
    description: '참가한 코스에서 게임의 코스 화면이 지금 보여 주는 다음 미션을 수락해 제한 시간을 시작합니다. 위치를 보내지 않으므로 그 미션은 위치 미확인 수락으로 표시됩니다. '
      + '답의 url은 미션 화면, cameraUrl은 그 미션의 촬영 화면입니다. 참가하지 않은 코스는 join_course로 먼저 참가하세요. find_courses가 돌려준 courseId만 쓰세요.' + showLink,
    _meta: secured('quest:read', 'quest:play'),
    inputSchema: z.strictObject({ courseId: uuid }),
    outputSchema: z.strictObject({
      outcome: z.enum(['accepted', 'open']), issueId: uuid, place: z.string().max(120), action: z.string().max(500),
      minutesLeft: z.number().int().nullable(), withoutLocation: z.boolean(), url: link, cameraUrl: link, courseUrl: link,
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ courseId }) => {
    const [course] = await mcpCourses(accountId, courseId)
    if (!course) return failed('UNKNOWN_COURSE', '그 ID의 코스가 없습니다. find_courses가 돌려준 courseId만 쓰세요.', { rejected: { courseId }, url: home })
    const courseUrl = origin + coursePath(course.id)
    if (!course.joined) return failed('NOT_JOINED', '아직 참가하지 않은 코스입니다. join_course로 먼저 참가하세요.', { url: courseUrl })
    const result = await acceptForAiApp(accountId, course.id, `mcp.${actor.grantId}.${course.id}`)
    if (result.outcome === 'no_candidate' || result.outcome === 'not_found') {
      return failed('NO_MISSION', '이 코스에서 지금 받을 미션이 없습니다. 코스 화면에서 확인하세요.', { url: courseUrl })
    }
    if (result.outcome === 'paused') return failed('ISSUANCE_PAUSED', '운영자가 새 미션 발급을 멈췄습니다. 잠시 뒤 다시 부르세요.', { url: courseUrl })
    if (!('issueId' in result)) return failed('OFFER_CHANGED', '그 사이 미션이 바뀌었습니다. accept_mission을 다시 부르세요.', { url: courseUrl })
    const quest = await ownedQuest(accountId, result.issueId)
    if (!quest) return failed('NO_MISSION', '미션을 읽지 못했습니다. 코스 화면에서 확인하세요.', { url: courseUrl })
    const url = origin + '/quests/' + result.issueId, left = minutesLeft(quest.deadlineAt, quest.serverNow)
    const value = { outcome: result.outcome === 'open' ? 'open' as const : 'accepted' as const, issueId: result.issueId, place: quest.place.slice(0, 120),
      action: quest.action.slice(0, 500), minutesLeft: left, withoutLocation: result.outcome === 'issued' || result.outcome === 'replayed', url,
      cameraUrl: url + '#camera', courseUrl }
    return answered(value, [(value.outcome === 'open' ? '이미 받은 미션입니다. ' : '미션을 수락했습니다. ') + quest.place, quest.action,
      left === null ? '제한 시간 없음' : `남은 시간 ${left}분`, '촬영 화면: ' + value.cameraUrl].join('\n'))
  })

  server.registerTool('submit_photo', {
    title: '사진 제출',
    description: '진행 중인 미션에 사진을 냅니다. image(base64 data와 mimeType: image/jpeg·image/png·image/webp, 4MB까지), imageUrl(https), '
      + 'file(ChatGPT가 넘기는 파일의 download_url) 가운데 하나를 보냅니다. 게임의 사진 검사(형식·크기)를 거치고, 자동 승인 없이 운영자가 심사합니다. '
      + '이미지를 넘길 수 없으면 답의 cameraUrl(그 미션의 촬영 화면)을 안내하세요. issueId를 빼면 진행 중인 미션 하나에 냅니다.' + showLink,
    _meta: { ...secured('quest:read', 'quest:play'), 'openai/fileParams': ['file'] },
    inputSchema: z.strictObject({
      issueId: uuid.optional(),
      image: z.strictObject({ data: z.string().min(16).max(6_000_000), mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']) }).optional(),
      imageUrl: z.string().max(2000).optional(),
      file: z.object({ download_url: z.string().max(4000), file_id: z.string().max(200).optional() }).optional(),
    }),
    outputSchema: z.strictObject({
      outcome: z.literal('received'), issueId: uuid, submissionId: uuid, acceptedAt: z.string().max(40), review: z.literal('operator'), url: link, cameraUrl: link,
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async ({ issueId, image, imageUrl, file }) => {
    // The mission: the one named, or the single open one.
    let id = issueId
    if (id) {
      const quest = await ownedQuest(accountId, id)
      if (!quest) return failed('UNKNOWN_MISSION', '그 ID의 미션이 없습니다. get_current_quest_brief로 진행 중인 미션을 확인하세요.', { url: home })
      if (!['issued', 'needs_resubmission'].includes(quest.state)) {
        return failed('NOT_OPEN', '사진을 낼 수 있는 미션이 아닙니다. 이미 냈거나 시간이 지났습니다.', { url: origin + '/quests/' + id })
      }
    } else {
      const brief = await currentQuestBrief(accountId)
      if (brief.status === 'multiple_active') return failed('MULTIPLE_ACTIVE', '진행 중인 미션이 여러 개입니다. issueId를 함께 보내세요.', { url: home })
      if (brief.status !== 'active_quest') return failed('NO_ACTIVE_QUEST', '진행 중인 미션이 없습니다. accept_mission으로 먼저 미션을 받으세요.', { url: home })
      id = brief.issueId
    }
    const url = origin + '/quests/' + id, cameraUrl = url + '#camera'
    let bytes: Buffer
    if (image) {
      bytes = Buffer.from(image.data, 'base64')
      if (!bytes.length || bytes.length > maxEvidenceBytes) return failed('BODY_TOO_LARGE', photoRefusals.BODY_TOO_LARGE, { url: cameraUrl, cameraUrl })
    } else if (file?.download_url || imageUrl) {
      try {
        bytes = await fetchPublicImage((file?.download_url ?? imageUrl)!, maxEvidenceBytes)
      } catch (error) {
        if (!(error instanceof ImageFetchRefused)) throw error
        return failed('IMAGE_UNREACHABLE', '사진 주소를 열지 못했습니다. 촬영 화면에서 찍어 내세요.', { url: cameraUrl, cameraUrl })
      }
    } else {
      return failed('IMAGE_REQUIRED', '사진을 넘길 수 없으면 촬영 화면에서 찍어 내세요.', { url: cameraUrl, cameraUrl })
    }
    // The same image sent again gets the same receipt.
    const key = 'mcp.' + createHash('sha256').update(bytes).digest('hex').slice(0, 40)
    try {
      const receipt = await submitAiPhoto(accountId, id, key, bytes, actor.clientId, { put: putEvidence, read: readEvidence })
      return answered({ outcome: 'received' as const, issueId: id, submissionId: receipt.submissionId, acceptedAt: receipt.acceptedAt,
        review: 'operator' as const, url, cameraUrl }, '사진 접수 완료. 운영자가 확인합니다.')
    } catch (error) {
      const code = error instanceof AiPhotoRefusal || error instanceof HttpError ? error.code : undefined
      if (code && photoRefusals[code]) return failed(code, photoRefusals[code], { url, cameraUrl })
      throw error
    }
  })
}
