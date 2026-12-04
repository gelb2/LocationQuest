import regions from '../../geodata/regions.json' with { type: 'json' };

const inside = (spot, [west, south, east, north]) => spot && spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north;

/** The map to open: the one asked for by name, else the first that shows the spot, else the riverside. */
export function regionFor(name, spot) {
  return regions.find(region => region.id === name) ?? regions.find(region => inside(spot, region.bbox)) ?? regions[0];
}

export { regions };
