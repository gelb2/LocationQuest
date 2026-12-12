import { cityAt, defaultCity, type City } from '@/shared/city'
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
 * courses added on 2026-12-07) opens the city's tiled map from above over its start. A point in Seoul opens Seoul's map
 * (`city=seoul`, game-map/geodata/cities.json). */
export function gameMapAt(spot: Spot, to: { name: string } | { run: string }, city: City = cityAt(spot)) {
  const place = spot.latitude + ',' + spot.longitude
  // Another city's map is the same page with `city`: its regions and courses are not Gwangju's, so it opens at the point.
  if (city !== defaultCity) return '/game-map/index.html?' + new URLSearchParams({ city, view: '3d', ...'name' in to ? { spot: place } : { at: place }, ...to })
  const area = ([west, south, east, north]: [number, number, number, number]) => (east - west) * (north - south)
  const region = ('run' in to && courseRegion(to.run)) || mapRegions.filter(({ bounds: [west, south, east, north] }) =>
    spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north).sort((a, b) => area(a.bounds) - area(b.bounds))[0]
  // A photo point opens anywhere on the tiles. A course past the regions opens from above over its start (`at`), with no mission marked there.
  return '/game-map/index.html?' + new URLSearchParams({ view: '3d', ...'name' in to ? { spot: place } : region ? { region: region.id } : { at: place }, ...to })
}
