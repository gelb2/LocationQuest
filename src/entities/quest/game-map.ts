import type { Spot } from './distance'
import { mapRegions } from './map-regions'

/** Opens the game map at a photo point, or the whole region around it without a name. */
export function gameMapAt(spot: Spot, name?: string) {
  const region = mapRegions.find(({ bounds: [west, south, east, north] }) =>
    spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north)
  return region && '/game-map/index.html?' + new URLSearchParams({ view: '3d', ...name ? { spot: spot.latitude + ',' + spot.longitude, name } : { region: region.id } })
}
