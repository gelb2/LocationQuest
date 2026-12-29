'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { defaults, limits, openOn, storedBytes, tourErrors, type Stop, type TourList } from '@/shared/seoul-tours/contract.mjs'
import { CourseVersions } from '@/shared/ui/CourseVersions'
import { CourseEditorAccess } from '@/shared/ui/CourseEditorAccess'
import { useCourseSave, type CourseSave } from '@/shared/ui/course-save'
import '@/shared/ui/course-editor.css'
import type { ToursPage, TourVersion } from '../contract'
import { AddStop } from './AddStop'
import { draftsOf, isBuilt, missingPairs, newDraft, originalOf, pairKey, pairs, removedIds, sending, walkOf, walksIn, type Draft, type Walks } from './draft'
import { reasons, TourCard } from './TourCard'
import { TourMap } from './TourMap'
import { useTourMap } from './tour-map'
import './tours.css'

/** 지운 저장소 코스. 되살리면 저장소가 정한 값이다. */
const goneIn = ({ list, places }: Pick<ToursPage, 'list' | 'places'>) => (list.removed ?? []).map(id => originalOf(id, places)).filter((tour): tour is Draft => Boolean(tour))

/** 지도에서 찾지 못한 두 장소의 첫 짝. 있으면 저장하지 않는다. */
function lostWalk(tours: Draft[], places: ToursPage['places'], walks: Walks) {
  for (const tour of tours) for (const [from, to] of pairs(tour.stops)) {
    const found = isBuilt(places, from, to) ? undefined : walkOf(walks, from, to)
    if (found && 'reason' in found) return `${tour.title || '새 코스'}: ${from.name}에서 ${to.name}까지 걷는 길을 찾지 못했습니다. ${reasons[found.reason]} 장소를 빼거나 순서를 바꾸세요.`
  }
}

export function SeoulToursEditor({ page, owner }: { page: ToursPage; owner: string }) {
  const access = useCourseSave('/api/admin/tours', owner, page.revision)
  return <CourseEditorAccess access={access} href="/admin/tours"><ToursDraft page={page} access={access} /></CourseEditorAccess>
}

