import { personalCourses } from '@/entities/quest/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

// The participant's personal courses for My records. [개인 코스](../../../../../USER-LLM-CANON.md#개인-코스)
export async function GET() {
  try {
    return json({ courses: await personalCourses((await requireActor()).accountId) })
  } catch (error) {
    return errorResponse(error)
  }
}
