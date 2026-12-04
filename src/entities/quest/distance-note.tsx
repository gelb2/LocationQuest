'use client'

import { useEffect, useState } from 'react'
import { approvalRadius, distanceLabel, metersBetween, walkMinutes, type Spot } from './distance'
import { followPosition, type Reading } from './position'

/** Distance to the photo point. Asks for the position only after a tap, unless it is already allowed. */
export function DistanceNote({ spot, limitSeconds }: { spot: Spot; limitSeconds?: number }) {
  const [following, setFollowing] = useState(false)
  const [reading, setReading] = useState<Reading | null>(null)

  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then(state => state.state === 'granted' && setFollowing(true), () => undefined)
  }, [])
  useEffect(() => following ? followPosition(setReading) : undefined, [following])

  if (!following) return <button type="button" className="secondary wide" onClick={() => setFollowing(true)}>여기서 거리 보기</button>
  if (!reading) return <p className="distance">현재 위치를 찾는 중입니다.</p>
  if (reading === 'denied') return <p className="distance">위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 켜세요.</p>
  if (reading === 'lost') return <p className="distance">현재 위치를 찾지 못했습니다. 하늘이 보이는 곳에서 기다리세요.</p>
  const meters = metersBetween(reading.coords, spot)
  if (meters <= approvalRadius) return <p className="distance near">촬영 지점에 도착했습니다.</p>
  const minutes = walkMinutes(meters)
  return <p className="distance">여기서 <strong>{distanceLabel(meters)}</strong> · 걸어서 약 {minutes}분
    {limitSeconds && minutes * 60 > limitSeconds ? <span>제한 시간보다 멉니다. 가까이 간 뒤 수락하세요.</span> : null}
  </p>
}
