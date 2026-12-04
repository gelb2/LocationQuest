import { json } from '@/shared/http/response'
import { serviceHealth } from '@/shared/server/health'

export const runtime = 'nodejs'

export async function GET() {
  const health = await serviceHealth()
  return json(health, Object.values(health).every(Boolean) ? 200 : 503)
}
