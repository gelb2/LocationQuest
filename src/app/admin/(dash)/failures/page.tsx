import { notFound } from 'next/navigation'
import { screenFailures } from '@/features/screen-failures/web.server'
import { failureKinds, failureScreens } from '@/shared/failures'
import { hasRole, readOperator } from '@/shared/server/auth'
import { formatQuestTime } from '@/shared/ui/quest-time'

export const metadata = { title: '현장 오류' }

export default async function Failures() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const { totals, recent } = await screenFailures()
  return <section className="sheet operator-sheet">
    <h1>현장 오류</h1>
    <p className="facts">최근 30일 동안 참가자 화면에서 난 오류입니다.</p>
    {totals.length ? <>
      <table className="outcomes">
        <thead><tr><th scope="col">종류</th><th scope="col">오늘</th><th scope="col">7일</th><th scope="col">30일</th></tr></thead>
        <tbody>{totals.map(row => <tr key={row.kind}><th scope="row">{failureKinds[row.kind]}</th><td>{row.today}</td><td>{row.week}</td><td>{row.month}</td></tr>)}</tbody>
      </table>
      <h2>최근 기록</h2>
      <ul className="operator-list">{recent.map(row => <li key={row.kind + row.screen + row.browser + row.version + row.lastAt.getTime()}>
        <strong>{failureKinds[row.kind]}</strong> {row.times}번
        <div>{[failureScreens[row.screen], row.browser, row.version === 'other' ? '앱 다른 판' : '앱 ' + row.version.replace('T', ' ')].join(' · ')}</div>
        <div>마지막 {formatQuestTime(row.lastAt.toISOString())}</div>
      </li>)}</ul>
    </> : <p>저장된 오류가 없습니다.</p>}
  </section>
}
