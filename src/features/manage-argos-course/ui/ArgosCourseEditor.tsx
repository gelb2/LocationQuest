'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { defaults, fixed, limits, originIds, placeIds, planIds } from '@/shared/argos-course/contract.mjs'
import { hongdaeFirst } from '@/shared/argos-course/order.mjs'
import { courseErrors, courseFrom, everyCourse, limits as ownLimits, openCourses } from '@/shared/argos-course/own.mjs'
import { CourseEditorAccess } from '@/shared/ui/CourseEditorAccess'
import { CourseVersions } from '@/shared/ui/CourseVersions'
import { useCourseSave, type CourseSave } from '@/shared/ui/course-save'
import '@/shared/ui/course-editor.css'
import type { ArgosCourse, ArgosCoursePage, OwnCourse, OwnPlace, PlanId } from '../contract'
import { useArgosMap } from './argos-map'
import { CourseMap } from './CourseMap'
import { answersIn, lengthOf, longerPlans, newCourse, newPlace, questions, routeKey, sending, spotKey, standing, trouble, withoutPlace, type View } from './draft'
import { NameFields } from './NameFields'
import { PlaceCard } from './PlaceCard'
import './argos-course.css'

const placeLabel: Record<string, string> = {
  euljiro_3ga: '을지로3가', hongdae_daeheung: '홍대입구', daeheung_dong: '대흥동', sillim_dong: '신림동', han_river_park: '한강공원', gangnam_teheran: '강남 테헤란로', anam_korea_univ: '안암',
  sinchon_yonsei_univ: '신촌', samcheong_dong: '삼청동', seongsu_dong: '성수동', itaewon: '이태원', magok_district: '마곡', hoegi_kyunghee_univ: '회기',
}
const planLabel: Record<PlanId, string> = { short: '짧은 길', middle: '중간 길', long: '긴 길' }
const kindLabels = ['전차', '장갑차', '헬기', '전투기']
const plans = planIds as PlanId[]
type Wave = ArgosCourse['waves'][number]

interface RouteProps {
  id: string; title: string; stops: string[]; length: string; longer?: string; wrong?: string; placeLabel: Record<string, string>; places: string[]
  onChange: (stops: string[]) => void; onLook: () => void; onRetry?: () => void; children: ReactNode
}
/** 길 하나. 저장소의 길과 만든 코스가 같은 판을 쓰고, `children`은 이름이나 숨기기 단추다. */
function Route({ id, title, stops, length, longer, wrong, placeLabel, places, onChange, onLook, onRetry, children }: RouteProps) {
  // 대흥동은 홍대입구를 따라다닌다. 나머지의 차례만 바꾸고 다시 붙인다.
  const free = stops.filter(stop => stop !== fixed.next), end = free.length - 1
  const swap = (index: number) => onChange(hongdaeFirst(free.map((stop, i) => i === index ? free[index + 1] : i === index + 1 ? free[index] : stop)))
  const last = stops.length - 1, left = [...placeIds, ...places].filter(place => !stops.includes(place))
  return <section className="admin-panel course-group" id={'course-' + id} aria-label={title}>
    <h3>{`${title} · ${stops.length}곳 · ${length}`}</h3>
    {children}
    {longer && <p className="course-longer">{longer}</p>}
    {wrong && <p className="course-wrong" role="alert">{wrong}{onRetry && <> <button type="button" onClick={onRetry}>다시 재기</button></>}</p>}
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
    <div className="course-choices"><button type="button" onClick={onLook}>지도에서 길 보기</button></div>
  </section>
}

const text = (course: ArgosCourse) => JSON.stringify({ ...course, legs: undefined })

