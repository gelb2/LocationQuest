// The MCP of a deployment, before an AI app is pointed at it: the participant resource and the operator resource answer 401 with their
// documents, the authorization server is the game itself with PKCE, public clients, metadata document clients and registration.
// With LOCATIONQUEST_MCP_QA_BEARER (a participant token for a test account) it also lists the tools and reads the brief.
// 정본: [운영 후보 검사](../USER-LLM-CANON.md#운영-후보-검사)
import { pathToFileURL } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const protocol = '2025-11-25'
const briefTool = 'get_current_quest_brief'
const participantTools = ['accept_mission', 'check_plan', 'create_personal_course', 'find_courses', 'find_places', 'get_course', briefTool, 'join_course', 'submit_photo']

function httpsUrl(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('승인된 HTTPS 주소를 지정하세요.')
  }
  return url
}

function recognizedEndpoint(value, issuer, label) {
  let url
  try {
    url = httpsUrl(value)
  } catch {
    throw new Error(label + ' HTTPS 주소를 확인하세요.')
  }
  if (url.origin !== issuer.origin) throw new Error(label + ' 주소가 승인한 인가 서버 출처와 다릅니다.')
}

async function getJson(url, fetcher, label) {
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(label + ' 응답 상태 ' + response.status)
  try {
    return await response.json()
  } catch {
    throw new Error(label + ' JSON 응답을 확인하세요.')
  }
}

/** One protected resource: its document names it and the one authorization server, and a request without a token gets 401. */
async function checkResource(resource, metadataUrl, issuerIdentifier, scopes, exact, fetcher, label) {
  const info = await getJson(metadataUrl, fetcher, label + ' 보호 리소스')
  if (info === undefined) throw new Error(label + ' 보호 리소스 문서가 404입니다. MCP가 꺼져 있습니다(LOCATIONQUEST_MCP).')
  const listed = Array.isArray(info.scopes_supported) ? info.scopes_supported : []
  if (info.resource !== resource || !Array.isArray(info.authorization_servers) || info.authorization_servers.length !== 1 ||
      info.authorization_servers[0] !== issuerIdentifier || !scopes.every(scope => listed.includes(scope)) ||
      (exact && listed.length !== scopes.length)) {
    throw new Error(label + ' 보호 리소스 대상, 승인 인가 서버 또는 권한(' + scopes.join(' ') + ')을 확인하세요.')
  }
  const response = await fetcher(resource, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: protocol, capabilities: {}, clientInfo: { name: 'LocationQuest deployment probe', version: '1' } },
    }),
  })
  const challenge = response.headers.get('www-authenticate') ?? ''
  await response.body?.cancel()
  if (response.status !== 401 || !/\bBearer\b/iu.test(challenge) || !challenge.includes(`resource_metadata="${metadataUrl}"`)) {
    throw new Error(label + ' 토큰 없는 MCP 요청에 401과 보호 리소스 안내가 필요합니다.')
  }
  return info
}

export async function checkDiscovery(gameAddress, issuerIdentifier = new URL(gameAddress).origin, fetcher = fetch) {
  const game = httpsUrl(gameAddress)
  const issuer = httpsUrl(issuerIdentifier)
  if (game.pathname !== '/') throw new Error('게임 주소는 출처만 지정하세요.')
  const resource = game.origin + '/mcp', operatorResource = game.origin + '/mcp/operator'
  const metadataUrl = game.origin + '/.well-known/oauth-protected-resource/mcp'
  const participant = await checkResource(resource, metadataUrl, issuerIdentifier, ['quest:read'], false, fetcher, '참가자')
  // The same document at the root path, for apps that look there first.
  const root = await getJson(game.origin + '/.well-known/oauth-protected-resource', fetcher, '루트 보호 리소스')
  if (root?.resource !== participant.resource || root.authorization_servers?.[0] !== issuerIdentifier) {
    throw new Error('루트 보호 리소스 문서가 참가자 리소스 문서와 같아야 합니다.')
  }
  await checkResource(operatorResource, metadataUrl + '/operator', issuerIdentifier, ['cms:draft'], true, fetcher, '운영')

  const path = issuer.pathname.replace(/\/$/u, '')
  const oauth = await getJson(issuer.origin + '/.well-known/oauth-authorization-server' + path, fetcher, 'OAuth 발견')
    ?? await getJson(issuer.origin + path + '/.well-known/openid-configuration', fetcher, 'OpenID 발견')
  if (oauth?.issuer !== issuerIdentifier || !Array.isArray(oauth.code_challenge_methods_supported) ||
      !oauth.code_challenge_methods_supported.includes('S256') || !Array.isArray(oauth.response_types_supported) ||
      !oauth.response_types_supported.includes('code')) {
    throw new Error('인가 서버 식별자, PKCE S256 또는 승인 코드 지원을 확인하세요.')
  }
  if (!['quest:read', 'cms:draft'].every(scope => oauth.scopes_supported?.includes(scope))) {
    throw new Error('인가 서버의 권한 목록에 quest:read와 cms:draft가 필요합니다.')
  }
  if (!oauth.token_endpoint_auth_methods_supported?.includes('none')) throw new Error('비밀 없는 공개 클라이언트(none)를 받아야 합니다.')
  recognizedEndpoint(oauth.authorization_endpoint, issuer, '승인')
  recognizedEndpoint(oauth.token_endpoint, issuer, '토큰')
  recognizedEndpoint(oauth.revocation_endpoint, issuer, '철회')
  if (oauth.registration_endpoint !== undefined) recognizedEndpoint(oauth.registration_endpoint, issuer, '동적 클라이언트 등록')
  const cimd = oauth.client_id_metadata_document_supported === true
  if (!cimd && oauth.registration_endpoint === undefined) throw new Error('동적 클라이언트 등록 주소나 클라이언트 정보 문서 지원이 필요합니다.')
  return { resource, operatorResource, issuer: issuerIdentifier,
    registration: [cimd && 'CIMD', oauth.registration_endpoint !== undefined && 'DCR'].filter(Boolean).join('+') }
}

