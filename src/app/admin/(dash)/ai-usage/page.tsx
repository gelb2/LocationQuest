import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { aiOutcomeLabel, aiRefusalLabel, aiToolName, aiUsageDays, aiUsageRoles, aiViaLabel } from '@/features/operator-ai-usage'
import { aiUsage } from '@/features/operator-ai-usage/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export const metadata = { title: 'AI 사용 기록' }

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
const summary = (args: Record<string, unknown>) => Object.keys(args).length ? JSON.stringify(args).slice(0, 160) : '없음'

/**
 * What participants did with AI through this server: tool calls from AI apps on /mcp and from the web chat, per tool and per member,
 * and the web chat's latest exchanges. ?member=<account> shows one member's exchanges and tool calls. The super administrator only.
 * [AI 사용 기록](../../../../../USER-LLM-CANON.md#ai-사용-기록)
 */
export default async function AiUsage({ searchParams }: { searchParams: Promise<{ days?: string; member?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => aiUsageRoles.includes(role))) notFound()
  const canReview = roles.includes('quest_reviewer')
  const asked = await searchParams
  const days = aiUsageDays.find(value => String(value) === asked.days) ?? 30
  const member = uuid.test(String(asked.member ?? '')) ? String(asked.member).toLowerCase() : null
  const { figures, tools, members, turns, calls, acts } = await aiUsage(days, member)
  const link = (to: { days?: number; member?: string | null }) => '/admin/ai-usage?' + new URLSearchParams(Object.entries({
    days: (to.days ?? days) === 30 ? '' : String(to.days ?? days), member: to.member === undefined ? member ?? '' : to.member ?? '',
  }).filter(([, value]) => value))
  const who = (row: { accountId: string | null; nickname: string | null }) => row.accountId ? row.nickname ?? '익명' : '로그인하지 않은 방문자'
  const name = member ? members[0]?.nickname ?? '익명' : null
  return <section className="sheet operator-sheet">
    {member && <nav aria-label="운영 경로"><Link href={link({ member: null })}>AI 사용 기록</Link></nav>}
    <h1>{member ? `AI 사용 기록 · ${name}` : 'AI 사용 기록'}</h1>
    <p>참가자가 AI 앱(Claude·ChatGPT 등의 MCP 연결)과 웹 AI 채팅에서 이 서버로 보낸 도구 호출과 채팅 질문·답입니다. AI 앱 안에서 나눈 대화는 이 서버로 오지 않습니다. 위치 좌표는 저장하지 않고, 기록은 90일 뒤 지웁니다. 참가자는 내 기록에서 자기 기록을 지웁니다.</p>
    <p className="links">{aiUsageDays.map(value => value === days ? <strong key={value}>최근 {value}일</strong>
      : <Link key={value} href={link({ days: value })}>최근 {value}일</Link>)}</p>
    <ul className="operator-list">
      <li>{`채팅 질문 ${figures.turns.toLocaleString('ko-KR')}개 · 대화 ${figures.conversations.toLocaleString('ko-KR')}개 · 도구 호출 ${figures.calls.toLocaleString('ko-KR')}번`}</li>
      {!member && <li>{`쓴 회원 ${figures.members.toLocaleString('ko-KR')}명 · 로그인하지 않은 방문자의 채팅 질문 ${figures.anonymousTurns.toLocaleString('ko-KR')}개`}</li>}
      {member && members.length > 0 && <li>{members[0].operator
        ? <Link href={'/admin/accounts?account=' + member}>운영자 계정 열기</Link>
        : <Link href={'/admin/members/' + member}>회원 정보 열기</Link>}</li>}
    </ul>

    <h2>도구별</h2>
    {tools.length ? <div className="scroll" tabIndex={0} role="region" aria-label="도구별 호출"><table className="outcomes">
      <thead><tr><th scope="col">도구</th><th scope="col">경로</th><th scope="col">호출</th><th scope="col">거절</th><th scope="col">실패</th><th scope="col">회원</th></tr></thead>
      <tbody>{tools.map(row => <tr key={row.tool + row.via}><th scope="row">{aiToolName(row.tool)} <code>{row.tool}</code></th><td>{aiViaLabel[row.via]}</td>
        <td>{row.calls}</td><td>{row.refused}</td><td>{row.failed}</td><td>{row.members}</td></tr>)}</tbody>
    </table></div> : <p>이 기간에 도구 호출이 없습니다.</p>}

    <h2>미션 수락·사진 제출</h2>
    {acts.length ? <div className="scroll" tabIndex={0} role="region" aria-label="미션 수락과 사진 제출"><table className="outcomes">
      <thead><tr><th scope="col">시각</th><th scope="col">회원</th><th scope="col">도구</th><th scope="col">경로</th><th scope="col">AI 앱</th><th scope="col">넘긴 조건</th><th scope="col">결과</th></tr></thead>
      <tbody>{acts.map((row, index) => <tr key={index}><th scope="row">{kst.format(new Date(row.at))}</th>
        <td>{row.accountId ? <Link href={link({ member: row.accountId })}>{row.nickname ?? '익명'}</Link> : '로그인하지 않은 방문자'}</td>
        <td>{aiToolName(row.tool)}</td><td>{aiViaLabel[row.via]}</td><td>{row.app ?? '없음'}</td><td><code>{summary(row.arguments)}</code></td>
        <td>{(aiOutcomeLabel[row.outcome] ?? row.outcome) + (row.code ? ` ${row.code}` : '')}</td></tr>)}</tbody>
    </table></div> : <p>이 기간에 AI로 미션을 수락하거나 사진을 낸 기록이 없습니다.</p>}
    {acts.length > 0 && <p>AI 앱으로 낸 사진은 사진 심사자가 판정합니다. {canReview && <Link href="/admin/submissions?from=ai">AI 앱 사진 심사 열기</Link>}</p>}

    {!member && <>
      <h2>회원별</h2>
      {members.length ? <div className="scroll" tabIndex={0} role="region" aria-label="회원별 사용"><table className="outcomes">
        <thead><tr><th scope="col">회원</th><th scope="col">채팅 질문</th><th scope="col">도구 호출</th><th scope="col">연결한 AI 앱</th><th scope="col">마지막 사용</th></tr></thead>
        <tbody>{members.map(row => <tr key={row.accountId}>
          <th scope="row"><Link href={link({ member: row.accountId })}>{row.nickname ?? '익명'}</Link>{row.operator && ' (운영자 계정)'}</th>
          <td>{row.turns}</td><td>{row.calls}</td><td>{row.apps.join(', ') || '없음'}</td><td>{kst.format(new Date(row.last))}</td></tr>)}</tbody>
      </table></div> : <p>이 기간에 AI를 쓴 회원이 없습니다.</p>}
      {members.length === 50 && <p>사용이 많은 50명까지 보입니다.</p>}
    </>}

    <h2>{member ? '채팅 대화' : '최근 채팅 대화'}</h2>
    {turns.length ? <ol className="operator-history">{turns.map((turn, index) => <li key={index}>
      <span>{member ? kst.format(new Date(turn.at)) : who(turn)}</span>
      <p><strong>질문</strong> {turn.question}</p>
      <p><strong>답</strong> {turn.answer}</p>
      {turn.tools.length > 0 && <p>{'부른 도구 · ' + turn.tools.map(item => `${aiToolName(item.tool)} ${aiOutcomeLabel[item.outcome] ?? item.outcome}${item.code ? ` ${item.code}` : ''}`).join(', ')}</p>}
      {turn.guard && (turn.guard.refused || turn.guard.replaced || turn.guard.rewritten || turn.guard.problems.length > 0) && <p>{'답 검사 · ' + [
        turn.guard.refused && `모델 전에 거절(${aiRefusalLabel[turn.guard.refused] ?? turn.guard.refused})`,
        turn.guard.replaced && `답을 정해진 문장으로 바꿈(${aiRefusalLabel[turn.guard.replaced] ?? turn.guard.replaced})`,
        turn.guard.rewritten && '한 번 다시 씀', turn.guard.problems.length > 0 && `남은 걸린 곳 ${turn.guard.problems.length}곳`,
      ].filter(Boolean).join(', ')}</p>}
      {turn.cards.length > 0 && <p>{'띄운 카드 · ' + turn.cards.map(card => `${aiToolName(card.tool)} ${summary(card.arguments)}`).join(', ')}</p>}
      <time dateTime={new Date(turn.at).toISOString()}>{kst.format(new Date(turn.at))}</time>
      <div>{`엔진 ${turn.engine} · 대화 ${turn.conversationId.slice(0, 8)}`}{!member && turn.accountId && <> · <Link href={link({ member: turn.accountId })}>이 회원의 기록</Link></>}</div>
    </li>)}</ol> : <p>이 기간에 채팅 대화가 없습니다. 웹 채팅의 답 엔진이 꺼져 있으면 질문이 저장되지 않고 단추·카드의 도구 호출만 남습니다.</p>}

    {member && <>
      <h2>도구 호출</h2>
      {calls.length ? <div className="scroll" tabIndex={0} role="region" aria-label="도구 호출"><table className="outcomes">
        <thead><tr><th scope="col">시각</th><th scope="col">도구</th><th scope="col">경로</th><th scope="col">AI 앱</th><th scope="col">넘긴 조건</th><th scope="col">결과</th></tr></thead>
        <tbody>{calls.map((row, index) => <tr key={index}><th scope="row">{kst.format(new Date(row.at))}</th><td>{aiToolName(row.tool)}</td>
          <td>{aiViaLabel[row.via]}</td><td>{row.app ?? '없음'}</td><td><code>{summary(row.arguments)}</code></td>
          <td>{(aiOutcomeLabel[row.outcome] ?? row.outcome) + (row.code ? ` ${row.code}` : '')}</td></tr>)}</tbody>
      </table></div> : <p>이 기간에 도구 호출이 없습니다.</p>}
    </>}
  </section>
}
