import { notFound } from 'next/navigation'
import { findAccount } from '@/entities/account/web.server'
import { EnrollmentForm, RoleForm } from '@/features/operator-accounts'
import { readOperatorAccount } from '@/features/operator-accounts/web.server'
import { HttpError } from '@/shared/http/response'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { hasRole, readActor } from '@/shared/server/auth'

const when = (value: string) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short',
  timeZone: 'Asia/Seoul' }).format(new Date(value))

export default async function OperatorAccounts({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  // The field starts empty; without a search the page shows the super administrator's own account.
  const asked = String((await searchParams).account ?? '').trim()
  const account = await lookup(actor.accountId, asked || actor.accountId)
  return <section className="sheet operator-sheet narrow">
    <h1>운영 권한 관리</h1>
    <form className="review-form operator-form" action="/admin/accounts" method="get">
      <label>닉네임 또는 계정 ID<input name="account" required maxLength={36} defaultValue={asked} /></label>
      <button className="secondary" type="submit">계정 찾기</button>
    </form>
    {!account ? <p role="status">닉네임이나 계정 ID를 확인하세요.</p> : <>
      <h2>{`현재 권한 · ${account.accountId === actor.accountId ? '내 계정' : account.nickname ?? account.accountId}`}</h2>
      <p>{account.roles.length ? account.roles.map(role => operatorRoleLabel[role]).join(' · ') : '부여된 운영 권한 없음'}</p>
      <RoleForm key={account.accountId} account={account} />
      <h2>인증 앱</h2>
      {!account.nickname ? <p>닉네임을 등록하지 않은 계정입니다. 인증 앱 대신 OpenID Connect 운영 로그인을 씁니다.</p> : <>
        <p>{account.enrolled ? '등록함' : account.codeExpiresAt ? `등록 전 · 등록 코드는 ${when(account.codeExpiresAt)}까지 쓸 수 있음`
          : '등록 전 · 쓸 수 있는 등록 코드 없음'}</p>
        {account.accountId === actor.accountId ? <p>본인의 인증 앱은 다른 최고관리자가 해제합니다.</p>
          : <EnrollmentForm key={account.accountId} account={account} />}
      </>}
      <h2>최근 권한 변경</h2>
      {account.audit.length ? <ol className="operator-history">{account.audit.map(event => <li key={event.version}>
        <span>{operatorRoleLabel[event.role]} {event.granted ? '부여' : '철회'}</span>
        <p>{event.reason}</p>
        <time dateTime={event.occurredAt}>{when(event.occurredAt)}</time>
        <div>{event.actorId ? `담당 ${event.actorName ?? event.actorId}` : '최초 등록'}</div>
      </li>)}</ol> : <p>권한 변경 기록이 없습니다.</p>}
      {account.enrollments.length > 0 && <>
        <h2>인증 앱 기록</h2>
        <ol className="operator-history">{account.enrollments.map(event => <li key={event.id}>
          <span>{event.removed ? '인증 앱 등록 해제 · 등록 코드 발급' : '등록 코드 발급'}</span>
          <p>{event.reason}</p>
          <time dateTime={event.occurredAt}>{when(event.occurredAt)}</time>
          <div>{event.actorId ? `담당 ${event.actorName ?? event.actorId}` : 'DB 소유자'}</div>
        </li>)}</ol>
      </>}
    </>}
  </section>
}

async function lookup(actor: string, target: string) {
  try {
    const id = await findAccount(target)
    return id ? await readOperatorAccount(actor, id) : null
  } catch (error) {
    if (error instanceof HttpError && [400, 404].includes(error.status)) return null
    throw error
  }
}
