import { deckLanes } from '../mapped/deck-roads.js';
import { boxOf } from '../mapped/area-index.js';
import { bridgeRails, drivingLines, openRails } from '../mapped/bridge-details.js';
import { kerbsideCars, parkingBays } from '../mapped/parking.js';
import { groundSampler, hashId, isTower } from '../mapped/spatial.js';
import { styleOf } from '../world-real/factory/exterior.js';
import { coverAt } from '../mapped/land-cover.js';
import { isRail } from '../mapped/rail-lines.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { shotsIn } from '../mapped/shots.js';
import { stopSites } from '../mapped/stop-sites.js';
import { sections } from '../mapped/viaducts.js';
import { tilePieces } from '../world-real/han-structures.js';
import { waterLevel } from '../mapped/water-level.js';
import { gradedGround } from './grade.js';

const pitch = 10, cell = 96;
/** What lies on the ground, in the numbers the plan is painted with. `none` is land past the city that no data covers. */
export const land = Object.fromEntries(['wood', 'shrub', 'grass', 'crop', 'yard', 'bare', 'reeds', 'water', 'lawn', 'pitch', 'court', 'road', 'lane', 'lot', 'line', 'centre', 'white', 'yellow', 'blue', 'stripe', 'hump', 'walk', 'trail', 'bike', 'none', 'ballast', 'rail'].map((name, index) => [name, index]));
/** Satellite classes: trees, shrubs, grass, fields, built, bare ground, water and wetland. */
const cover = { 0: land.wood, 1: land.shrub, 2: land.grass, 3: land.crop, 4: land.yard, 5: land.bare, 7: land.grass, 8: land.reeds };
const extraFootways = new Set(['track', 'west_sidewalk', 'east_sidewalk', 'terminal_paving']);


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

/** Puts things measured from the middle of a tile where the tile lies in the city. A region keeps its own frame. */
function mover([dx, dz]) {
  const at = ([x, z]) => [x + dx, z + dz], line = points => points.map(at);
  const thing = item => {
    const out = { ...item };
    for (const key of ['point', 'center']) if (item[key]) out[key] = at(item[key]);
    for (const key of ['ring', 'path']) if (item[key]) out[key] = line(item[key]);
    if (item.holes) out.holes = item.holes.map(line);
    if (item.posts) out.posts = item.posts.map(([x, y, z]) => [x + dx, y, z + dz]);
    return out;
  };
  return dx || dz ? { at, all: items => items.map(thing) } : { at, all: items => items };
}

/** The stretches of the viaducts between two cross-sections, as the 3D map lays them. */
const deckPieces = (strips, at) => strips.flatMap(strip => {
  const rows = sections(strip).map(row => ({ ...row, l: at(row.l), r: at(row.r) }));
  return rows.slice(1).map((b, index) => {
    const a = rows[index];
    return { a, b, rail: Boolean(strip.rail), foot: Boolean(strip.foot), y: Math.min(a.y, b.y), ring: [a.l, b.l, b.r, a.r, a.l] };
  });
});

/** 조각 `tile` 의 상부구조 막대를 그림의 좌표로 옮긴 것. 구역 자료에는 조각 번호가 없다. */
const structureLines = (tile, moved) => !tile ? [] : tilePieces(tile).map(([a, b, width, height, color]) => {
  const local = p => moved([p[0] - tile[0] * 960, p[2] - tile[1] * 960]);
  return { path: [local(a), local(b)], levels: [a[1], b[1]], width, height, color };
});

/** The scene prepared for drawing: heights on one grid and everything else found by its place.
 * A tile of the city is prepared with `shift`, where its middle lies, `margin`, the metres of ground read past its edge, the levels of its rivers,
 * `grade`, the slopes in front of its bridges and tunnels (grade.js), and optional pre-placed `stops` from `stopSiteSteps`. */
