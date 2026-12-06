import { cityMap } from './course-notes'
import { placeMaps } from './place-maps'

/** Where a recorded place lies on the city map, in percent. The same frame as in PointPicker. */
export function cityPlace(place: string): [number, number][] {
  const [, latitude, longitude] = placeMaps[place] ?? []
  return latitude && longitude ? [[50 + (longitude - cityMap.longitude) / cityMap.longitudeSpan * 100, 50 - (latitude - cityMap.latitude) / cityMap.latitudeSpan * 100]] : []
}

/** The part of a map that has not been explored yet. `reach` and the steps of the edge are in columns. An `old` one fades away. */
export function Fog({ lit, columns, rows, reach, old }: { lit: [number, number][]; columns: number; rows: number; reach: number; old?: boolean }) {
  // The dark cells of each row as runs. Rows with the same runs one under another make one taller rectangle, which keeps the path short
  // where whole rows are dark.
  const lines: string[] = []
  for (let y = 0; y < rows; y++) {
    const runs: string[] = []
    for (let x = 0, run = 0; x <= columns; x++) {
      const away = Math.min(...lit.map(([left, top]) => Math.hypot(x + 0.5 - left / 100 * columns, y + 0.5 - top / 100 * rows)))
      if (x < columns && (away > reach + 2 || away > reach && (x + y) % 2)) run++
      else if (run) {
        runs.push(`${x - run} ${run}`)
        run = 0
      }
    }
    lines.push(runs.join(','))
  }
  let path = ''
  for (let y = 0, height = 1; y < rows; y += height) {
    for (height = 1; y + height < rows && lines[y + height] === lines[y];) height++
    for (const run of lines[y] ? lines[y].split(',') : []) {
      const [x, width] = run.split(' ')
      path += `M${x} ${y}h${width}v${height}h-${width}z`
    }
  }
  return <svg className={old ? 'fog old' : 'fog'} viewBox={`0 0 ${columns} ${rows}`} preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>
}
