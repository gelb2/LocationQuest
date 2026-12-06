import { notFound } from 'next/navigation'
import { EnrollmentForm, NewOperatorForm, RoleForm, type OperatorAccountRow } from '@/features/operator-accounts'
import { listOperatorAccounts, readOperatorAccount } from '@/features/operator-accounts/web.server'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { hasRole, readOperator } from '@/shared/server/auth'
import Link from '@/shared/ui/Link'

export const metadata = { title: '계정·권한' }

const when = (value: string) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short',
  timeZone: 'Asia/Seoul' }).format(new Date(value))

/** The roles given now, then any role no longer given (055 moved reward_admin with the others), which can only be revoked. */
const rolesOf = (row: OperatorAccountRow) => [...row.roles.map(role => operatorRoleLabel[role]), ...row.otherRoles.map(role => role + '(예전 역할)')].join(' · ')

const eventName = { created: '계정 만듦', password: '비밀번호를 비밀번호 명령으로 정함', moved: '참가자 계정의 권한을 옮겨 옴',
  authenticator: '인증 앱 등록 해제' } as const

/**
 * Operator accounts, apart from participants: the list, one account's roles, authenticator and records, and a new account.
 * Without a choice the page shows the super administrator's own account. [최고관리자 계정](../../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
 */
export default async function OperatorAccounts({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const asked = String((await searchParams).account ?? '').trim().slice(0, 100)
  const [accounts, account] = await Promise.all([listOperatorAccounts(actor.accountId), readOperatorAccount(actor.accountId, asked || actor.accountId)])
  return <section className="sheet operator-sheet">
    <h1>계정·권한</h1>
    <p>운영자 계정은 참가자 계정과 따로 있습니다. 아이디와 비밀번호로 <code>/admin/login</code>에서 로그인하고 인증 앱 코드로 한 번 더 확인합니다.</p>
    <table className="outcomes operator-accounts">
      <thead><tr><th scope="col">아이디</th><th scope="col">역할</th><th scope="col">비밀번호</th><th scope="col">인증 앱</th></tr></thead>
      <tbody>{accounts.map(row => <tr key={row.accountId} aria-current={row.accountId === account?.accountId ? 'true' : undefined}>
        <th scope="row"><Link href={'/admin/accounts?account=' + encodeURIComponent(row.username)}>{row.username}</Link>
          {row.accountId === actor.accountId && ' (내 계정)'}</th>
        <td>{rolesOf(row) || '없음'}</td>
        <td>{row.hasPassword ? '정함' : '아직 없음'}</td>
        <td>{row.enrolled ? '등록함' : '등록 전'}</td>
      </tr>)}</tbody>
    </table>
    {!account ? <p role="status">{`${asked} 운영자 계정이 없습니다.`}</p> : <>
      <h2>{account.accountId === actor.accountId ? `${account.username} · 내 계정` : account.username}</h2>
      <p>{rolesOf(account) || '부여된 운영 권한 없음'}</p>
      <RoleForm key={account.accountId} account={account} />
      <h3>비밀번호와 인증 앱</h3>
      <p>{account.hasPassword ? '비밀번호를 정했습니다.' : '비밀번호가 아직 없어 로그인할 수 없습니다. DB 소유자가 비밀번호 명령으로 정합니다.'}
        {' '}{account.enrolled ? '인증 앱을 등록했습니다.' : '인증 앱은 첫 로그인에서 등록합니다.'}</p>
      {account.accountId === actor.accountId ? <p>본인의 인증 앱은 다른 최고관리자가 해제합니다.</p>
        : <EnrollmentForm key={account.accountId} account={account} />}
      <h3>최근 권한 변경</h3>
      {account.audit.length ? <ol className="operator-history">{account.audit.map(event => <li key={event.version}>
        <span>{operatorRoleLabel[event.role] ?? event.role} {event.granted ? '부여' : '철회'}</span>
        <p>{event.reason}</p>
        <time dateTime={event.occurredAt}>{when(event.occurredAt)}</time>
        <div>{event.actorId ? `담당 ${event.actorName ?? event.actorId}` : 'DB 소유자'}</div>
      </li>)}</ol> : <p>권한 변경 기록이 없습니다.</p>}
      {account.events.length > 0 && <>
        <h3>계정 기록</h3>
        <ol className="operator-history">{account.events.map(event => <li key={event.key}>
          <span>{eventName[event.kind]}</span>
          <p>{event.reason}</p>
          <time dateTime={event.occurredAt}>{when(event.occurredAt)}</time>
          <div>{event.actorId ? `담당 ${event.actorName ?? event.actorId}` : 'DB 소유자'}</div>
        </li>)}</ol>
      </>}
    </>}
    <h2>운영자 계정 만들기</h2>
    <NewOperatorForm />
  </section>
}
