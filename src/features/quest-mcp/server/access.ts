import 'server-only'
import { HttpError } from '@/shared/http/response'
import { participantScope, questReadScope, tokenAccount, type McpConfig } from './authorization'

export function challenge(config: McpConfig, error?: 'insufficient_scope' | 'invalid_token', scope = questReadScope) {
  return [`Bearer resource_metadata="${config.metadata}"`, `scope="${scope}"`, error ? `error="${error}"` : '']
    .filter(Boolean).join(', ')
}

/** A refusal that names the scope the AI host should ask the participant for (RFC 6750 3.1). */
export class ScopeNeeded extends HttpError {
  constructor(readonly scope: string) {
    super(403, 'INSUFFICIENT_SCOPE')
  }
}

/** The participant tools take a token of quest:read, or quest:read with quest:join; any other scope is refused (PRD LQ-02). */
export async function mcpActor(config: McpConfig, request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
  const { accountId, scope, client } = await tokenAccount(config, request)
  // A token with a scope this resource never grants is not one of its tokens: invalid_token, not insufficient_scope.
  if (participantScope(scope) !== scope.trim()) throw new HttpError(401, 'INVALID_TOKEN')
  return { accountId, scope: scope.trim(), client }
}