export function pixelWorld(data, { shift = [0, 0], margin = 0, river, han, grade, stops } = {}) {
  const { roads, bikePaths, bridges } = data.mobility, street = data.street, { at: moved, all: move } = mover(shift);
  // One grid over everything the region records. Beyond it nothing is drawn.
  const reach = Math.ceil(Math.max(...data.manifest.bounds.map(Math.abs)) / pitch) * pitch + margin, side = reach * 2 / pitch + 1;
  const around = groundSampler(data.elevation), heights = new Float32Array(side * side), slopes = new Float32Array(side * side);
  for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) heights[row * side + col] = around(col * pitch - reach, row * pitch - reach);
  // Ground that faces the sun in the upper left is bright.
  for (let row = 1; row < side - 1; row++) for (let col = 1; col < side - 1; col++) {
    const at = row * side + col;
    slopes[at] = Math.max(-3.4, Math.min(1.7, (heights[at + side + 1] - heights[at - side - 1]) / pitch * 3.1));
  }
  const [dx, dz] = shift;
  const sample = grid => (x, z) => {
    const u = Math.max(0, Math.min(side - 1.001, (x - dx + reach) / pitch)), v = Math.max(0, Math.min(side - 1.001, (z - dz + reach) / pitch));
    const col = u | 0, row = v | 0, a = u - col, b = v - row, at = row * side + col;
    return (grid[at] * (1 - a) + grid[at + 1] * a) * (1 - b) + (grid[at + side] * (1 - a) + grid[at + side + 1] * a) * b;
  };
  const plain = sample(heights), ground = grade ? gradedGround(plain, grade, shift) : plain, near = coverAt(data.elevation.cover);

  const own = [...data.structures.buildings, ...data.structures.covers ?? []].map(item => ({ ...item, seed: hashId(item.id), style: styleOf(item), floors: item.floors || Math.max(1, Math.round(item.heightM / 3.1)) }));
  // 옛 구역 자료에만 있는 보행로 이름. 도시 조각은 3D의 drawStreetPlan과 같은 분류를 쓴다.
  const foot = road => roadIsFootpath(road) || !data.manifest.tile && extraFootways.has(road.role);
  const open = roads.filter(road => !road.recorded && road.source === 'osm'), unrecorded = open.filter(road => !road.block);
  // `rank` keeps the order of the layers where the things of several tiles are painted together.
  let layers = 0;
  const paint = (kind, items) => { const rank = layers++; return items.map(({ ring, holes = [], center, axis }) => ({ kind, rank, ring, holes, center, axis })); };
  const level = waterLevel(data, river, han), town = move(own), small = new Map(), bays = parkingBays(data, 5);
  // Built land further than a garden from any house is open ground.
  const settled = new Uint8Array(side * side);
  for (const item of [...own, ...data.edge?.buildings ?? []]) {
    const [x0, z0, x1, z1] = boxOf(item, 16).map(value => Math.max(0, Math.min(side - 1, Math.round((value + reach) / pitch))));
    for (let row = z0; row <= z1; row++) settled.fill(1, row * side + x0, row * side + x1 + 1);
  }
  const allShots = shotsIn(data.manifest);
  const sites = stops ?? (street.stops.length || allShots.some(({ kind }) => kind === '버스정류장') ? stopSites(data) : []);
  const buildings = shapes(town), marks = move(allShots.filter(({ kind }) => kind !== '버스정류장')), fences = move(street.fences.filter(row => !isRail(row)).map(row => ({ ...row })));
  let paintedLines;
  const planted = points(move(data.vegetation.trees));
  // 3D와 같이 램프가 덮은 난간은 비우고, 이어지는 데가 없는 보행 상판의 끝은 난간으로 막는다.
  const ramps = drivingLines([], data.viaducts?.strips ?? []);
  const railsOf = bridge => [...openRails(bridge, bridgeRails(bridge, data.surface.water), ramps).map(({ start, end }) => [start, end]), ...bridge.caps ?? []].map(ends => ends.map(moved));
  let pictures = [], raised = () => [];
  return {
    /** Puts up the pictures of landmarks (solid-picture.js). The buildings in `ids`, the shots of the kinds in `kinds` and, with `fort`, the city wall are part of them: they keep their shadow and are not drawn again.
     * `trees` stand on the roofs and terraces of the models, at their own height `y` and `tall` metres high. */
    stand(pages, { ids = new Set(), kinds = [], fort = false, trees = [] } = {}) {
      pictures = pages;
      raised = points(trees);
      for (const item of town) if (ids.has(item.id)) item.solid = true;
      for (const item of marks) if (kinds.includes(item.kind)) item.solid = true;
      if (fort) for (const item of fences) if (item.role === 'city_wall') item.solid = true;
      small.clear();
    },
    /** The pictures that touch a rectangle of the drawing, [west, top, east, bottom] in metres of the drawing. */
    solids: ([west, top, east, bottom]) => pictures.filter(({ box }) => box[0] <= east && box[2] >= west && box[1] <= bottom && box[3] >= top),
    ground, slope: sample(slopes), waterAt: level,
    settled: (x, z) => settled[Math.round((z - dz + reach) / pitch) * side + Math.round((x - dx + reach) / pitch)],
    cover: (x, z) => cover[near(x - dx, z - dz)] ?? land.grass,
    /** Painted from first to last over the satellite cover. */
    plan: shapes(move([
      ...paint('court', own.filter(isTower).map(item => grown(item, 26))), ...paint('bank', data.surface.riverZone),
      ...paint('lawn', data.surface.green.filter(area => area.role !== 'pitch' && area.role !== 'wood')), ...paint('pitch', data.surface.green.filter(area => area.role === 'pitch')),
      ...paint('water', data.surface.water),
      ...paint('lane', unrecorded.filter(road => !foot(road))), ...paint('trail', unrecorded.filter(road => foot(road) && road.role !== 'cycleway')),
      ...paint('bike', [...bikePaths, ...unrecorded.filter(road => road.role === 'cycleway')]), ...paint('lot', street.parkingLots),
      ...paint('road', street.roadSurfaces.filter(shape => shape.role !== 'sidewalk')), ...paint('walk', [...street.roadSurfaces.filter(shape => shape.role === 'sidewalk'), ...open.filter(road => road.block)]),
      ...paint('hump', street.humps), ...paint('stripe', street.crosswalks.filter(row => !row.unpainted)), ...paint('deck', bridges).map((item, index) => ({ ...item, street: bridges[index].role === 'official_deck_outline' ? land.road : land.trail })),
    ])),
    buildings,
    buildingsAt(area, metres) {
      if (metres < 2) return buildings(area);
      if (!small.has(metres)) small.set(metres, thinned(town, metres));
      return small.get(metres)(area);
    },
    bridges: shapes(move(bridges.map(bridge => ({ ...bridge, waterY: level(...bridge.point), rails: railsOf(bridge) })))),
    /** Viaducts of roads and railways. A region's own scene has none. */
    decks: shapes(deckPieces(data.viaducts?.strips ?? [], moved)),
    /** 한강 다리의 상부구조. 3D와 같은 막대를 조각 안 좌표로 옮겨 쓴다. */
    structures: paths(structureLines(data.manifest.tile, moved)),
    middles: paths(move(roads.flatMap(road => road.middles ?? []))),
    /** 가까이 봤을 때만 선과 화살표를 찾아볼 표를 만든다. */
    markings(area) {
      if (!paintedLines) {
        const lines = roads.flatMap(road => (road.markings ?? []).filter(mark => mark.type !== 'text').map(({ type, points }) => ({ type, path: points })));
        for (const deck of bridges) for (const stretch of deckLanes(deck)) if (!stretch.elsewhere) lines.push({ ...stretch, deck: true });
        paintedLines = paths(move(lines));
      }
      return paintedLines(area);
    },
    rails: paths(move(street.fences.filter(isRail))),
    fences: paths(fences),
    trees: area => [...planted(area), ...raised(area)],
    cars: points(move([...bays.filter(bay => bay.car), ...kerbsideCars(data, 3)])),
    bays: points(move(bays)),
    spots: points(marks),
    posts: points(move([...street.lamps.map(item => ({ ...item, kind: 'lamp' })), ...street.signals.map(item => ({ ...item, kind: item.role ?? 'signal' })), ...sites.map(item => ({ ...item, kind: 'stop' }))])),
  };
}
