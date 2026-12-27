'use client'
import { useState } from 'react'
import { defaults, fixed, limits, originIds, placeIds, planIds } from '@/shared/argos-course/contract.mjs'
import { kilometres, planLengths } from '@/shared/argos-course/lengths.mjs'
import { hongdaeFirst } from '@/shared/argos-course/order.mjs'
import { CourseVersions } from '@/shared/ui/CourseVersions'
import { useCourseSave } from '@/shared/ui/course-save'
import '@/shared/ui/course-editor.css'
import type { ArgosCourse, ArgosCoursePage, PlanId } from '../contract'

const placeLabel: Record<string, string> = {
  euljiro_3ga: '을지로3가', hongdae_daeheung: '홍대입구', daeheung_dong: '대흥동', sillim_dong: '신림동', han_river_park: '한강공원', gangnam_teheran: '강남 테헤란로', anam_korea_univ: '안암',
  sinchon_yonsei_univ: '신촌', samcheong_dong: '삼청동', seongsu_dong: '성수동', itaewon: '이태원', magok_district: '마곡', hoegi_kyunghee_univ: '회기',
}
const planLabel: Record<PlanId, string> = { short: '짧은 길', middle: '중간 길', long: '긴 길' }
const kindLabels = ['전차', '장갑차', '헬기', '전투기']
const plans = planIds as PlanId[]
type Wave = ArgosCourse['waves'][number]

function Route({ id, stops, length, longer, wrong, onChange }: { id: PlanId; stops: string[]; length: string; longer?: string; wrong?: string; onChange: (stops: string[]) => void }) {
  // 대흥동은 홍대입구를 따라다닌다. 나머지의 차례만 바꾸고 다시 붙인다.
  const free = stops.filter(stop => stop !== fixed.next), end = free.length - 1
  const swap = (index: number) => onChange(hongdaeFirst(free.map((stop, i) => i === index ? free[index + 1] : i === index + 1 ? free[index] : stop)))
  const last = stops.length - 1, left = placeIds.filter(place => !stops.includes(place))
  return <section className="admin-panel course-group" aria-label={planLabel[id]}>
    <h3>{`${planLabel[id]} · ${stops.length}곳 · ${length}`}</h3>
    {longer && <p className="course-longer">{longer}</p>}
    {wrong && <p className="course-wrong" role="alert">{wrong}</p>}
    <ol className="course-stops">{stops.map((stop, index) => {
      const name = placeLabel[stop], at = free.indexOf(stop), held = at < 1 || at === end
      return <li key={stop}><span>{`${index + 1}. ${name}`}</span>{!held && <>
        <button type="button" className="course-step" aria-label={name + ' 위로'} disabled={at === 1} onClick={() => swap(at - 1)}>↑</button>
        <button type="button" className="course-step" aria-label={name + ' 아래로'} disabled={at === end - 1} onClick={() => swap(at)}>↓</button>
        {stop !== fixed.scan && <button type="button" className="course-step" aria-label={name + ' 빼기'} onClick={() => onChange(stops.filter(other => other !== stop))}>×</button>}
      </>}</li>
    })}</ol>
    {left.length > 0 && <><p className="course-note">넣을 장소</p><div className="course-choices">{left.map(place => <button key={place} type="button"
      onClick={() => onChange([...stops.slice(0, last), place, stops[last]])}>{'+ ' + placeLabel[place]}</button>)}</div></>}
  </section>
}

