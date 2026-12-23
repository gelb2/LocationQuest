import { exportCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await superAdmin(request, false)
    const format = new URL(request.url).searchParams.get('format') ?? 'json'
    const file = await exportCopy(format)
    return new Response(file.body, { headers: {
      'Content-Type': file.type, 'Content-Disposition': `attachment; filename="argos-copy.${format}"`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
