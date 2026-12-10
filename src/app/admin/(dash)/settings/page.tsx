import { notFound } from 'next/navigation'
import { SettingsForm, switchState } from '@/features/manage-operations'
import { operationsHistory, readOperationsSettings } from '@/features/manage-operations/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'
import { readAccessSettings } from '@/shared/server/site-access/version'
import { AccessSettingsForm } from './AccessSettingsForm'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

export default async function OperationsSettingsPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const [settings, history, access] = await Promise.all([readOperationsSettings(), operationsHistory(), readAccessSettings()])
  const now = switchState(settings)
  return <section className="sheet operator-sheet narrow">
    <h1>운영 스위치</h1>
    <p role="status" className={now.length ? 'state failed' : undefined}>{now.length ? '지금 ' + now.join(' · ') : '모든 기능이 평소대로 동작합니다.'}</p>
    {settings.updatedAt && <p>{`마지막 변경 ${kst.format(new Date(settings.updatedAt))} · 담당 ${settings.updatedBy ?? '이름 없음'}`}</p>}
    <SettingsForm settings={{ issuancePaused: settings.issuancePaused, reportsPaused: settings.reportsPaused,
      autoApprove: settings.autoApprove, revision: settings.revision }} />
    <h2>접근 암호</h2>
    <p>{`판본 ${access.version} · 마지막 변경 ${kst.format(access.changedAt)}`}</p>
    <AccessSettingsForm version={access.version} />
    <h2>최근 운영 스위치 변경</h2>
    {history.length ? <ol className="operator-history">{history.map(change => <li key={change.revision}>
      <span>{`판본 ${change.revision} · ${switchState(change).join(' · ') || '모두 평소대로'}`}</span>
      <p>{change.reason}</p>
      <time dateTime={new Date(change.changedAt).toISOString()}>{kst.format(new Date(change.changedAt))}</time>
      <div>{`담당 ${change.actorName}`}</div>
    </li>)}</ol> : <p>바꾼 기록이 없습니다.</p>}
  </section>
}
