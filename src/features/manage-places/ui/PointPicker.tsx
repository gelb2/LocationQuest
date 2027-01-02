'use client'

import { useState } from 'react'
import { cityMap, courseRegions } from '@/entities/quest/course-notes'
import type { Spot } from '@/entities/quest/distance'
import { positionNow } from '@/entities/quest/position'
import { StreetMap } from '@/entities/quest/street-map'
import { Say, useSay } from '@/shared/ui/Say'

/** Percent of the city map to a point, the reverse of `place` in db/places/build_city.py. */
function cityPoint(left: number, top: number): Spot {
  return { latitude: cityMap.latitude - (top / 100 - 0.5) * cityMap.latitudeSpan, longitude: cityMap.longitude + (left / 100 - 0.5) * cityMap.longitudeSpan }
}

/** The current position first, then the streets under a pin. The reporter never sees coordinates. */
export function PointPicker({ value, onChange }: { value?: Spot; onChange: (spot: Spot) => void }) {
  const say = useSay()
  const [city, setCity] = useState(false)
  const [message, setMessage] = useState('')

  async function here() {
    setMessage('현재 위치를 찾는 중입니다.')
    const coords = await positionNow()
    if (!coords) return setMessage('현재 위치를 찾지 못했습니다. 위치 권한을 켜거나 지도에서 고르세요.')
    setCity(false)
    setMessage('')
    onChange(coords)
  }

  function pick(left: number, top: number) {
    setCity(false)
    setMessage('')
    onChange(cityPoint(left, top))
  }

  return <div className="picker">
    {city ? <>
      <p><Say text="입구가 있는 동네를 누르세요." /></p>
      <div className="city">
        <img src="/maps/city.webp" width={cityMap.width} height={cityMap.height} alt={say('경기도 광주시 지도')} onClick={event => {
          const box = event.currentTarget.getBoundingClientRect()
          pick((event.clientX - box.left) / box.width * 100, (event.clientY - box.top) / box.height * 100)
        }} />
        {Object.entries(courseRegions).map(([name, at]) => <button key={name} type="button" className="secondary"
          style={{ left: at.left + '%', top: at.top + '%' }} onClick={() => pick(at.left, at.top)}>{name}</button>)}
      </div>
    </> : value && <>
      <p><Say text="지도를 끌어 입구를 노란 표시에 맞추세요." /></p>
      <StreetMap at={value} onMove={onChange} label={say('입구 위치. 화살표 키로도 옮깁니다.')}><i className="pin" /></StreetMap>
    </>}
    {message && <p role="status">{say(message)}</p>}
    <div className="pair">
      <button type="button" className={value || city ? 'secondary' : undefined} onClick={here}><Say text="현재 위치" /></button>
      <button type="button" className="secondary" aria-pressed={city} onClick={() => setCity(!city)}><Say text={value ? '다른 동네' : '지도에서 고르기'} /></button>
    </div>
  </div>
}