/** 코스와 새 장소, 지도의 답. 저장할 수 있는지와 까닭을 함께 낸다. */
function useCourse(page: ArgosCoursePage, editable: boolean) {
  const [course, setCourse] = useState(page.course), [answers, setAnswers] = useState(() => answersIn(page.course)), [gone, setGone] = useState<OwnCourse[]>([])
  const [picking, setPicking] = useState(''), [focus, setFocus] = useState<{ route?: string; place?: string; turn: number }>(), asked = useRef(new Set<string>())
  const change = (next: Partial<ArgosCourse>) => setCourse(kept => ({ ...kept, ...next }))
  const changePlace = (id: string, next: Partial<OwnPlace>) => change({ places: course.places.map(place => place.id === id ? { ...place, ...next } : place) })
  const map = useArgosMap(at => { if (editable) { changePlace(picking, { coords: { lat: at[0], lng: at[1] } }); setPicking('') } }), { ask, show, pick } = map
  const names = useMemo(() => ({ ...placeLabel, ...Object.fromEntries(course.places.map(({ id, name }) => [id, name.trim() || '이름 없는 장소'])) }) as Record<string, string>, [course.places])
  const titles = useMemo(() => ({ ...planLabel, ...Object.fromEntries(course.courses.map(({ id, name }) => [id, name.trim() || '이름 없는 코스'])) }) as Record<string, string>, [course.courses])
  const asking = useMemo(() => questions(course, answers), [course, answers]), next = useMemo(() => sending(course, answers), [course, answers]), problems = useMemo(() => courseErrors(next), [next])
  useEffect(() => {
    for (const [key, question] of asking) {
      if (asked.current.has(key)) continue
      asked.current.add(key)
      void ask(question).then(found => { asked.current.delete(key); setAnswers(kept => ({ ...kept, [key]: found })) })
    }
  }, [asking, ask])
  const view = useMemo<View>(() => {
    const stops = everyCourse(course).find(({ id }) => id === focus?.route)?.stops, coords = course.places.find(({ id }) => id === focus?.place)?.coords
    return { places: course.places, turn: focus?.turn, ...(coords && { at: [coords.lat, coords.lng] }), ...(stops && { route: { origin: course.origin, stops } }) }
  }, [course, focus])
  useEffect(() => { show(view) }, [view, show])
  const setPick = (id: string) => { setPicking(id); pick(Boolean(id)) }
  return {
    course, change, changePlace, answers, asking, next, problems, names, titles, map, picking, setPick, focus, gone, setGone,
    look: (part: { route?: string; place?: string }) => setFocus({ ...part, turn: (focus?.turn ?? 0) + 1 }),
    retry: (key: string) => setAnswers(kept => Object.fromEntries(Object.entries(kept).filter(([one]) => one !== key))),
    open(given: ArgosCourse) { setCourse(given); setAnswers(kept => ({ ...kept, ...answersIn(given) })); setGone([]); setPick(''); setFocus(undefined) },
  }
}
type CourseState = ReturnType<typeof useCourse>

/** 저장소의 세 길과 만든 코스. */
function Routes({ state, wrong, onRemove }: { state: CourseState; wrong: (field: string) => string | undefined; onRemove: (row: OwnCourse) => void }) {
  const { course, change, answers, names, titles, look, retry } = state, longer = longerPlans(course, answers, titles)
  const common = (id: string, stops: string[], field: string) => {
    const lost = trouble(course, { id, stops }, answers, names), key = routeKey(course, stops)
    return { id, title: titles[id], stops, length: lengthOf(course, { id, stops }, answers).text, wrong: lost ?? wrong(field), placeLabel: names, places: course.places.map(place => place.id),
      onLook: () => look({ route: id }), ...(answers[key]?.reason && { onRetry: () => retry(key) }) }
  }
  const own = (id: string, next: Partial<OwnCourse>) => change({ courses: course.courses.map(row => row.id === id ? { ...row, ...next } : row) })
  const held = (id: string) => course.autoPlan === id && <p className="course-note">입력이 없을 때 가는 길이라 숨기거나 지우면 저장할 수 없습니다.</p>
  return <div className="course-routes">
    {plans.map(id => <Route key={id} {...common(id, course.plans[id], 'plans.' + id)} longer={longer[id]} onChange={stops => change({ plans: { ...course.plans, [id]: stops } })}>
      <label className="check"><input type="checkbox" checked={!course.hidden.includes(id)} onChange={event => change({ hidden: event.target.checked ? course.hidden.filter(other => other !== id) : [...course.hidden, id] })} />게임에 공개</label>
      {held(id)}
      <div className="course-choices"><button type="button" disabled={course.plans[id].join() === defaults.plans[id].join()} onClick={() => change({ plans: { ...course.plans, [id]: [...defaults.plans[id]] } })}>처음 길로 되돌리기</button></div>
    </Route>)}
    {course.courses.map(row => <Route key={row.id} {...common(row.id, row.stops, row.id + '.stops')} onChange={stops => own(row.id, { stops })}>
      <NameFields id={row.id} name={row.name} words={row.words} wrong={wrong} onChange={next => own(row.id, next)} />
      <label className="check"><input type="checkbox" checked={row.shown} onChange={event => own(row.id, { shown: event.target.checked })} />게임에 공개</label>
      {held(row.id)}
      <div className="course-choices"><button type="button" onClick={() => onRemove(row)}>코스 지우기</button></div>
    </Route>)}
  </div>
}

