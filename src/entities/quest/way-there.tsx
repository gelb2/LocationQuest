import type { Spot } from './distance'

export function WayThere({ place, spot, secondary }: { place: string; spot: Spot; secondary?: boolean }) {
  return <a className={secondary ? 'button secondary' : 'button'} target="_blank" rel="noreferrer"
    href={`https://map.kakao.com/link/to/${encodeURIComponent(place.replace(/,/gu, ' '))},${spot.latitude},${spot.longitude}`}>길 찾기</a>
}
