import { courseNotes } from './course-notes'
import type { Spot } from './distance'
import { mapRegions } from './map-regions'

/** The region a recorded course walks in: its map is named after the region, with `walk-` and `-stops` aside. */
function courseRegion(run: string) {
  const id = Object.values(courseNotes).find(note => note.runId === run)?.map.replace(/^walk-/, '').replace(/-stops$/, '')
  return mapRegions.find(region => region.id === id)
}

/** Opens the game map at a photo point, or the whole region around it with the course to go on with.
 * Regions overlap, so a point not on a recorded course takes the smallest region that holds it. A course outside every region (the
 * courses added on 2026-12-07) opens the city's tiled map at its first photo point. */
export function gameMapAt(spot: Spot, to: { name: string } | { run: string }) {
  const area = ([west, south, east, north]: [number, number, number, number]) => (east - west) * (north - south)
  const region = ('run' in to && courseRegion(to.run)) || mapRegions.filter(({ bounds: [west, south, east, north] }) =>
    spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north).sort((a, b) => area(a.bounds) - area(b.bounds))[0]
  const at = { spot: spot.latitude + ',' + spot.longitude }
  if (!region) return 'run' in to ? '/game-map/index.html?' + new URLSearchParams({ view: '3d', ...at, ...to }) : undefined
  return '/game-map/index.html?' + new URLSearchParams({ view: '3d', ...'name' in to ? at : { region: region.id }, ...to })
}
