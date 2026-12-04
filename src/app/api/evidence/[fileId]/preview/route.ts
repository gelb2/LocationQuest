import { ownedPreview } from '@/entities/evidence/web.server'
import { errorResponse, requireUuid } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  try {
    const actor = await requireActor()
    const { fileId } = await params
    const small = new URL(request.url).searchParams.get('size') === 'small'
    const bytes = await ownedPreview(actor.accountId, requireUuid(fileId), actor.operatorVerified, small)
    return new Response(new Uint8Array(bytes), { headers: {
      'Content-Type': small ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
