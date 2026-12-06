import 'server-only'
import { HttpError } from '@/shared/http/response'
import { draftScope, operatorReady, participantScope, questReadScope, tokenAccount, type McpConfig, type TokenActor } from './authorization'

/** RFC 6750 3 and RFC 9728 5.1: where the token comes from, the scope to ask for, and why the request was refused. */
export function challenge(config: McpConfig, error?: 'insufficient_scope' | 'invalid_token', scope = questReadScope, description?: string,
  metadata = config.metadata) {
  return [`Bearer resource_metadata="${metadata}"`, `scope="${scope}"`, error ? `error="${error}"` : '',
    description ? `error_description="${description.replace(/["\\]/gu, '')}"` : ''].filter(Boolean).join(', ')
}

/**
 * GET on an MCP address. A browser that opens it (HTML, not an event stream) goes to the guide screen: an empty 405 made iPhone Safari
 * save a 0 KB file named "mcp". Anything else is 405 with a JSON-RPC error; the tools need no GET stream.
 */
export function mcpGet(config: McpConfig, request: Request, guide: string) {
  const accept = request.headers.get('accept') ?? ''
  if (accept.includes('text/html') && !accept.includes('text/event-stream')) {
    return new Response(null, { status: 303, headers: { Location: config.origin + guide, 'Cache-Control': 'no-store' } })
  }
  return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Method not allowed: send MCP requests with POST.' } },
    { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'private, no-store' } })
}

/** A refusal that names the scope the AI host should ask the participant for (RFC 6750 3.1). */
export class ScopeNeeded extends HttpError {
  constructor(readonly scope: string) {
    super(403, 'INSUFFICIENT_SCOPE')
  }
}

/**
 * Origins a request may name (MCP Streamable HTTP: an invalid Origin gets 403): the game's own and the AI apps' sites. Neither app's
 * documents say whether its servers send one. A token is still needed, and mcpForRequest's Host check stops DNS rebinding.
 */
const appOrigins = ['https://claude.ai', 'https://claude.com', 'https://chatgpt.com']

function sameOrigin(config: McpConfig, request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== config.origin && !appOrigins.includes(origin)) throw new HttpError(403, 'ORIGIN_DENIED')
}

/** The participant tools take a token of quest:read with quest:join and course:personal or neither; any other scope is refused (PRD LQ-02). */
export async function mcpActor(config: McpConfig, request: Request): Promise<TokenActor> {
  sameOrigin(config, request)
  const actor = await tokenAccount(config, request)
  // A token with a scope this resource never grants is not one of its tokens: invalid_token, not insufficient_scope.
  if (participantScope(actor.scope) !== actor.scope.trim()) throw new HttpError(401, 'INVALID_TOKEN')
  return { ...actor, scope: actor.scope.trim() }
}

/**
 * The operator tools take a token of exactly cms:draft for the operator resource, checked on every call with the account behind it:
 * open (the token lookup) and an editorial role now. [운영 MCP](../../../../USER-LLM-CANON.md#운영-mcp)
 */
export async function operatorActor(config: McpConfig, request: Request): Promise<TokenActor> {
  sameOrigin(config, request)
  const actor = await tokenAccount(config, request, config.operatorResource)
  if (actor.scope.trim() !== draftScope) throw new HttpError(401, 'INVALID_TOKEN')
  if (!await operatorReady(actor.accountId)) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
  return actor
}
