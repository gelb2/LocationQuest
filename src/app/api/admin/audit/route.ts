import { readAudit, readAuditFilter } from '@/features/operator-audit/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Change, access and failed sign-in records for a super administrator, fifty at a time, newest first. Read only. */
export async function GET(request: Request) {
  try {
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const params = new URL(request.url).searchParams
    return json(await readAudit(actor.accountId, readAuditFilter(name => params.get(name))))
  } catch (error) {
    return errorResponse(error)
  }
}