export function ArgosCourseEditor({ page }: { page: ArgosCoursePage }) {
  const [course, setCourse] = useState(page.course)
  const { busy, message, save, wrong } = useCourseSave('/api/admin/argos-course')
  const dirty = JSON.stringify(course) !== JSON.stringify(page.course)
  const change = (next: Partial<ArgosCourse>) => setCourse({ ...course, ...next })
  const lengths = planLengths(course)
  // 다음 길보다 긴 길에만 있다.
  const longer = Object.fromEntries(lengths.map(({ id, over }, i) => [id, over > 0 ? `${planLabel[plans[i + 1]]}보다 ${over < 100 ? '조금' : kilometres(over)} 깁니다.` : undefined]))
  const flipped = plans.filter(id => longer[id]).map(id => `${planLabel[id]}이 ${longer[id]}`).join(' ')
  const wave = (index: number, next: Partial<Wave>) => change({ waves: course.waves.map((row, i) => i === index ? { ...row, ...next } : row) })
  const units = (index: number, group: 'first' | 'second', kind: number, value: number) =>
    wave(index, { [group]: course.waves[index][group].map((n, i) => i === kind ? value : n) })
  const number = (label: string, value: number, onChange: (value: number) => void, [low, high]: number[], invalid?: string) => <input type="number" inputMode="numeric" aria-label={label}
    aria-invalid={Boolean(invalid)} min={low} max={high} value={Number.isFinite(value) ? value : ''} onChange={event => onChange(event.target.value === '' ? NaN : Number(event.target.value))} />
  return <div className="course-editor">
    <section className="admin-panel course-group">
      <h2>출발</h2>
      <h3 id="course-origin">출발지</h3>
      <div className="course-choices" role="group" aria-labelledby="course-origin">{originIds.map(place => <button key={place} type="button"
        aria-pressed={course.origin === place} onClick={() => change({ origin: place })}>{placeLabel[place]}</button>)}</div>
      <p className="course-note">탐색에서 투입하면 지도가 보던 곳이 먼저입니다. 다음 회차는 을지로3가에서 출발합니다.</p>
      <h3 id="course-auto">입력이 없을 때 가는 길</h3>
      <div className="course-choices" role="group" aria-labelledby="course-auto">{plans.map(id => <button key={id} type="button" aria-pressed={course.autoPlan === id}
        onClick={() => change({ autoPlan: id })}>{planLabel[id]}</button>)}</div>
      <label className="course-seconds">입력을 기다리는 시간(초){number('입력을 기다리는 시간(초)', course.autoSeconds, autoSeconds => change({ autoSeconds }), limits.seconds, wrong('autoSeconds'))}</label>
      {wrong('autoSeconds') && <p className="course-wrong" role="alert">{wrong('autoSeconds')}</p>}
    </section>

    <div><h2>길</h2><p className="course-note">세 길은 을지로3가에서 시작해 신림동에서 끝납니다. 홍대입구는 필수 스캔 장소라 뺄 수 없고, 바로 다음은 언제나 대흥동입니다. {`거리는 ${placeLabel[course.origin]}에서 출발해 신림동까지 잰 값입니다.`}</p></div>
    <div className="course-routes">{plans.map((id, i) => <Route key={id} id={id} stops={course.plans[id]} length={kilometres(lengths[i].metres)} longer={longer[id]} wrong={wrong('plans.' + id)} onChange={stops => change({ plans: { ...course.plans, [id]: stops } })} />)}</div>

    <section className="admin-panel course-group">
      <h2>웨이브</h2>
      <p className="course-note">{`서울과 광주 전투에 함께 씁니다. 난이도 6은 6웨이브부터 이어집니다. 두 무리를 합쳐 ${kindLabels.map((name, i) => `${name} ${limits.kinds[i]}기`).join(', ')}까지 넣습니다.`}</p>
      <div className="course-waves" tabIndex={0} role="region" aria-label="난이도별 편성"><table>
        <thead><tr><th scope="col" rowSpan={2}>난이도</th><th scope="colgroup" colSpan={4}>첫 무리</th><th scope="colgroup" colSpan={4} className="course-second">둘째 무리</th>
          <th scope="col" rowSpan={2} className="course-second">합계</th><th scope="col" rowSpan={2}>동시 주공격</th><th scope="col" rowSpan={2}>체력(%)</th></tr>
        <tr>{['first', 'second'].flatMap(group => kindLabels.map((name, i) => <th key={group + name} scope="col" className={group === 'second' && !i ? 'course-second' : undefined}>{name}</th>))}</tr></thead>
        <tbody>{course.waves.map((row, index) => {
          const error = wrong('waves.' + index), total = [...row.first, ...row.second].reduce((sum, n) => sum + n, 0)
          return [<tr key={index}><th scope="row">{index + 1}</th>
            {(['first', 'second'] as const).flatMap(group => row[group].map((n, kind) => <td key={group + kind} className={group === 'second' && !kind ? 'course-second' : undefined}>
              {number(`난이도 ${index + 1} ${group === 'first' ? '첫' : '둘째'} 무리 ${kindLabels[kind]}`, n, value => units(index, group, kind, value), [0, limits.kinds[kind]], error)}</td>))}
            <td className="course-second">{Number.isFinite(total) ? total : ''}</td>
            <td>{number(`난이도 ${index + 1} 동시 주공격`, row.slots, slots => wave(index, { slots }), limits.slots, error)}</td>
            <td>{number(`난이도 ${index + 1} 체력(%)`, Math.round(row.health * 100), percent => wave(index, { health: percent / 100 }), limits.health.map(n => n * 100), error)}</td></tr>,
          error && <tr key={index + 'wrong'}><td colSpan={12} className="course-wrong" role="alert">{error}</td></tr>]
        })}</tbody>
      </table></div>
    </section>

    <div className="course-bar">
      <p role="status">{message || flipped + (flipped && ' ') + (dirty ? '저장하지 않은 값이 있습니다.' : page.revision ? `${page.revision}번 기록을 쓰고 있습니다.` : '기본값을 쓰고 있습니다.')}</p>
      <button type="button" disabled={!dirty || busy} onClick={() => setCourse(page.course)}>되돌리기</button>
      <button type="button" className="course-primary" disabled={!dirty || busy} onClick={() => save({ baseRevision: page.revision, course })}>저장</button>
    </div>
    <CourseVersions versions={page.versions} onLoad={version => setCourse(version.course)} onDefault={() => setCourse(defaults)} />
  </div>
}
