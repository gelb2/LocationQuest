import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { memberName, memberSignUp, memberSorts, memberStateLabel, memberViewRoles, type MemberSort } from '@/features/manage-members'
import { listMembers, memberPageSize } from '@/features/manage-members/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export const metadata = { title: '회원 관리' }

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

/**
 * Members, the participant accounts: nickname (an anonymous account reads 익명), how they joined, when, the last play, courses, score and
 * state, fifty a page, found by nickname and sorted by joining or the last play. [회원 관리](../../../../../OPERATOR-SECURITY-CANON.md#회원-관리)
 */
export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; page?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => memberViewRoles.includes(role))) notFound()
  const asked = await searchParams
  const search = String(asked.q ?? '').trim().slice(0, 40)
  const sort = (Object.hasOwn(memberSorts, String(asked.sort)) ? asked.sort : 'joined') as MemberSort
  const page = Math.max(0, Math.min(100_000, Number.parseInt(String(asked.page ?? '0'), 10) || 0))
  const { rows, total } = await listMembers({ search, sort, page })
  const first = page * memberPageSize
  const link = (to: number) => '/admin/members?' + new URLSearchParams(Object.entries({ q: search, sort: sort === 'joined' ? '' : sort, page: to ? String(to) : '' })
    .filter(([, value]) => value))
  return <section className="sheet operator-sheet">
    <h1>회원 관리</h1>
    <p>{`${search ? `‘${search}’ 회원` : '회원'} ${total.toLocaleString('ko-KR')}명`} · 게임 참가자 계정입니다. 운영자 계정은 계정·권한에 있습니다.</p>
    <form className="review-form operator-form report-filter" method="get" action="/admin/members">
      <label>닉네임 또는 계정 ID 앞자리<input type="search" name="q" defaultValue={search} maxLength={40} /></label>
      <label>정렬<select name="sort" defaultValue={sort}>{Object.entries(memberSorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button type="submit">회원 찾기</button>
    </form>
    {rows.length ? <div className="scroll" tabIndex={0} role="region" aria-label="회원 목록"><table className="outcomes members">
      <thead><tr><th scope="col">닉네임</th><th scope="col">가입 방식</th><th scope="col">가입일</th><th scope="col">마지막 활동</th>
        <th scope="col">참가 코스</th><th scope="col">점수(승인 미션)</th><th scope="col">상태</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.accountId}>
        <th scope="row"><Link href={'/admin/members/' + row.accountId}>{memberName(row)}</Link>{!row.nickname && <small>{' ' + row.accountId.slice(0, 8)}</small>}</th>
        <td>{memberSignUp(row)}</td><td>{kst.format(new Date(row.joinedAt))}</td><td>{kst.format(new Date(row.lastActive))}</td>
        <td>{row.courses}</td><td>{row.score}</td><td>{memberStateLabel[row.state]}</td>
      </tr>)}</tbody>
    </table></div> : <p>{search ? '찾는 회원이 없습니다.' : '회원이 없습니다.'}</p>}
    {rows.length > 0 && total > rows.length && <p>{`${first + 1}–${first + rows.length}번째`}</p>}
    {(page > 0 || first + rows.length < total) && <p className="back">
      {page > 0 && <a href={link(page - 1)}>이전 회원</a>}{page > 0 && first + rows.length < total && ' · '}
      {first + rows.length < total && <a href={link(page + 1)}>다음 회원</a>}
    </p>}
  </section>
}
