import type { Spot } from './distance'
import { mapRegions } from './map-regions'

/** Opens the game map at a photo point, or the whole region around it with the course to go on with. */
export function gameMapAt(spot: Spot, to: { name: string } | { run: string }) {
  const region = mapRegions.find(({ bounds: [west, south, east, north] }) =>
    spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north)
  return region && '/game-map/index.html?' + new URLSearchParams({ view: '3d', ...'name' in to ? { spot: spot.latitude + ',' + spot.longitude } : { region: region.id }, ...to })
}
