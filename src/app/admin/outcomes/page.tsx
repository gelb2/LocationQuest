import Link from 'next/link'
import { notFound } from 'next/navigation'
import { approvalRadius } from '@/entities/quest/distance'
import { placeOutcomes } from '@/entities/quest/web.server'
import { hasRole, readActor } from '@/shared/server/auth'
import { durationLabel } from '@/shared/ui/quest-time'

export default async function Outcomes() {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const places = await placeOutcomes()
  return <section className="sheet operator-sheet">
    <h1>현장 결과</h1>
    <p className="facts">최근 30일에 받은 미션입니다. 사진의 중간 거리가 {approvalRadius}m를 넘는 장소는 붉게 표시합니다. 장소를 열어 촬영 지점 좌표를 고치세요.</p>
    {places.length ? <div className="scroll" tabIndex={0} role="region" aria-label="장소별 현장 결과"><table className="outcomes">
      <thead><tr><th scope="col">장소</th><th scope="col">사진 거리</th><th scope="col">성공</th><th scope="col">받음</th><th scope="col">시간 초과</th><th scope="col">걸린 시간</th></tr></thead>
      <tbody>{places.map(place => <tr key={place.id} className={(place.distanceMeters ?? 0) > approvalRadius ? 'off' : undefined}>
        <th scope="row"><Link href={'/admin/places/' + place.id}>{place.name}</Link></th>
        <td>{place.distanceMeters === null ? '없음' : place.distanceMeters + 'm'}</td>
        <td>{place.approved}</td><td>{place.issued}</td><td>{place.expired}</td>
        <td>{place.seconds === null ? '없음' : durationLabel(place.seconds)}</td>
      </tr>)}</tbody>
    </table></div> : <p>아직 받은 미션이 없습니다.</p>}
  </section>
}
