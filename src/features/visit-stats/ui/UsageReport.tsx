// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import type { VisitCounts } from '@/shared/server/visits'
import { deviceLabel } from '../labels'
import { DayChart } from './DayChart'

const count = (value: number) => value.toLocaleString('ko-KR')
const percent = (part: number, all: number) => all ? (100 * part / all).toFixed(1) + '%' : '—'
const buttons = { view2d: '2D 환경', view3d: '3D 환경', armory: '무장고' }

export function UsageReport({ counts, range }: { counts: VisitCounts; range: number }) {
  const { modes, active, usage } = counts
  const rows = [['전체', active], ['일반모드', modes.explore], ['게임모드', modes.battle]] as const
  const sum = (key: 'opens' | 'entries' | 'seconds') => usage.days.reduce((total, day) => total + day[key], 0)
  const opens = sum('opens'), entries = sum('entries'), seconds = sum('seconds')
  const first = usage.days.at(-1)?.day
  const dates = counts.days.map(day => day.day)
  return <>
    <div className="usage-panels">
      <section className="admin-panel"><h3>모드별 이용 · 순 브라우저 수</h3>
        <table className="outcomes"><thead><tr><th scope="col">모드</th><th scope="col">오늘</th><th scope="col">7일</th><th scope="col">30일</th></tr></thead>
          <tbody>{rows.map(([label, values]) => <tr key={label}><th scope="row">{label}</th>
            <td>{count(values.day)}</td><td>{count(values.week)}</td><td>{count(values.month)}</td></tr>)}</tbody>
        </table>
        <p>두 모드를 모두 쓴 브라우저도 전체에서는 한 번만 셉니다.</p>
      </section>
      <section className="admin-panel"><h3>재방문율 · 어제까지 30일</h3>
        <table className="outcomes"><thead><tr><th scope="col">첫 입장 후</th><th scope="col">대상 브라우저</th><th scope="col">당일 재입장</th><th scope="col">비율</th></tr></thead>
          <tbody>{counts.returns.map(row => <tr key={row.day}><th scope="row">{row.day}일</th>
            <td>{count(row.eligible)}</td><td>{count(row.returned)}</td><td>{percent(row.returned, row.eligible)}</td></tr>)}</tbody>
        </table>
        <p>90일 기록에서 찾은 첫 입장일에 1일·7일·30일을 더한 날이 집계 기간에 들면 대상입니다.</p>
      </section>
    </div>
    <h2>날짜별 방문 · 최근 {range}일</h2>
    <div className="visit-pair">
      <div className="admin-panel"><DayChart title="전체 기록" days={dates} series={[
        { key: 'opens', label: '방문', tone: 'first', values: counts.days.map(day => day.opens) },
        { key: 'browsers', label: '순 브라우저', tone: 'second', values: counts.days.map(day => day.browsers) }]} /></div>
      <section className="admin-panel usage-detail"><h3>입장과 활동 · 방문별 기록</h3>
        <dl>{[
          ['방문', count(opens) + '건'], ['입장한 방문', count(entries) + '건'], ['입장률', percent(entries, opens)],
          ['이탈 추정', percent(opens - entries, opens)], ['총 활동 시간', count(seconds) + '초'],
          ['입장당 평균', entries ? (seconds / entries).toFixed(1) + '초' : '—'],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p>모드가 2초간 보이면 입장입니다. 입장이 없는 방문에는 대기와 전송 누락도 포함됩니다.</p>
      </section>
    </div>
    <p>{first ? `입장과 활동, 단추 사용, 프레임 속도는 선택한 기간 중 ${first}부터 쌓인 방문별 기록으로 계산합니다.` : '이 기간에는 방문별 기록이 없습니다.'}</p>
    <div className="usage-panels">
      <section className="admin-panel"><h3>단추 사용 · {range}일</h3>
        <table className="outcomes"><thead><tr><th scope="col">단추</th><th scope="col">누른 횟수</th><th scope="col">누른 방문</th><th scope="col">순 브라우저</th><th scope="col">입장 대비</th></tr></thead>
          <tbody>{usage.actions.map(row => <tr key={row.key}><th scope="row">{buttons[row.key]}</th>
            <td>{count(row.times)}</td><td>{count(row.entries)}</td><td>{count(row.browsers)}</td><td>{percent(row.entries, entries)}</td></tr>)}</tbody>
        </table><p>입장한 방문 {count(entries)}건 중 한 번 이상 누른 비율입니다.</p>
      </section>
      <section className="admin-panel"><h3>기기별 프레임 속도 · {range}일</h3>
        {usage.performance.length ? <table className="outcomes"><thead><tr><th scope="col">기기</th><th scope="col">프레임 수</th><th scope="col">FPS(초당)</th><th scope="col">25ms 초과율</th></tr></thead>
          <tbody>{usage.performance.map(row => <tr key={row.device}><th scope="row">{deviceLabel[row.device] ?? row.device}</th>
            <td>{count(row.frames)}</td><td>{(1000 * row.frames / row.ms).toFixed(1)}</td><td>{percent(row.slow, row.frames)}</td></tr>)}</tbody>
        </table> : <p>이 기간에 측정한 프레임이 없습니다.</p>}
      </section>
    </div>
  </>
}
