import { boxOf } from '../mapped/area-index.js';
import { bridgeRails } from '../mapped/bridge-details.js';
import { kerbsideCars, parkingBays } from '../mapped/parking.js';
import { buildingStyle, groundSampler, hashId, isTower } from '../mapped/spatial.js';
import { blockOutline, coverAt, groundAround } from '../mapped/surroundings.js';
import { shotsIn } from '../mapped/shots.js';
import { waterLevel } from '../mapped/water-level.js';

const reach = 2400, pitch = 10, side = reach * 2 / pitch + 1, cell = 96;
/** What lies on the ground, in the numbers the plan is painted with. */
export const land = Object.fromEntries(['wood', 'shrub', 'grass', 'crop', 'yard', 'bare', 'reeds', 'water', 'lawn', 'pitch', 'court', 'road', 'lane', 'lot', 'line', 'centre', 'stripe', 'hump', 'walk', 'trail', 'bike'].map((name, index) => [name, index]));
/** Satellite classes: trees, shrubs, grass, fields, built, bare ground, water and wetland. */
const cover = { 0: land.wood, 1: land.shrub, 2: land.grass, 3: land.crop, 4: land.yard, 5: land.bare, 7: land.grass, 8: land.reeds };
const footways = new Set(['footway', 'path', 'track', 'steps', 'pedestrian', 'west_sidewalk', 'east_sidewalk', 'terminal_paving']);
const houses = [2, 4, 6, 0, 1, 3];

/** Finds the items whose box touches an area, in the order they were given. */
function boxes(items, box) {
  const cells = new Map();
  items.forEach((item, order) => {
    const entry = { item, order, box: box(item) }, [west, north, east, south] = entry.box.map(value => Math.floor(value / cell));
    for (let col = west; col <= east; col++) for (let row = north; row <= south; row++) {
      const key = col * 4096 + row;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(entry);
    }
  });
  return ([west, north, east, south]) => {
    const found = new Set();
    for (let col = Math.floor(west / cell); col <= Math.floor(east / cell); col++) for (let row = Math.floor(north / cell); row <= Math.floor(south / cell); row++) {
      for (const entry of cells.get(col * 4096 + row) ?? []) if (entry.box[2] >= west && entry.box[0] <= east && entry.box[3] >= north && entry.box[1] <= south) found.add(entry);
    }
    return [...found].sort((a, b) => a.order - b.order).map(entry => entry.item);
  };
}
const shapes = items => boxes(items, item => boxOf(item));
const points = items => boxes(items, ({ point: [x, z] }) => [x, z, x, z]);
const paths = items => boxes(items, item => boxOf({ ring: item.path }));

const closed = ring => ring[0].join() === ring.at(-1).join() ? ring : [...ring, ring[0]];
const outline = rings => ({ ring: closed(rings[0]), holes: rings.slice(1).map(closed) });

/** The outline moved outwards from its middle, for the gardens around a tower. */
function grown({ ring, point: [x, z] }, reach) {
  return { holes: [], ring: ring.map(([px, pz]) => {
    const scale = 1 + reach / (Math.hypot(px - x, pz - z) || 1);
    return [x + (px - x) * scale, z + (pz - z) * scale];
  }) };
}

/**
 * A town drawn small keeps the larger buildings and the houses that have room for a roof and a front.
 * Houses stay where they are and are drawn a little larger than they stand.
 */
function thinned(items, metres) {
  const taken = new Set(), gap = 1, kept = [];
  const extent = item => { const [west, north, east, south] = boxOf(item); return [(west + east) / 2, (north + south) / 2, east - west, south - north]; };
  for (const { item, box: [x, z, wide, deep] } of items.map(item => ({ item, box: extent(item) })).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])) {
    const house = wide < 8 * metres && deep < 8 * metres, w = Math.max(wide, house ? 5 * metres : 0), d = Math.max(deep, house ? 4 * metres : 0);
    const [west, north, east, south] = [x - w / 2, z - d / 2, x + w / 2, z + d / 2], cells = [];
    for (let col = Math.round(west / metres); col < Math.round(east / metres) + gap; col++) for (let row = Math.round(north / metres) - (house ? 2 : 0); row < Math.round(south / metres) + gap; row++) cells.push(col * 8192 + row);
    if (house && cells.some(key => taken.has(key))) continue;
    for (const key of cells) taken.add(key);
    kept.push(house ? { ...item, house, point: [x, z], holes: [], ring: [[west, north], [east, north], [east, south], [west, south], [west, north]] } : item);
  }
  return shapes(kept);
}