/** 운영자가 더한 장소. */
function Places({ state, wrong }: { state: CourseState; wrong: (field: string) => string | undefined }) {
  const { course, change, changePlace, answers, titles, picking, setPick, look, retry } = state
  return <section className="course-group">
    <div className="course-head"><h2>새 장소</h2><span className="course-note">{`${course.places.length} / ${ownLimits.places}곳`}</span>
      <button type="button" disabled={course.places.length >= ownLimits.places} onClick={() => change({ places: [...course.places, newPlace()] })}>장소 만들기</button></div>
    <p className="course-note">만든 장소는 코스마다 &lsquo;넣을 장소&rsquo;에 나옵니다. 저장하면 아르고스 문구 화면에 이 장소의 말풍선과 티커 자리가 생깁니다. 글을 넣지 않은 장소에서는 말풍선과 티커가 나오지 않습니다.</p>
    {wrong('places') && <p className="course-wrong" role="alert">{wrong('places')}</p>}
    <ol className="course-tours">{course.places.map(place => <PlaceCard key={place.id} place={place} courses={everyCourse(course).filter(({ stops }) => stops.includes(place.id)).map(({ id }) => titles[id])} found={answers[spotKey(place)]}
      picking={picking === place.id} wrong={wrong} onChange={next => changePlace(place.id, next)} onPick={() => setPick(picking === place.id ? '' : place.id)} onLook={() => look({ place: place.id })}
      onRetry={() => retry(spotKey(place))} onRemove={() => { change(withoutPlace(course, place.id)); if (picking === place.id) setPick('') }} />)}</ol>
  </section>
}

export function ArgosCourseEditor({ page, owner }: { page: ArgosCoursePage; owner: string }) {
  const access = useCourseSave('/api/admin/argos-course', owner, page.revision)
  return <CourseEditorAccess access={access} href="/admin/argos-course"><ArgosDraft page={page} access={access} /></CourseEditorAccess>
}

