// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
import 'server-only'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { coursePath } from '@/entities/quest/course-facts'
import { acceptForAiApp, mcpCourses, ownedQuest } from '@/entities/quest/web.server'
import type { TokenActor } from './authorization'
import { answered, failed, link, secured, showLink, uuid } from './course-tools'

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
}
