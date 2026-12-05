import { cityMap } from './course-notes'
import { placeMaps } from './place-maps'

/** Where a recorded place lies on the city map, in percent. The same frame as in PointPicker. */
export function cityPlace(place: string): [number, number][] {
  const [, latitude, longitude] = placeMaps[place] ?? []
  return latitude && longitude ? [[50 + (longitude - cityMap.longitude) / cityMap.longitudeSpan * 100, 50 - (latitude - cityMap.latitude) / cityMap.latitudeSpan * 100]] : []
}

/** The part of a map that has not been explored yet. `reach` and the steps of the edge are in columns. An `old` one fades away. */
export function Fog({ lit, columns, rows, reach, old }: { lit: [number, number][]; columns: number; rows: number; reach: number; old?: boolean }) {
  let path = ''
  for (let y = 0; y < rows; y++) for (let x = 0, run = 0; x <= columns; x++) {
    const away = Math.min(...lit.map(([left, top]) => Math.hypot(x + 0.5 - left / 100 * columns, y + 0.5 - top / 100 * rows)))
    if (x < columns && (away > reach + 2 || away > reach && (x + y) % 2)) run++
    else if (run) {
      path += `M${x - run} ${y}h${run}v1h-${run}z`
      run = 0
    }
  }
  return <svg className={old ? 'fog old' : 'fog'} viewBox={`0 0 ${columns} ${rows}`} preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>
}
