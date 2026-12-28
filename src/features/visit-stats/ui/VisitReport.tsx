import type { VisitCounts } from '@/shared/server/visits'
import { countryLabel, deviceLabel, limitLabel, sourceLabel } from '../labels'
import { DayChart } from './DayChart'
import { UsageReport } from './UsageReport'
import './visits.css'

const count = (value: number) => value.toLocaleString('ko-KR')
const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

function Shares({ title, rows, name }: { title: string; rows: { key: string; opens: number }[]; name: (key: string) => string }) {
  const all = rows.reduce((sum, row) => sum + row.opens, 0), shown = rows.slice(0, 8), rest = all - shown.reduce((sum, row) => sum + row.opens, 0)
  const lines = [...shown.map(row => ({ label: name(row.key), opens: row.opens })), ...(rest ? [{ label: `그 밖 ${rows.length - shown.length}곳`, opens: rest }] : [])]
  const most = Math.max(...lines.map(line => line.opens), 1)
  return <section className="admin-panel"><h3>{title}</h3>
    {lines.length ? <ul className="visit-shares">{lines.map(line => <li key={line.label}>
      <span>{line.label}</span><strong>{count(line.opens)}</strong><small>{(line.opens / all * 100).toFixed(1) + '%'}</small>
      {/* The content policy drops inline styles, so the length is an attribute. */}
      <svg aria-hidden="true"><rect width={`${line.opens / most * 100}%`} height="8" rx="2" /></svg>
    </li>)}</ul> : <p>이 기간에 방문이 없습니다.</p>}
  </section>
}

export function VisitReport({ counts, range }: { counts: VisitCounts; range: number }) {
  const { days, active, autos, limited } = counts
  const sum = (key: 'opens' | 'explore' | 'battle' | 'heavy') => days.reduce((total, day) => total + day[key], 0)
  const dates = days.map(day => day.day)
  const usage = new Map(counts.usage.days.map(row => [row.day, row]))
  const tiles = [
    ['DAU · 오늘', active.day, '오늘 모드에 들어간 브라우저'], ['WAU · 7일', active.week, '오늘까지 7일'], ['MAU · 30일', active.month, '오늘까지 30일'],
    [`방문 · ${range}일`, sum('opens'), '지도 화면을 연 횟수'], [`순 브라우저 · ${range}일`, counts.browsers, '지도 화면을 연 브라우저'],
  ] as const
  return <>
    <ul className="visit-tiles">{tiles.map(([label, value, detail]) => <li key={label} className="admin-panel"><span>{label}</span><strong>{count(value)}</strong><small>{detail}</small></li>)}</ul>
    <div className="visit-pair">
      <div className="admin-panel"><DayChart title="하루에 모드에 들어간 브라우저" days={dates} series={[{ key: 'players', label: '브라우저', tone: 'first', values: days.map(day => day.players) }]} /></div>
      <div className="admin-panel"><DayChart title="모드에 들어간 횟수" days={dates} series={[
        { key: 'explore', label: '일반모드', tone: 'first', values: days.map(day => day.explore) },
        { key: 'battle', label: '게임모드', tone: 'second', values: days.map(day => day.battle) }]} /></div>
    </div>
    <UsageReport counts={counts} range={range} />
    <h2>방문 경로와 환경</h2>
    <div className="visit-three">
      <Shares title="기기" rows={counts.devices} name={key => deviceLabel[key] ?? key} />
      <Shares title="유입" rows={counts.sources} name={key => sourceLabel[key] ?? key} />
      <Shares title="국가" rows={counts.countries} name={countryLabel} />
      <Shares title="브라우저 종류" rows={counts.families} name={key => key === 'unknown' ? '기존 기록' : key === 'other' ? '기타' : key} />
    </div>

    <h2>이상 접속</h2>
    <div className="visit-pair">
      <section className="admin-panel"><h3>{`자동 접속 의심 · ${range}일`}</h3>
        <table className="outcomes"><tbody>
          <tr><th scope="row">자동 조종 브라우저</th><td>{count(autos.driver)}번</td></tr>
          <tr><th scope="row">이름이 봇이나 프로그램</th><td>{count(autos.name)}번</td></tr>
          <tr><th scope="row">하루에 50번 이상 연 브라우저</th><td>{count(sum('heavy'))}개</td></tr>
        </tbody></table>
        <p>위 두 줄은 방문, 순 브라우저, DAU·WAU·MAU에서 뺐습니다. 셋째 줄은 날마다 따로 세어 더합니다.</p></section>
      <section className="admin-panel"><h3>요청 제한에 걸린 구간 · 24시간</h3>
        {limited.length ? <table className="outcomes"><thead><tr><th scope="col">요청</th><th scope="col">15분 구간 96개 가운데</th></tr></thead>
          <tbody>{limited.map(row => <tr key={row.action}><th scope="row">{limitLabel[row.action] ?? row.action}</th><td>{row.slots}개</td></tr>)}</tbody></table>
          : <p>제한에 걸린 요청이 없습니다.</p>}</section>
    </div>

    <details className="visit-table"><summary>날짜별 표</summary>
      <div className="scroll" tabIndex={0} role="region" aria-label="날짜별 방문"><table className="outcomes">
        <thead><tr><th scope="col">날짜</th><th scope="col">방문</th><th scope="col">순 브라우저</th><th scope="col">모드에 들어간 브라우저</th><th scope="col">일반모드</th><th scope="col">게임모드</th><th scope="col">50번 이상 연 브라우저</th>
          <th scope="col">방문별 기록</th><th scope="col">입장</th><th scope="col">활동(초)</th><th scope="col">따라가기</th><th scope="col">무장고</th></tr></thead>
        <tbody>{days.toReversed().map(day => <tr key={day.day}><th scope="row">{day.day}</th><td>{count(day.opens)}</td><td>{count(day.browsers)}</td><td>{count(day.players)}</td>
          <td>{count(day.explore)}</td><td>{count(day.battle)}</td><td>{count(day.heavy)}</td>
          {(['opens', 'entries', 'seconds', 'follow', 'armory'] as const).map(key => {
            const row = usage.get(day.day)
            return <td key={key}>{row ? count(row[key]) : '—'}</td>
          })}</tr>)}</tbody>
      </table></div></details>

    <h2>세는 방법</h2>
    <ul className="visit-notes">
      <li>DAU·WAU·MAU는 일반모드나 게임모드에 한 번이라도 들어간 브라우저 수입니다. 지도를 열고 바로 나간 브라우저는 뺍니다. 날짜는 한국 시간입니다.</li>
      <li>브라우저가 만든 무작위 번호의 해시로 셉니다. 한 사람이 기기 두 대를 쓰면 둘로, 사이트 자료를 지우면 새 브라우저로 셉니다.</li>
      <li>도시 이동과 그래픽 복구로 이어서 연 지도는 한 방문으로 셉니다. 새로고침과 다시 실행은 새 방문입니다. 한 방문에서 같은 모드에 여러 번 들어가도 한 번만 셉니다.</li>
      <li>IP, 브라우저 이름 전체, 앞 페이지 주소, 위치는 저장하지 않습니다. 기록은 90일 뒤 지웁니다.</li>
      <li>{`${kst.format(new Date(counts.at))}에 계산한 값입니다.`}</li>
    </ul>
  </>
}