/** The scene prepared for drawing: heights on one grid and everything else found by its place. */
export function pixelWorld(data) {
  const { surroundings } = data.elevation, { roads, bikePaths, bridges } = data.mobility, street = data.street;
  const around = groundAround(data.elevation, groundSampler(data.elevation)), heights = new Float32Array(side * side), slopes = new Float32Array(side * side);
  for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) heights[row * side + col] = around(col * pitch - reach, row * pitch - reach);
  // Ground that faces the sun in the upper left is bright.
  for (let row = 1; row < side - 1; row++) for (let col = 1; col < side - 1; col++) {
    const at = row * side + col;
    slopes[at] = Math.max(-3.4, Math.min(1.7, (heights[at + side + 1] - heights[at - side - 1]) / pitch * 3.1));
  }
  const sample = grid => (x, z) => {
    const u = Math.max(0, Math.min(side - 1.001, (x + reach) / pitch)), v = Math.max(0, Math.min(side - 1.001, (z + reach) / pitch));
    const col = u | 0, row = v | 0, a = u - col, b = v - row, at = row * side + col;
    return (grid[at] * (1 - a) + grid[at + 1] * a) * (1 - b) + (grid[at + side] * (1 - a) + grid[at + side + 1] * a) * b;
  };
  const ground = sample(heights), near = coverAt(surroundings.cover), far = coverAt(surroundings.farCover);

  const own = data.structures.buildings.map(item => ({ ...item, seed: hashId(item.id), style: buildingStyle(item), floors: item.floors || Math.max(1, Math.round(item.heightM / 3.1)) }));
  const distant = surroundings.buildings.map(item => {
    const [x, z, length, width, , heightM] = item, seed = hashId(x + ':' + z);
    const style = heightM > 34 ? 9 + hashId([x, z].map(value => Math.floor(value / 260)).join()) % 3 : length * width > 620 ? 8 : houses[seed % 6];
    return { ring: blockOutline(item), holes: [], heightM, baseY: ground(x, z), seed, style, floors: Math.max(1, Math.round(heightM / 3.1)) };
  });
  const [west, north, east, south] = data.manifest.bounds, zone = { ring: [[west, north], [east, north], [east, south], [west, south], [west, north]], holes: [] };
  const unrecorded = roads.filter(road => !road.recorded && road.source === 'osm');
  const paint = (kind, items) => items.map(({ ring, holes = [], center, axis }) => ({ kind, ring, holes, center, axis }));
  const level = waterLevel(data), town = [...own, ...distant], small = new Map();
  // Built land further than a garden from any house is open ground.
  const settled = new Uint8Array(side * side);
  for (const item of town) {
    const [x0, z0, x1, z1] = boxOf(item, 16).map(value => Math.max(0, Math.min(side - 1, Math.round((value + reach) / pitch))));
    for (let row = z0; row <= z1; row++) settled.fill(1, row * side + x0, row * side + x1 + 1);
  }
  return {
    ground, slope: sample(slopes),
    settled: (x, z) => settled[Math.round((z + reach) / pitch) * side + Math.round((x + reach) / pitch)],
    cover: (x, z) => cover[near(x, z) ?? far(x, z)] ?? land.grass,
    /** Painted from first to last. `fresh` starts again from the satellite cover inside the surveyed region. */
    plan: shapes([
      ...paint('lane', surroundings.streets.map(outline)), ...paint('water', surroundings.water.map(outline)), { kind: 'fresh', ...zone },
      ...paint('court', own.filter(isTower).map(item => grown(item, 26))), ...paint('bank', data.surface.riverZone),
      ...paint('lawn', data.surface.green.filter(area => area.role !== 'pitch' && area.role !== 'wood')), ...paint('pitch', data.surface.green.filter(area => area.role === 'pitch')),
      ...paint('water', data.surface.water),
      ...paint('lane', unrecorded.filter(road => !footways.has(road.role) && road.role !== 'cycleway')), ...paint('trail', unrecorded.filter(road => footways.has(road.role))),
      ...paint('bike', [...bikePaths, ...unrecorded.filter(road => road.role === 'cycleway')]), ...paint('lot', street.parkingLots),
      ...paint('road', street.roadSurfaces.filter(shape => shape.role !== 'sidewalk')), ...paint('walk', street.roadSurfaces.filter(shape => shape.role === 'sidewalk')),
      ...paint('hump', street.humps), ...paint('stripe', street.crosswalks), ...paint('deck', bridges).map((item, index) => ({ ...item, street: bridges[index].role === 'official_deck_outline' ? land.road : land.trail })),
    ]),
    buildings: shapes(town),
    buildingsAt(area, metres) {
      if (metres < 2) return this.buildings(area);
      if (!small.has(metres)) small.set(metres, thinned(town, metres));
      return small.get(metres)(area);
    },
    bridges: shapes(bridges.map(bridge => ({ ...bridge, waterY: level(...bridge.point), rails: bridgeRails(bridge, data.surface.water).map(({ start, end }) => [start, end]) }))),
    middles: paths(roads.flatMap(road => road.middles ?? [])),
    fences: paths(street.fences),
    trees: points(data.vegetation.trees),
    cars: points([...parkingBays(data, 5).filter(bay => bay.car), ...kerbsideCars(data, 3)]),
    bays: points(parkingBays(data, 5)),
    spots: points(shotsIn(data.manifest).filter(({ kind }) => kind !== '버스정류장')),
    posts: points([...street.lamps.map(item => ({ ...item, kind: 'lamp' })), ...street.signals.map(item => ({ ...item, kind: item.role ?? 'signal' })), ...street.stops.map(item => ({ ...item, kind: 'stop' }))]),
  };
}
