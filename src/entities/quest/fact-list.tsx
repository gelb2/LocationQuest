import { Icon } from '@/shared/ui/Icon'

export type FactLabels = { distance?: string; time?: string; level?: string }

/** A course card's numbers. Without a time only the place count shows: courses made in the operator screens. No data imports. */
export function FactList({ places, label }: { places: number; label?: FactLabels }) {
  if (!label?.time) return <ul className="facts"><li><Icon name="place" />장소 {places}곳</li></ul>
  return <ul className="facts">
    <li><Icon name="place" /><span className="sr">장소 </span>{places}곳</li><li><Icon name="walk" /><span className="sr">거리 </span>{label.distance}</li>
    <li><Icon name="clock" /><span className="sr">예상 시간 </span>{label.time}</li><li><Icon name="hill" /><span className="sr">난이도 </span>{label.level}</li>
  </ul>
}
