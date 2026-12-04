'use client'

import type { Spot } from './distance'
import { StreetMap, streetOffset } from './street-map'
import { usePosition } from './use-position'

const sizes = [700, 500, 360]

/** The photo point and where the participant stands, as close up as both fit. */
export function MissionMap({ spot, place }: { spot: Spot; place: string }) {
  const { reading } = usePosition()
  const here = reading && typeof reading === 'object' ? reading.coords : undefined
  const size = here && sizes.find(tile => {
    const { left, top } = streetOffset(here, spot, tile)
    return Math.abs(left) < 160 && Math.abs(top) < 90
  })
  return <StreetMap still at={spot} size={size ?? 560} label={place + ' 촬영 지점과 현재 위치 지도'}>
    <i className="pin" />{here && size && <i className="here" style={streetOffset(here, spot, size)} />}
  </StreetMap>
}
