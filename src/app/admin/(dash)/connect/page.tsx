import { notFound, redirect } from 'next/navigation'
import { OperatorConnections } from '@/features/operator-accounts'
import { ConnectAnswer } from '@/features/quest-mcp'
import { aiConnections, mcpConfig, readAuthorizationRequest, redirectFacts } from '@/features/quest-mcp/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export const metadata = { title: 'AI 연결' }

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

/**
 * The operator resource of the AI connection, approved on the operator site with its sign-in: an editor's AI app saves course drafts
 * for 12 hours. Without a request the page lists this operator's connections. [운영 MCP 초안 계약](../../../../../OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약)
 */
export default async function OperatorConnect({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const query = new URLSearchParams(Object.entries(await searchParams).flatMap(([key, value]) => [value].flat().map(one => [key, one]))).toString()
  const config = mcpConfig()
  const operator = await readOperator()
  if (query && config && !operator?.operatorVerified) redirect('/admin/login?next=' + encodeURIComponent('/admin/connect?' + query))
  const roles = operator?.operatorVerified ? await readOperatorRoles(operator.accountId) : []
  if (!operator?.operatorVerified || !roles.some(role => role === 'quest_editor' || role === 'quest_publisher')) notFound()
  if (!query) {
    const connections = config ? await aiConnections(operator.accountId) : []
    return <section className="sheet operator-sheet narrow">
      <h1>AI 연결</h1>
      {config ? <OperatorConnections connections={connections.map(item => ({ id: item.id, client: item.client, since: kst.format(new Date(item.createdAt)) }))} />
        : <p>운영 MCP가 꺼져 있습니다.</p>}
    </section>
  }
  if (!config) notFound()
  const read = await readAuthorizationRequest(config, new URLSearchParams(query)).catch(() => undefined)
  if (!read || 'error' in read || read.request.resource !== config.operatorResource) return <section className="sheet operator-sheet narrow">
    <h1>AI 연결</h1>
    <p role="status">연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요.</p>
  </section>
  const { request } = read, facts = redirectFacts(request.redirectUri)
  return <section className="sheet operator-sheet narrow connect">
    <h1>AI 연결</h1>
    <dl className="connect-facts">
      <dt>돌아갈 곳</dt><dd className="host">{facts.redirectHost}</dd>
      {request.clientHost && <><dt>앱 정보를 받은 곳</dt><dd>{request.clientHost}</dd></>}
      <dt>연결 기간</dt><dd>12시간 뒤 끝납니다</dd>
    </dl>
    {!facts.knownHost && <p role="alert">{facts.loopback ? '이 컴퓨터의 프로그램으로 돌아갑니다.' : 'Claude나 ChatGPT가 아닌 곳으로 돌아갑니다.'} 직접 연결을 시작한 앱인지 확인하세요.</p>}
    <p className="client"><strong>{request.clientName}</strong>(앱이 밝힌 이름, 확인하지 않음) 앱이 LocationQuest 운영 화면에 연결하려고 합니다.</p>
    <ConnectAnswer query={query} scopes={request.scope.split(' ')} />
    <p>게시, 사진 판정, 권한 변경은 운영 화면에서만 합니다. 연결은 운영 메뉴의 AI 연결에서 끊습니다.</p>
  </section>
}