function ToursDraft({ page, access }: { page: ToursPage; access: CourseSave }) {
  const { places, today } = page
  const [tours, setTours] = useState(() => draftsOf(page.list, places)), [gone, setGone] = useState(() => goneIn(page))
  const [walks, setWalks] = useState(() => walksIn(page.list)), [checked, setChecked] = useState(false), [note, setNote] = useState('')
  const [adding, setAdding] = useState(''), [picking, setPicking] = useState(false), [spot, setSpot] = useState(''), [mapOn, setMapOn] = useState(false), [looks, setLooks] = useState(0)
  const { lock, busy, message, save, readVersion, wrong } = access, asked = useRef(new Set<string>()), tools = useRef<HTMLDivElement>(null)
  const map = useTourMap(useCallback((at: number[]) => { if (!lock && !busy) { setSpot(at.join(', ')); setPicking(false) } }, [lock, busy])), { ask, pick } = map

  const missing = useMemo(() => missingPairs(tours, places, walks), [tours, places, walks]), lost = useMemo(() => lostWalk(tours, places, walks), [tours, places, walks])
  const next = useMemo(() => sending(tours, removedIds(gone), places, walks), [tours, gone, places, walks])
  const first = useMemo(() => JSON.stringify(sending(draftsOf(page.list, places), page.list.removed ?? [], places, walksIn(page.list))), [page, places])
  const written = useMemo(() => ({ text: JSON.stringify(next), bytes: storedBytes(next) }), [next]), dirty = written.text !== first
  const problems = useMemo(() => checked ? tourErrors(next, (from, to) => isBuilt(places, from, to)) : [], [checked, next, places])
  const wrongIn = (field: string) => problems.find(problem => problem.field === field)?.message ?? wrong(field)
  if ((missing.length || adding) && !mapOn) setMapOn(true)
  useEffect(() => {
    for (const [from, to] of missing) {
      const key = pairKey(from, to)
      if (asked.current.has(key)) continue
      asked.current.add(key)
      void ask({ leg: [from.at, to.at] }).then(found => { asked.current.delete(key); if (!('at' in found)) setWalks(kept => ({ ...kept, [key]: found })) })
    }
  }, [missing, ask])
  useEffect(() => { if (adding) tools.current?.scrollIntoView({ block: 'start' }) }, [adding])
  useEffect(() => { if (looks) tools.current?.scrollIntoView({ block: 'end' }) }, [looks])

  const change = (id: string, part: Partial<Draft>) => { setTours(tours.map(tour => tour.id === id ? { ...tour, ...part } : tour)); setNote('') }
  const move = (index: number, step: -1 | 1) => setTours(tours.map((tour, i) => i === index ? tours[index + step] : i === index + step ? tours[index] : tour))
  const add = (id: string, stop: Stop) => setTours(all => all.map(tour => tour.id === id && tour.stops.length < limits.stops && !tour.stops.some(({ name }) => name === stop.name) ? { ...tour, stops: [...tour.stops, { name: stop.name, at: stop.at, ...(stop.words && { words: stop.words }) }] } : tour))
  const show = (line: number[][]) => { setMapOn(true); setLooks(looks + 1); map.look(line[0], line) }
  const setPick = (on: boolean) => { setPicking(on); pick(on) }
  const leaveAdding = () => { setAdding(''); setPick(false) }
  function open(list: TourList, said: string) {
    setTours(draftsOf(list, places)); setGone(goneIn({ list, places })); setWalks(kept => ({ ...kept, ...walksIn(list) })); setChecked(false); setNote(said); leaveAdding()
  }
  function create() {
    const made = newDraft()
    setTours([made, ...tours]); setAdding(made.id); setNote('')
  }
  function remove(tour: Draft) {
    setTours(tours.filter(one => one !== tour)); setGone([...gone, tour])
    if (adding === tour.id) leaveAdding()
  }
  function bringBack(tour: Draft) { setGone(gone.filter(one => one !== tour)); setTours([...tours, tour]) }
  function retry(key: string) { setWalks(kept => Object.fromEntries(Object.entries(kept).filter(([one]) => one !== key))) }
  function send() {
    const errors = tourErrors(next, (from, to) => isBuilt(places, from, to))
    setChecked(errors.length > 0)
    if (!errors.length) { setNote(''); void save({ list: next }); return }
    const id = errors[0].field.split('.')[0], tour = tours.find(one => one.id === id)
    setNote(tour ? `고칠 칸이 있습니다: ${tour.title || '이름을 적지 않은 코스'}` : errors[0].message)
    document.getElementById('tour-' + id)?.scrollIntoView({ block: 'center' })
  }
  async function load({ revision }: TourVersion) {
    setNote(`${revision}번 기록을 읽는 중입니다.`)
    try {
      const kept = await readVersion<{ list: TourList }>(revision)
      if (!kept) { setNote(''); return }
      open(kept.list, `${revision}번 기록을 불러왔습니다. 저장을 눌러야 나갑니다.`)
    } catch { setNote(`${revision}번 기록을 읽지 못했습니다. 다시 누르세요.`) }
  }

  const target = tours.find(tour => tour.id === adding), shown = tours.filter(tour => openOn(tour, today)).length
  const status = lost ?? (missing.length ? `걷는 길 ${missing.length}곳을 지도에서 찾는 중입니다. 다 찾으면 저장할 수 있습니다.` : note || message || wrongIn('tours') || (dirty ? '저장하지 않은 값이 있습니다.' : page.revision ? `${page.revision}번 기록을 쓰고 있습니다.` : '기본값을 쓰고 있습니다.'))
  return <div className="course-editor">
    <div className="course-head"><p className="course-note">{`오늘 보이는 코스 ${shown}개 · 전체 ${tours.length}개. 장소를 더하거나 빼거나 순서를 바꾸면 지도의 걷는 길도 함께 바뀝니다.`}</p>
      <button type="button" disabled={tours.length >= limits.tours} onClick={create}>코스 만들기</button></div>
    <div ref={tools} className="course-group tour-tools">
      {target && <AddStop key={target.id} tour={target} tours={tours} places={places} map={map} picking={picking} spot={spot} onSpot={setSpot} onPick={setPick} onAdd={stop => add(target.id, stop)} onClose={leaveAdding} />}
      {mapOn && <TourMap map={map} at={(target?.stops[0] ?? missing[0]?.[0])?.at} looking={missing.length} onReopen={() => { setPicking(false); map.reopen() }} />}
    </div>
    <ol className="course-tours">{tours.map((tour, index) => <TourCard key={tour.id} tour={tour} index={index} last={index === tours.length - 1} today={today} places={places} walks={walks} adding={adding === tour.id} wrong={wrongIn}
      onChange={part => change(tour.id, part)} onMove={step => move(index, step)} onOriginal={() => change(tour.id, { stops: originalOf(tour.id, places)?.stops ?? tour.stops })}
      onAdd={() => adding === tour.id ? leaveAdding() : setAdding(tour.id)} onRetry={retry} onShow={show} onRemove={() => remove(tour)} />)}</ol>
    {gone.length > 0 && <section className="admin-panel course-group"><h2>지운 코스</h2>
      <p className="course-note">저장하면 지도의 목록에서 빠집니다. 만든 코스는 저장하기 전까지 여기에서, 저장한 뒤에는 저장한 기록에서 되살립니다.</p>
      <ul className="course-versions">{gone.map(tour => <li key={tour.id}><span>{tour.title || '이름을 적지 않은 코스'}</span><button type="button" onClick={() => bringBack(tour)}>되살리기</button></li>)}</ul></section>}
    <div className="course-bar">
      <p role="status">{status} <span className="course-note">{`${written.bytes.toLocaleString('ko-KR')} / ${limits.bytes.toLocaleString('ko-KR')}바이트`}</span></p>
      <button type="button" disabled={!dirty || busy} onClick={() => open(page.list, '')}>되돌리기</button>
      <button type="button" className="course-primary" disabled={!dirty || busy || missing.length > 0 || Boolean(lost)} onClick={send}>저장</button>
    </div>
    <CourseVersions versions={page.versions} onLoad={load} onDefault={() => open(defaults, '')} />
  </div>
}
