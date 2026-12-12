import gwangju from '../../geodata/regions.json' with { type: 'json' };

const inside = (spot, [west, south, east, north]) => spot && spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north;

/** How far a spot lies from the middle of a region, in degrees scaled to about the same metres either way. */
const away = (spot, [west, south, east, north]) => Math.hypot((spot.longitude - (west + east) / 2) * Math.cos(spot.latitude * Math.PI / 180), spot.latitude - (south + north) / 2);

/** The map to open: the one asked for by name, else the first that shows the spot, else the one nearest the spot, else the first.
 * `list` is a city's regions (Gwangju's without it). The 3D map of tiles opens around the nearest one and goes on to the spot. */
export function regionFor(name, spot, list = gwangju) {
  return list.find(region => region.id === name) ?? list.find(region => inside(spot, region.bbox))
    ?? (spot && Number.isFinite(spot.latitude) && Number.isFinite(spot.longitude) ? list.reduce((best, region) => away(spot, region.bbox) < away(spot, best.bbox) ? region : best) : list[0]);
}

export { gwangju as regions };
