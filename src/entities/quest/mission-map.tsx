'use client'

import { Icon } from '@/shared/ui/Icon'
import type { Spot } from './distance'
import { placeMaps } from './place-maps'
import { hasStill, PlaceStill } from './place-still'
import { StreetMap } from './street-map'
import { usePosition } from './use-position'

// Metres across a picture, as db/places/build_boards.mjs draws them.
const wide = 720, tall = 480

/** The photo point, what to look for there, and the participant on the way. Beyond the edge the dot shows the direction. */
export function MissionMap({ place, entrance = '', spot }: { place: string; entrance?: string; spot?: Spot }) {
  const { reading } = usePosition()
  const here = reading && typeof reading === 'object' ? reading.coords : undefined
  const map = placeMaps[place], [sign] = /^\d{5}(?=번 승차장)/u.exec(entrance) ?? []
  if (!map) return spot ? <StreetMap still at={spot} label={place + ' 촬영 지점 지도'}><i className="pin" /></StreetMap> : <PlaceStill place={place} spot={spot} />
  const [file, latitude, longitude] = map
  const put = (point: Spot) => {
    const left = 50 + (point.longitude - longitude) * 88_400 / wide * 100, top = 50 - (point.latitude - latitude) * 111_000 / tall * 100
    const inside = (value: number) => Math.min(96, Math.max(4, value))
    return { away: left !== inside(left) || top !== inside(top), style: { left: inside(left) + '%', top: inside(top) + '%' } }
  }
  const me = here && put(here)
  return <div className="board mission" role="img" aria-label={place + ' 촬영 지점과 현재 위치 지도'}>
    <img src={'/maps/' + file + '.webp'} width={240} height={160} alt="" />
    <i className="pin next" style={put(spot ?? { latitude, longitude }).style} />
    {me && <i className={me.away ? 'here away' : 'here'} style={me.style} />}
    {(sign || hasStill(place, spot)) && <div className={me && parseFloat(me.style.left) > 60 && parseFloat(me.style.top) > 55 ? 'inset left' : 'inset'}>
      {hasStill(place, spot) && <PlaceStill place={place} spot={spot} />}{sign && <p><Icon name="bus" />{sign}</p>}
    </div>}
  </div>
}
