import { pathToFileURL } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const scope = 'quest:read'
const protocol = '2025-11-25'
const toolName = 'get_current_quest_brief'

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

export async function checkDiscovery(gameAddress, issuerIdentifier, fetcher = fetch) {
  const game = httpsUrl(gameAddress)
  const issuer = httpsUrl(issuerIdentifier)
  if (game.pathname !== '/') throw new Error('게임 주소는 출처만 지정하세요.')
  const resource = game.origin + '/mcp'
  const metadataUrl = game.origin + '/.well-known/oauth-protected-resource/mcp'
  const info = await getJson(metadataUrl, fetcher, '보호 리소스')
  if (info?.resource !== resource || !Array.isArray(info.authorization_servers) ||
      info.authorization_servers.length !== 1 || info.authorization_servers[0] !== issuerIdentifier || !Array.isArray(info.scopes_supported) ||
      !info.scopes_supported.includes(scope)) {
    throw new Error('보호 리소스 대상, 승인 인가 서버 또는 읽기 권한을 확인하세요.')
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
  if (response.status !== 401 || !/\bBearer\b/iu.test(challenge) ||
      !challenge.includes(`resource_metadata="${metadataUrl}"`)) {
    throw new Error('토큰 없는 MCP 요청에 401과 보호 리소스 안내가 필요합니다.')
  }

  const path = issuer.pathname.replace(/\/$/u, '')
  const oauth = await getJson(issuer.origin + '/.well-known/oauth-authorization-server' + path, fetcher, 'OAuth 발견')
    ?? await getJson(issuer.origin + path + '/.well-known/openid-configuration', fetcher, 'OpenID 발견')
  if (oauth?.issuer !== issuerIdentifier || !Array.isArray(oauth.code_challenge_methods_supported) ||
      !oauth.code_challenge_methods_supported.includes('S256') || !Array.isArray(oauth.response_types_supported) ||
      !oauth.response_types_supported.includes('code')) {
    throw new Error('인가 서버 식별자, PKCE S256 또는 승인 코드 지원을 확인하세요.')
  }
  recognizedEndpoint(oauth.authorization_endpoint, issuer, '승인')
  recognizedEndpoint(oauth.token_endpoint, issuer, '토큰')
  recognizedEndpoint(oauth.revocation_endpoint, issuer, '철회')
  recognizedEndpoint(oauth.introspection_endpoint, issuer, '토큰 상태 조회')
  if (oauth.client_id_metadata_document_supported !== true) {
    recognizedEndpoint(oauth.registration_endpoint, issuer, '동적 클라이언트 등록')
  }
  return { resource, issuer: issuerIdentifier, registration: oauth.client_id_metadata_document_supported === true ? 'CIMD' : 'DCR' }
}

export function checkBrief(data) {
  if (!data || typeof data !== 'object') throw new Error('MCP 읽기 응답이 없습니다.')
  const keys = Object.keys(data).sort().join(',')
  if (data.status === 'active_quest' && keys === 'instructions,photoPoint,place,status' &&
      [data.instructions, data.photoPoint, data.place].every(value => typeof value === 'string' && value.length)) {
    return data.status
  }
  if (keys === 'status' && ['multiple_active', 'no_active_quest'].includes(data.status)) return data.status
  throw new Error('MCP 읽기 응답에 허용하지 않은 필드 또는 상태가 있습니다.')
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
    const { tools } = await client.listTools()
    if (tools.length !== 1 || tools[0].name !== toolName || tools[0].annotations?.readOnlyHint !== true) {
      throw new Error('읽기 전용 미션 도구 한 개가 필요합니다.')
    }
    const result = await client.callTool({ name: toolName, arguments: {} })
    if (result.isError) throw new Error('읽기 도구 요청이 실패했습니다.')
    return checkBrief(result.structuredContent)
  } catch {
    // Provider errors may contain response bodies. Print only the test status.
    throw new Error('시험 토큰의 SDK 초기화, 도구 목록 또는 읽기 응답 검사가 실패했습니다.')
  } finally {
    await client.close().catch(() => {})
  }
}

async function main() {
  const [origin, issuer, ...extra] = process.argv.slice(2)
  if (!origin || !issuer || extra.length) {
    throw new Error('사용법: node scripts/check-mcp-deployment.mjs HTTPS게임주소 HTTPS인가서버주소')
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