export function checkBrief(data) {
  if (!data || typeof data !== 'object') throw new Error('MCP 읽기 응답이 없습니다.')
  const keys = Object.keys(data).sort().join(',')
  // Every answer links the game: the mission or the first screen (url) and the record (recordUrl).
  const linked = [data.url, data.recordUrl].every(value => typeof value === 'string' && /^https?:\/\//u.test(value))
  if (data.status === 'active_quest' && keys === 'instructions,photoPoint,place,recordUrl,status,url' && linked &&
      [data.instructions, data.photoPoint, data.place].every(value => typeof value === 'string' && value.length)) {
    return data.status
  }
  if (keys === 'recordUrl,status,url' && linked && ['multiple_active', 'no_active_quest'].includes(data.status)) return data.status
  throw new Error('MCP 읽기 응답에 허용하지 않은 필드 또는 상태가 있습니다.')
}

/** The participant tools a test account's token lists, and the brief read with it. */
export function checkTools(tools) {
  const names = tools.map(tool => tool.name).sort()
  const brief = tools.find(tool => tool.name === briefTool)
  if (!brief || brief.annotations?.readOnlyHint !== true || names.some(name => !participantTools.includes(name))) {
    throw new Error('참가자 도구 목록을 확인하세요.')
  }
  return names.length
}

async function verifyTool(resource, token) {
  if (!/^[A-Za-z0-9._~+\/=-]{16,2048}$/u.test(token)) throw new Error('시험 토큰 형식을 확인하세요.')
  const client = new Client({ name: 'LocationQuest deployment probe', version: '1' })
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { Authorization: 'Bearer ' + token } },
    fetch: (input, init) => {
      const url = typeof input === 'string' || input instanceof URL ? new URL(input) : new URL(input.url)
      if (url.href !== resource) throw new Error('시험 토큰은 정해진 MCP 주소에서만 사용합니다.')
      return fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(5000) })
    },
  })
  try {
    await client.connect(transport)
    const count = checkTools((await client.listTools()).tools)
    const result = await client.callTool({ name: briefTool, arguments: {} })
    if (result.isError) throw new Error('읽기 도구 요청이 실패했습니다.')
    return { tools: count, brief: checkBrief(result.structuredContent) }
  } catch {
    // Provider errors may contain response bodies. Print only the test status.
    throw new Error('시험 토큰의 SDK 초기화, 도구 목록 또는 읽기 응답 검사가 실패했습니다.')
  } finally {
    await client.close().catch(() => {})
  }
}

async function main() {
  const [origin, issuer, ...extra] = process.argv.slice(2)
  if (!origin || extra.length) {
    throw new Error('사용법: node scripts/check-mcp-deployment.mjs HTTPS게임주소 [HTTPS인가서버주소, 없으면 게임 주소]')
  }
  const discovery = await checkDiscovery(origin, issuer)
  const token = process.env.LOCATIONQUEST_MCP_QA_BEARER
  const toolStatus = token ? await verifyTool(discovery.resource, token) : 'untested'
  console.log(JSON.stringify({ ...discovery, toolStatus }))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    await main()
  } catch (error) {
    console.error(error instanceof TypeError ? 'HTTPS 주소 또는 연결을 확인하세요.' : error.message)
    process.exitCode = 1
  }
}
