import Link from 'next/link'
import { notFound } from 'next/navigation'
import { findAccount } from '@/entities/account/web.server'
import { RoleForm } from '@/features/operator-accounts'
import { readOperatorAccount } from '@/features/operator-accounts/web.server'
import { HttpError } from '@/shared/http/response'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function OperatorAccounts({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const target = (await searchParams).account ?? actor.accountId
  const account = await lookup(actor.accountId, target)
  return <section className="sheet">
    <Link href="/admin">운영 관리</Link>
    <h1>운영 권한 관리</h1>
    <form className="review-form operator-form" action="/admin/accounts" method="get">
      <label>닉네임 또는 계정 ID<input name="account" required maxLength={36} defaultValue={target} /></label>
      <button className="secondary" type="submit">계정 찾기</button>
    </form>
    {!account ? <p role="status">닉네임이나 계정 ID를 확인하세요.</p> : <>
      <h2>현재 권한</h2>
      <p>{account.roles.length ? account.roles.map(role => operatorRoleLabel[role]).join(' · ') : '부여된 운영 권한 없음'}</p>
      <RoleForm key={account.accountId} account={account} />
      <h2>최근 권한 변경</h2>
      {account.audit.length ? <ol className="operator-history">{account.audit.map(event => <li key={event.version}>
        <span>{operatorRoleLabel[event.role]} {event.granted ? '부여' : '철회'}</span>
        <p>{event.reason}</p>
        <time dateTime={event.occurredAt}>{new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short',
          timeZone: 'Asia/Seoul' }).format(new Date(event.occurredAt))}</time>
        <div>{event.actorId ?? '최초 등록'}</div>
      </li>)}</ol> : <p>권한 변경 기록이 없습니다.</p>}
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
