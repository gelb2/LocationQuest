import 'server-only'
import { HttpError } from '@/shared/http/response'
import { questReadScope, tokenAccount, type McpConfig } from './authorization'

export function challenge(config: McpConfig, error?: 'insufficient_scope' | 'invalid_token') {
  return [`Bearer resource_metadata="${config.metadata}"`, `scope="${questReadScope}"`, error ? `error="${error}"` : '']
    .filter(Boolean).join(', ')
}

/** The read-only tool takes a token whose whole scope is quest:read; one that carries more is refused (PRD LQ-02). */
export async function mcpActor(config: McpConfig, request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
  const { accountId, scope } = await tokenAccount(config, request)
  if (scope.trim() !== questReadScope) throw new HttpError(403, 'INSUFFICIENT_SCOPE')
  return accountId
}
