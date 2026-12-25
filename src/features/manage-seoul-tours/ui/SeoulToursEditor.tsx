'use client'
import { useState } from 'react'
import { defaults, inOrder, limits, openOn, tours as places } from '@/shared/seoul-tours/contract.mjs'
import { CourseVersions } from '@/shared/ui/CourseVersions'
import { useCourseSave } from '@/shared/ui/course-save'
import '@/shared/ui/course-editor.css'
import type { Tour, ToursPage } from '../contract'

const placeOf = new Map(places.map(tour => [tour.id, tour]))

function state(tour: Tour, today: string) {
  if (!tour.shown) return '숨김'
  if (openOn(tour, today)) return '공개 중'
  return tour.from > today ? '시작 전' : '기간이 끝남'
}

export function SeoulToursEditor({ page }: { page: ToursPage }) {
  const [tours, setTours] = useState(page.list.tours)
  const { busy, message, save, wrong } = useCourseSave('/api/admin/tours')
  const dirty = JSON.stringify(tours) !== JSON.stringify(page.list.tours)
  const change = (id: string, next: Partial<Tour>) => setTours(tours.map(tour => tour.id === id ? { ...tour, ...next } : tour))
  const swap = (index: number) => setTours(tours.map((tour, i) => i === index ? tours[index + 1] : i === index + 1 ? tours[index] : tour))
  const moveStop = ({ id, stops }: Tour, index: number) => change(id, { stops: stops.map((stop, i) => i === index ? stops[index + 1] : i === index + 1 ? stops[index] : stop) })
  const open = tours.filter(tour => openOn(tour, page.today)).length
  return <div className="course-editor">
    <p className="course-note">{`오늘 보이는 코스 ${open}개 · 전체 ${tours.length}개. 장소의 순서를 바꾸면 지도의 걷는 길도 함께 바뀝니다.`}</p>
    <ol className="course-tours">{tours.map((tour, index) => {
      const place = placeOf.get(tour.id), field = (name: 'title' | 'intro' | 'from' | 'until', label: string, type: string, most?: number) => {
        const error = wrong(`${tour.id}.${name}`)
        return <label>{label}<input type={type} value={tour[name]} maxLength={most} aria-invalid={Boolean(error)} onChange={event => change(tour.id, { [name]: event.target.value })} />
          {error && <span className="course-wrong" role="alert">{error}</span>}</label>
      }
      return <li key={tour.id} className="admin-panel" data-hidden={openOn(tour, page.today) ? undefined : ''}>
        <div className="course-head"><h2>{`${index + 1}. ${tour.title || place?.title}`}</h2><span className="course-note">{state(tour, page.today)}</span>
          <div className="course-choices">
            <button type="button" className="course-step" aria-label={tour.title + ' 위로'} disabled={!index} onClick={() => swap(index - 1)}>↑</button>
            <button type="button" className="course-step" aria-label={tour.title + ' 아래로'} disabled={index === tours.length - 1} onClick={() => swap(index)}>↓</button>
          </div></div>
        <p className="course-note">{`${place?.by} · ${tour.stops.join(' → ')}`}</p>
        <label className="check"><input type="checkbox" checked={tour.shown} onChange={event => change(tour.id, { shown: event.target.checked })} />목록에 공개</label>
        <div className="course-fields">{field('title', '이름', 'text', limits.title)}{field('intro', '소개 한 줄', 'text', limits.intro)}{field('from', '시작일', 'date')}{field('until', '종료일', 'date')}</div>
        <details className="course-places"><summary>{'장소 순서' + (inOrder(tour) ? '' : ' · 바꿈')}</summary>
          <ol className="course-stops">{tour.stops.map((stop, at) => <li key={stop}><span>{`${at + 1}. ${stop}`}</span>
            <button type="button" className="course-step" aria-label={stop + ' 위로'} disabled={!at} onClick={() => moveStop(tour, at - 1)}>↑</button>
            <button type="button" className="course-step" aria-label={stop + ' 아래로'} disabled={at === tour.stops.length - 1} onClick={() => moveStop(tour, at)}>↓</button></li>)}</ol>
          <button type="button" disabled={inOrder(tour)} onClick={() => change(tour.id, { stops: [...place?.stops ?? tour.stops] })}>자치구 순서로</button>
        </details>
      </li>
    })}</ol>
    <div className="course-bar">
      <p role="status">{message || (dirty ? '저장하지 않은 값이 있습니다.' : page.revision ? `${page.revision}번 기록을 쓰고 있습니다.` : '기본값을 쓰고 있습니다.')}</p>
      <button type="button" disabled={!dirty || busy} onClick={() => setTours(page.list.tours)}>되돌리기</button>
      <button type="button" className="course-primary" disabled={!dirty || busy} onClick={() => save({ baseRevision: page.revision, list: { tours } })}>저장</button>
    </div>
    <CourseVersions versions={page.versions} onLoad={version => setTours(version.list.tours)} onDefault={() => setTours(defaults.tours)} />
  </div>
}
