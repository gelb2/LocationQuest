'use client'
import type { ArgosMapHandle } from './argos-map'

const source = '/game-map/index.html?' + new URLSearchParams({ city: 'seoul', view: '3d', editor: 'argos' })

/** 게임의 작전 지도와 같은 도로 지도. 새 장소의 자리를 고르고 코스의 길을 본다. */
export function CourseMap({ map, asking, onReopen }: { map: ArgosMapHandle; asking: number; onReopen: () => void }) {
  return <section className="admin-panel course-group" aria-label="지도">
    <div className="course-head"><h2>지도</h2><span className="course-note" role="status">{map.ready ? asking ? `찻길 ${asking}곳을 재는 중` : '지도가 열렸습니다.' : '지도를 여는 중'}</span>
      <button type="button" onClick={onReopen}>지도 다시 열기</button></div>
    <iframe key={map.opened} ref={map.frame} className="argos-map" src={source} title="서울 도로 지도" />
  </section>
}
