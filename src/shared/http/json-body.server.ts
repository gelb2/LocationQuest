import 'server-only'
import { HttpError } from './response'
import { readBoundedBody } from '@/shared/server/object-storage'

export async function parseJsonBody(request: Request, max: number): Promise<Record<string, unknown>> {
  const bytes = await readBoundedBody(request, max)
  try {
    const value: unknown = JSON.parse(bytes.toString('utf8'))
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error()
    return value as Record<string, unknown>
  } catch {
    throw new HttpError(400, 'INVALID_BODY')
  }
}
