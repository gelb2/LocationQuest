import { asKind, exportCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await superAdmin(request, false)
    const { searchParams } = new URL(request.url), format = searchParams.get('format') ?? 'json', kind = asKind(searchParams.get('kind'))
    const file = await exportCopy(format, kind)
    return new Response(file.body, { headers: {
      'Content-Type': file.type, 'Content-Disposition': `attachment; filename="argos-${kind === 'talk' ? 'talk' : 'copy'}.${format}"`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
