import { changeOperatorRole, readOperatorAccount } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const account = await readOperatorAccount(actor.accountId, requireUuid((await params).id))
    if (!account) throw new HttpError(404, 'NOT_FOUND')
    return json(account)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const body = await parseJsonBody(request, 4096)
    return json(await changeOperatorRole(actor.accountId, requireUuid((await params).id), body))
  } catch (error) {
    return errorResponse(error)
  }
}
