import { notFound } from 'next/navigation'
import { systemChecks } from '@/features/operator-system/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

export const metadata = { title: '운영 점검' }

export default async function SystemCheckPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const checks = await systemChecks()
  const faults = checks.filter(check => check.ok === false).length
  return <section className="sheet operator-sheet narrow">
    <h1>운영 점검</h1>
    <p role="status" className={faults ? 'state failed' : 'state approved'}>{faults ? `확인할 것 ${faults}개` : '확인할 것이 없습니다.'}</p>
    <p>설정 값은 보여 주지 않고 이름과 형식만 확인합니다.</p>
    <ul className="operator-history">{checks.map(check => <li key={check.label}>
      <span className={check.ok === false ? 'state failed' : check.ok ? 'state approved' : 'state'}>{check.ok === false ? '확인 필요' : check.ok ? '정상' : '참고'}</span>
      <h2>{check.label}</h2>
      <p>{check.detail}</p>
      {check.todo && <p>{'할 일: ' + check.todo}</p>}
    </li>)}</ul>
  </section>
}
