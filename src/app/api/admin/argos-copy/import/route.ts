import { importCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { limits } from '@/shared/argos-copy/contract.mjs'
import { errorResponse, json } from '@/shared/http/response'
import { readBoundedBody } from '@/shared/server/object-storage'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const actor = await superAdmin(request, true)
    const format = new URL(request.url).searchParams.get('format') ?? ''
    const done = await importCopy(actor, await readBoundedBody(request, limits.uploadBytes), format)
    return 'errors' in done ? json({ code: 'INVALID_FILE', ...done }, 400) : json(done, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
