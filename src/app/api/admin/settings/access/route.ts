import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { hashPassword } from '@/shared/server/password'
import { db } from '@/shared/server/postgres'
import { invalidateAccessVersion } from '@/shared/server/site-access/version'
import { isAccessPassword } from '@/shared/site-access/contract'

export async function PATCH(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const { password, confirmation, version } = await parseJsonBody(request, 4096)
    if (!isAccessPassword(password) || password !== confirmation ||
        typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version >= 2 ** 31) {
      throw new HttpError(400, 'INVALID_ACCESS_PASSWORD')
    }
    const { rows: [row] } = await db().query<{ version: number }>(
      'SELECT change_site_access_password($1, $2, $3) AS version', [actor.accountId, version, await hashPassword(password)])
    if (row.version < 0) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    if (!row.version) throw new HttpError(409, 'ACCESS_SETTINGS_CHANGED')
    invalidateAccessVersion()
    return json({ version: row.version })
  } catch (error) {
    return errorResponse(error)
  }
}
