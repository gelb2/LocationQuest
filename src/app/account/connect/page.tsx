import { notFound, redirect } from 'next/navigation'
import { reopenableAccount } from '@/entities/quest/server/reopenable-account'
import { AccountForm } from '@/features/anonymous-account'
import { ConnectAnswer, scopeName, signupFirst } from '@/features/quest-mcp'
import { mcpConfig, readAuthorizationRequest, redirectFacts } from '@/features/quest-mcp/web.server'
import { readActor } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { fullGame } from '@/shared/service'
import { Say, SayTitle } from '@/shared/ui/Say'

const snsNames: Record<string, string> = { google: 'Google', kakao: '카카오' }

export const metadata = { title: 'AI 연결', robots: { index: false } }

/**
 * Where an AI app's authorization request lands: the app's name, the address its answer goes to, and the one permission.
 * [연결 화면과 내 기록](../../../../USER-LLM-CANON.md#연결-화면과-내-기록)
 */
export default async function Connect({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  // The query first: it makes the page per request, so MCP turned on after the build is read when the page is asked for.
  const query = new URLSearchParams(Object.entries(await searchParams).flatMap(([key, value]) => [value].flat().map(one => [key, one]))).toString()
  const config = mcpConfig()
  if (!config) notFound()
  // The operator resource is approved on the operator site with its own sign-in.
  if (new URLSearchParams(query).get('resource') === config.operatorResource) redirect('/admin/connect?' + query)
  const read = await readAuthorizationRequest(config, new URLSearchParams(query)).catch(() => undefined)
  // A bad request is shown here and never sent back to an address it names (MCP 기술 검토 H1).
  if (!read || 'error' in read) return <section className="sheet connect">
    <SayTitle text="AI 연결" />
    <h1><Say text="AI 연결" /></h1>
    <p role="status"><Say text="연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요." /></p>
  </section>
  const actor = await readActor(), { request } = read, facts = redirectFacts(request.redirectUri)
  if (!fullGame() && request.resource !== config.operatorResource) {
    // While the game is paused connecting makes the account when this browser has none, and allows reading and personal courses only.
    return <div className="s-page s-connect">
      <SayTitle text="AI 연결" />
      <h1><Say text="AI 연결" /></h1>
      <dl className="s-facts">
        <dt><Say text="돌아갈 곳" /></dt><dd className="s-host">{facts.redirectHost}</dd>
        {request.clientHost && <><dt><Say text="앱 정보를 받은 곳" /></dt><dd>{request.clientHost}</dd></>}
      </dl>
      {!facts.knownHost && <p role="alert"><Say text={facts.loopback ? '이 컴퓨터의 프로그램으로 돌아갑니다.' : 'Claude나 ChatGPT가 아닌 곳으로 돌아갑니다.'} /> <Say text="직접 연결을 시작한 앱인지 확인하세요." /></p>}
      <p><Say text="{APP}(앱이 밝힌 이름, 확인하지 않음) 앱이 LocationQuest에 연결하려고 합니다." values={{ APP: <strong>{request.clientName}</strong> }} /></p>
      <p className="s-lede"><Say text={actor ? '이 브라우저의 기록에 연결합니다.' : '연결하면 이 앱이 쓸 기록을 새로 만들고 이 브라우저에도 엽니다. 회원가입은 없습니다.'} /></p>
      <ConnectAnswer query={query} scopes={request.scope.split(' ').filter(scope => scope === 'quest:read' || scope === 'course:personal')} />
      <p><Say text="연결은 {COURSES}에서 끊습니다." values={{ COURSES: <a href="/account"><Say text="내 코스" /></a> }} /></p>
    </div>
  }
  // An account with neither a nickname nor an SNS sign-in lives only in this browser, so it is not connected.
  const named = !!actor && await reopenableAccount(actor.accountId)
  const asked = request.scope.split(' '), back = '/account/connect?' + query, sns = webSignInConfig()
  const operator = request.resource === config.operatorResource
  const signIn = <>
    <AccountForm mode="login" next={back} />
    {sns && <form method="post" action={'/api/session/start?next=' + encodeURIComponent(back)}>
      <button className="secondary wide" type="submit">{snsNames[sns.snsType] ?? 'SNS'}로 로그인</button></form>}
  </>
  return <section className="sheet connect">
    <h1>AI 연결</h1>
    {/* The host the answer goes to comes first, once (MCP 기술 검토 H1). */}
    <dl className="connect-facts">
      <dt>돌아갈 곳</dt><dd className="host">{facts.redirectHost}</dd>
      {request.clientHost && <><dt>앱 정보를 받은 곳</dt><dd>{request.clientHost}</dd></>}
      {operator && <><dt>연결 기간</dt><dd>12시간 뒤 끝납니다</dd></>}
    </dl>
    {!facts.knownHost && <p role="alert">{facts.loopback ? '이 컴퓨터의 프로그램으로 돌아갑니다.' : 'Claude나 ChatGPT가 아닌 곳으로 돌아갑니다.'} 직접 연결을 시작한 앱인지 확인하세요.</p>}
    <p className="client"><strong>{request.clientName}</strong>(앱이 밝힌 이름, 확인하지 않음) 앱이 {operator ? 'LocationQuest 운영 화면에' : '내 LocationQuest 기록에'} 연결하려고 합니다.</p>
    {!named && <dl className="connect-facts"><dt>허락하는 일</dt><dd>{scopeName(request.scope)}</dd></dl>}
    {named ? <>
      <ConnectAnswer query={query} scopes={asked} />
      <p>{operator ? '게시, 사진 판정, 권한 변경은 운영 화면에서만 합니다.' : '장소 건너뛰기는 게임에서만 합니다. AI 앱으로 낸 사진은 운영자가 확인합니다.'} 연결은 내 기록에서 끊습니다.</p>
    </> : actor ? <>
      <p role="status">{signupFirst}</p>
      {signIn}
    </> : <>
      <p>게임 기록이 있는 계정으로 로그인한 뒤 연결합니다.</p>
      {signIn}
    </>}
  </section>
}
