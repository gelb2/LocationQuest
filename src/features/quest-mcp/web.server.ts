// 정본: [참가자 AI와 인가 서버](../../../USER-LLM-CANON.md#인가-서버) · [운영 MCP](../../../USER-LLM-CANON.md#운영-mcp)
import 'server-only'
// The MCP servers themselves (server/transport, server/operator-tools) are imported by their own routes only: pages that show a
// connection do not carry the MCP SDK.
export {
  aiConnectionPage, aiConnections, answerAuthorization, authorizationMetadata, draftScope, endAiConnection, issueTokens, mcpConfig, mcpForRequest,
  knownHosts, participantScope, personalScope, playScope, questJoinScope, questReadScope, readAuthorizationRequest, readForm, redirectFacts, registerClient, revokeToken,
  endAllAiConnections,
} from './server/authorization'
export { challenge, mcpActor, mcpGet, operatorActor, ScopeNeeded } from './server/access'
export { openly } from './server/open'
export { aiHistory, forgetAiHistory } from './server/ai-usage'
export { signupFirst } from './ui/scopes'
