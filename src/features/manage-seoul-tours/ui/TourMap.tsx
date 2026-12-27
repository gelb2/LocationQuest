'use client'
import { useState } from 'react'
import type { TourMapHandle } from './tour-map'

/** 관광코스 편집 연결부를 켠 3D 지도. 주소는 처음 열 때의 자리로 정하고, 뒤에 자리가 바뀌어도 다시 열지 않는다. */
export function TourMap({ map, at, looking, onReopen }: { map: TourMapHandle; at?: number[]; looking: number; onReopen: () => void }) {
  const [source] = useState(() => '/game-map/index.html?' + new URLSearchParams({ city: 'seoul', view: '3d', editor: 'tours', ...(at && { spot: at.join(',') }) }))
  return <section className="admin-panel course-group" aria-label="지도">
    <div className="course-head"><h2>지도</h2><span className="course-note" role="status">{map.ready ? looking ? `걷는 길 ${looking}곳을 찾는 중` : '지도가 열렸습니다.' : '지도를 여는 중'}</span>
      <button type="button" onClick={onReopen}>지도 다시 열기</button></div>
    <iframe key={map.opened} ref={map.frame} className="tour-map" src={source} title="서울 지도" allow="fullscreen" />
  </section>
}