function ArgosDraft({ page, access }: { page: ArgosCoursePage; access: CourseSave }) {
  const { lock, busy, message, save, wrong: refused } = access
  const state = useCourse(page, !lock && !busy), { course, change, answers, asking, next, problems, names, titles, map, picking, focus, gone, setGone, open } = state
  const [checked, setChecked] = useState(false), [mapOn, setMapOn] = useState(false), [made, setMade] = useState(''), tools = useRef<HTMLDivElement>(null)
  const dirty = text(course) !== text(page.course)
  // 자동 투입의 코스와 목록 전체의 까닭은 곧바로, 칸마다의 까닭은 저장을 누른 뒤에 보인다.
  const wrong = (field: string) => (checked || ['autoPlan', 'courses', 'places'].includes(field) ? problems.find(problem => problem.field === field)?.message : undefined) ?? refused(field)
  if ((asking.size || picking || focus) && !mapOn) setMapOn(true)
  useEffect(() => { if (focus || picking) tools.current?.scrollIntoView({ block: 'end' }) }, [focus, picking])
  useEffect(() => { if (made) document.getElementById('course-' + made)?.scrollIntoView({ block: 'center' }) }, [made])
  // 다음 길보다 긴 길에만 있다.
  const longer = longerPlans(course, answers, titles)
  const lost = everyCourse(course).map(row => [titles[row.id], trouble(course, row, answers, names)]).find(([, why]) => why)
  const flipped = plans.filter(id => longer[id]).map(id => `${planLabel[id]}이 ${longer[id]}`).join(' ')
  const wave = (index: number, next: Partial<Wave>) => change({ waves: course.waves.map((row, i) => i === index ? { ...row, ...next } : row) })
  const units = (index: number, group: 'first' | 'second', kind: number, value: number) =>
    wave(index, { [group]: course.waves[index][group].map((n, i) => i === kind ? value : n) })
  function create() {
    const row = newCourse()
    change({ courses: [...course.courses, row] }); setMade(row.id)
  }
  function remove(row: OwnCourse) { change({ courses: course.courses.filter(({ id }) => id !== row.id) }); setGone([...gone, row]) }
  function bringBack(row: OwnCourse) { setGone(gone.filter(other => other !== row)); change({ courses: [...course.courses, { ...row, stops: standing(course, row.stops) }] }) }
  function load(given: ArgosCourse) { open(given); setChecked(false) }
  function send() {
    setChecked(problems.length > 0)
    if (!problems.length) { void save({ course: next }); return }
    const [first, second] = problems[0].field.split('.')
    document.getElementById('course-' + (first === 'plans' ? second : first.startsWith('auto') ? 'auto' : first))?.scrollIntoView({ block: 'center' })
  }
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
      <div className="course-choices" role="group" aria-labelledby="course-auto">{openCourses(course).map(({ id }) => <button key={id} type="button" aria-pressed={course.autoPlan === id}
        onClick={() => change({ autoPlan: id })}>{titles[id]}</button>)}</div>
      {wrong('autoPlan') && <p className="course-wrong" role="alert">{wrong('autoPlan')}</p>}
      <label className="course-seconds">입력을 기다리는 시간(초){number('입력을 기다리는 시간(초)', course.autoSeconds, autoSeconds => change({ autoSeconds }), limits.seconds, wrong('autoSeconds'))}</label>
      {wrong('autoSeconds') && <p className="course-wrong" role="alert">{wrong('autoSeconds')}</p>}
    </section>

    <div><h2>길</h2><p className="course-note">세 길은 을지로3가에서 시작해 신림동에서 끝납니다. 홍대입구는 필수 스캔 장소라 뺄 수 없고, 바로 다음은 언제나 대흥동입니다. {`거리는 ${placeLabel[course.origin]}에서 출발해 신림동까지 잰 값입니다.`}</p></div>
    <div className="course-head"><p className="course-note">{`만든 코스 ${course.courses.length} / ${ownLimits.courses}개. 만든 코스도 을지로3가에서 시작해 홍대입구와 대흥동을 지나 신림동에서 끝납니다.`}</p>
      <button type="button" disabled={course.courses.length >= ownLimits.courses} onClick={create}>코스 만들기</button></div>
    {wrong('courses') && <p className="course-wrong" role="alert">{wrong('courses')}</p>}
    <Routes state={state} wrong={wrong} onRemove={remove} />
    {gone.length > 0 && <section className="admin-panel course-group"><h2>지운 코스</h2>
      <p className="course-note">저장하면 게임에서 빠집니다. 저장한 뒤에는 저장한 기록에서 되살립니다.</p>
      <ul className="course-versions">{gone.map(row => <li key={row.id}><span>{row.name || '이름 없는 코스'}</span><button type="button" onClick={() => bringBack(row)}>되살리기</button></li>)}</ul></section>}

    <div ref={tools} className="course-group argos-tools">{mapOn && <CourseMap map={map} asking={asking.size} onReopen={map.reopen} />}</div>
    <Places state={state} wrong={wrong} />

    <section className="admin-panel course-group" id="course-waves">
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
      <p role="status">{lost ? lost.join(': ') : asking.size ? `지도에서 찻길 ${asking.size}곳을 재는 중입니다. 다 재면 저장할 수 있습니다.` : checked && problems.length ? '고칠 칸이 있습니다: ' + problems[0].message : wrong('autoPlan') || message || flipped + (flipped && ' ') + (dirty ? '저장하지 않은 값이 있습니다.' : page.revision ? `${page.revision}번 기록을 쓰고 있습니다.` : '기본값을 쓰고 있습니다.')}</p>
      <button type="button" disabled={!dirty || busy} onClick={() => load(page.course)}>되돌리기</button>
      <button type="button" className="course-primary" disabled={!dirty || busy || asking.size > 0 || Boolean(lost)} onClick={send}>저장</button>
    </div>
    <CourseVersions versions={page.versions} onLoad={version => load(version.course)} onDefault={() => load(courseFrom(defaults))} />
  </div>
}
