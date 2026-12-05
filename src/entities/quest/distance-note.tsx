'use client'

import { useEffect, useRef } from 'react'
import { Icon } from '@/shared/ui/Icon'
import { durationLabel } from '@/shared/ui/quest-time'
import { cue } from '@/shared/ui/sound'
import { approvalRadius, distanceLabel, metersBetween, walkMinutes, type Spot } from './distance'
import type { Reading } from './position'
import { usePosition } from './use-position'

export function metersTo(spot: Spot | undefined, reading: Reading | null) {
  return spot && reading && typeof reading === 'object' ? metersBetween(reading.coords, spot) : null
}

/** Distance to the photo point. Asks for the position only after a tap, unless it is already allowed. */
export function DistanceNote({ spot }: { spot: Spot }) {
  const { following, reading, start } = usePosition()
  const meters = metersTo(spot, reading), near = meters !== null && meters <= approvalRadius
  // Once a visit: a position wavering at the edge of the circle does not chime again.
  const arrived = useRef(false)
  useEffect(() => {
    if (!near || arrived.current) return
    arrived.current = true
    cue('arrive')
  }, [near])
  return following ? <Distance reading={reading} meters={meters} /> : <button type="button" className="secondary wide" onClick={start}>여기서 거리 보기</button>
}

export function Distance({ reading, meters, children }: { reading: Reading | null; meters: number | null; children?: string | false }) {
  if (reading === 'denied') return <p className="distance">위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 켜세요.</p>
  if (reading === 'lost' && meters === null) return <p className="distance">현재 위치를 찾지 못했습니다. 하늘이 보이는 곳에서 기다리세요.</p>
  if (meters === null) return <p className="distance">현재 위치를 찾는 중입니다.</p>
  if (meters <= approvalRadius) return <p className="distance near"><Icon name="camera" />촬영 지점에 도착했습니다.</p>
  return <p className="distance"><Icon name="walk" /><strong>{distanceLabel(meters)}</strong>{meters < 20_000 && ` 걸어서 약 ${durationLabel(walkMinutes(meters) * 60)}`}
    {children && <span>{children}</span>}
  </p>
}
