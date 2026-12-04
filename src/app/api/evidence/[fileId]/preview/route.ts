import { ownedPreview } from '@/entities/evidence/web.server'
import { errorResponse, requireUuid } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  try {
    const actor = await requireActor()
    const { fileId } = await params
    const bytes = await ownedPreview(actor.accountId, requireUuid(fileId), actor.operatorVerified)
    return new Response(new Uint8Array(bytes), { headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
