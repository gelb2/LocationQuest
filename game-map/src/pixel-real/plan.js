import { hashId } from '../mapped/spatial.js';
import { streetMetrics } from '../mapped/street-tree.js';
import { dot, drift, stain } from './grain.js';
import { paintLanes } from './lane-paint.js';
import { fill, trace } from './raster.js';
import { land } from './world.js';

const path = kind => kind >= land.road && kind <= land.bike;
const road = kind => kind >= land.road && kind <= land.hump;
const open = new Set([land.yard, land.bare, land.crop, land.grass, land.reeds]);
/** Ground a tree can stand on. */
export const soil = new Set([land.wood, land.shrub, land.grass, land.crop, land.yard, land.bare, land.reeds, land.lawn, land.court]);

/** The ground seen from straight above, one number for each pixel, with the height of everything that throws a shadow. */
export function layPlan(world, metres, { x0, z0, width, height }) {
  const kinds = new Uint8Array(width * height), wet = new Uint8Array(width * height), decks = new Uint8Array(width * height), tops = new Float32Array(width * height).fill(-1e3);
  const area = [x0 * metres, z0 * metres, (x0 + width) * metres, (z0 + height) * metres];
  const local = ring => ring.map(([x, z]) => [x / metres - x0, z / metres - z0]);
  // The edges between satellite classes wander, because the cells are ten metres wide.
  const [east, south] = world.placementOrigin ?? [0, 0], ox = Math.round(east / metres), oz = Math.round(south / metres);
  const natural = (row, from, to) => {
    for (let col = from; col < to; col++) {
      const px = col + x0 - ox, pz = row + z0 - oz;
      const x = (col + x0) * metres + stain(px, pz) * 7 + drift(px, pz) * 5, z = (row + z0) * metres + stain(px + 90, pz) * 7 + drift(px, pz + 90) * 5;
      const kind = world.cover(x, z), mix = kind === land.yard && !world.settled(x, z) ? drift(px + 30, pz) + stain(px, pz + 50) * .6 : 0;
      kinds[row * width + col] = mix > .12 ? land.grass : mix < -.12 ? land.bare : kind;
      wet[row * width + col] = 0;
    }
  };
  const over = change => (row, from, to) => {
    for (let at = row * width + from; at < row * width + to; at++) kinds[at] = change(kinds[at], at, row);
  };
  for (let row = 0; row < height; row++) natural(row, 0, width);
  for (const { kind, ring, holes, center, axis, street } of world.plan(area)) {
    const bars = (on, off) => (was, at, row) => {
      const x = (at - row * width + x0 + .5) * metres - center[0], z = (row + z0 + .5) * metres - center[1];
      return Math.floor((x * axis[0] + z * axis[1]) / Math.max(.6, metres)) & 1 ? on : off;
    };
    const span = {
      fresh: natural,
      court: over(was => was === land.yard || was === land.bare ? land.court : was),
      bank: over(was => open.has(was) ? land.reeds : was),
      deck: over((was, at) => {
        decks[at] = street;
        return wet[at] ? land.water : was;
      }),
      water: (row, from, to) => { kinds.fill(land.water, row * width + from, row * width + to); wet.fill(1, row * width + from, row * width + to); },
      stripe: axis && over(bars(land.stripe, land.road)),
      hump: axis && over(bars(land.hump, land.road)),
    }[kind] ?? over(() => land[kind] ?? land.road);
    fill([ring, ...holes].map(local), width, height, span);
  }
  // A bed of stones under each rail, then the rail itself where a pixel is fine enough to show two of them.
  const rails = world.rails(area).map(({ path }) => local(path)), bed = Math.round(1.4 / metres);
  const stamp = (kind, wide) => { for (const path of rails) trace(path, (col, row) => {
    for (let z = Math.max(0, row - wide); z <= Math.min(height - 1, row + wide); z++) for (let x = Math.max(0, col - wide); x <= Math.min(width - 1, col + wide); x++) {
      const at = z * width + x;
      if (kinds[at] !== land.water && !(kinds[at] >= land.road && kinds[at] <= land.walk)) kinds[at] = kind;
    }
  }); };
  stamp(land.ballast, bed);
  if (metres < .7) stamp(land.rail, 0);
  const mark = (path, kind, on, off) => trace(local(path), (col, row, run) => {
    const at = row * width + col;
    if (col < 0 || row < 0 || col >= width || row >= height || run * metres % (on + off) >= on) return;
    for (const layer of [kinds, decks]) if (layer[at] === land.road || layer[at] === land.lane) layer[at] = kind;
  });
  if (metres < 1) paintLanes(world, area, metres, { kinds, decks, width, height, local });
  else if (metres < 2) for (const { path, widthM } of world.middles(area)) if (widthM > 8) mark(path, land.centre, 5, 4);
  if (metres < .7) for (const { point: [x, z], axis: [ax, az] } of world.bays(area)) for (const side of [-1.3, 1.3]) {
    trace(local([[x + ax * side + az * 2.5, z + az * side - ax * 2.5], [x + ax * side - az * 2.5, z + az * side + ax * 2.5]]), (col, row) => {
      const at = row * width + col;
      if (col >= 0 && row >= 0 && col < width && row < height && kinds[at] === land.lot) kinds[at] = land.line;
    });
  }
  const walls = new Uint8Array(width * height), reach = Math.ceil(2.4 / metres);
  for (const { role, path } of world.fences(area)) if (role === 'city_wall') trace(local(path), (col, row) => {
    for (let z = Math.max(0, row - reach); z <= Math.min(height - 1, row + reach); z++) walls.fill(1, z * width + Math.max(0, col - reach), z * width + Math.max(0, Math.min(width, col + reach + 1)));
  });
  const onStreet = ({ house, ring }) => house && ring.filter(([x, z]) => {
    const at = (Math.floor(z / metres) - z0) * width + Math.floor(x / metres) - x0;
    return kinds[at] >= land.road && kinds[at] <= land.hump;
  }).length > 2;
  const buildings = world.buildingsAt(area, metres).filter(item => !onStreet(item));
  for (const item of buildings) fill([item.ring, ...item.holes].map(local), width, height, (row, from, to) => tops.fill(item.baseY + item.heightM, row * width + from, row * width + to));
  for (const item of world.decks(area)) fill([item.ring].map(local), width, height, (row, from, to) => { for (let at = row * width + from; at < row * width + to; at++) tops[at] = Math.max(tops[at], item.y); });
  for (const item of world.bridges(area)) fill([item.ring].map(local), width, height, (row, from, to) => tops.fill(item.deckY, row * width + from, row * width + to));
  return {
    x0, z0, width, height, kinds, decks, tops, walls, area, buildings,
    at: (x, z) => {
      const col = Math.floor(x / metres) - x0, row = Math.floor(z / metres) - z0;
      return col < 0 || row < 0 || col >= width || row >= height ? -1 : row * width + col;
    },
  };
}

/** How high the shadow reaches over every pixel. The sun stands in the upper left. */
export function castShade({ width, height, tops }, metres, slope) {
  const shade = new Float32Array(width * height).fill(-1e3), drop = Math.SQRT2 * metres * slope;
  for (let row = 1; row < height; row++) for (let at = row * width + 1; at < (row + 1) * width; at++) {
    const from = at - width - 1;
    shade[at] = Math.max(tops[from], shade[from]) - drop;
  }
  return shade;
}

/** Trees of the woods, thickets and gardens, then the street trees on record. */
export function plant(world, plan, metres) {
  const { kinds, tops, walls, area, at } = plan, trees = [], pitch = Math.max(6, 5 * metres), margin = pitch * 2;
  // No crown hides a place that is photographed.
  const spots = world.spots([area[0] - 30, area[1] - 30, area[2] + 30, area[3] + 30]), shows = (x, z) => spots.some(({ point: [px, pz] }) => Math.abs(x - px) < 14 && z - pz > -8 && z - pz < 22);
  const clear = (x, z, gap) => !shows(x, z) && [[0, 0], [gap, 0], [-gap, 0], [0, gap], [0, -gap]].every(([dx, dz]) => {
    const here = at(x + dx, z + dz);
    return here < 0 || soil.has(kinds[here]) && tops[here] < -900;
  });
  const [east, south] = world.placementOrigin ?? [0, 0];
  for (let row = Math.floor((area[1] - south - margin) / pitch); row < (area[3] - south + margin) / pitch; row++) for (let col = Math.floor((area[0] - east - margin) / pitch); col < (area[2] - east + margin) / pitch; col++) {
    const a = dot(col, row), b = dot(col + 91, row + 17);
    const x = east + (col + .5 + (a / 255 - .5) * .8 + (row & 1) / 2) * pitch, z = south + (row + .5 + (b / 255 - .5) * .8) * pitch;
    const here = at(x, z);
    if (here < 0) continue;
    const kind = kinds[here], wood = kind === land.wood;
    const chance = wood ? 238 : { [land.shrub]: 70, [land.court]: 62, [land.yard]: 13, [land.grass]: 9, [land.reeds]: 12, [land.lawn]: 7 }[kind] ?? 0;
    if (dot(col + 33, row + 140) >= chance || !clear(x, z, 2 + metres)) continue;
    // A crown leaves the path and the fortress wall behind it in view.
    const size = pitch * (wood ? 1.2 + b / 560 : .8 + b / 900);
    if ([.5, 1, 1.4].some(part => { const hidden = at(x, z - size * part); return hidden >= 0 && (path(kinds[hidden]) || walls[hidden]); })) continue;
    const stand = stain(col * 2, row * 2) + drift(col, row) * .6;
    trees.push({ x, z, seed: a, pine: wood && (stand > .34 ? a % 6 > 0 : a % 11 === 0), hue: wood ? Math.max(0, Math.min(5, Math.floor(3 + stain(col * 3 + 40, row * 3) * 3.4))) : 1 + a % 2, size, source: 'wood' });
  }
  for (const item of world.trees(area)) {
    const { point: [x, z], id, y, tall, pine } = item, here = at(x, z), key = String(id ?? '');
    // A tree of a model stands on its roof or terrace. Its crown is half as wide as the tree is high.
    if (y !== undefined) {
      const seed = key.length >= 2 ? key.charCodeAt(key.length - 1) + key.charCodeAt(key.length - 2) * 7 : hashId(key);
      trees.push({ x, z, y, seed, pine: Boolean(pine), hue: seed % 3, size: tall / 2, source: 'model' });
    } else if (here >= 0 && tops[here] < -900) {
      const { form: { height }, spread, variant, seed } = streetMetrics(typeof id === 'string' ? item : { ...item, id: key });
      const size = spread * 2;
      if (metres >= 2) {
        const span = Math.max(4 * metres, size);
        if ([0, .4, .8, 1.2].some(part => { const hidden = at(x, z - span * part); return hidden >= 0 && road(kinds[hidden]); })) continue;
      }
      trees.push({ x, z, seed, variant, pine: variant === 0, hue: seed % 3, size, height, spread, source: 'street' });
    }
  }
  // Crowns throw shadows too.
  for (const tree of trees) {
    tree.y ??= world.ground(tree.x, tree.z);
    const reach = tree.size * .38 / metres, col = tree.x / metres - plan.x0, row = tree.z / metres - plan.z0, top = tree.y + (tree.height ?? tree.size * .75);
    for (let j = Math.max(0, Math.floor(row - reach)); j < Math.min(plan.height, row + reach); j++) for (let i = Math.max(0, Math.floor(col - reach)); i < Math.min(plan.width, col + reach); i++) {
      if ((i + .5 - col) ** 2 + (j + .5 - row) ** 2 < reach * reach && tops[j * plan.width + i] < top) tops[j * plan.width + i] = top;
    }
  }
  return trees;
}

/** Jars, planters and crates that stand in yards beside a house. They are dressing. */
export function strew({ kinds, tops, area, at }, metres, [east, south] = [0, 0]) {
  const found = [], pitch = 7;
  if (metres > .9) return found;
  for (let row = Math.floor((area[1] - south) / pitch); row < (area[3] - south) / pitch; row++) for (let col = Math.floor((area[0] - east) / pitch); col < (area[2] - east) / pitch; col++) {
    const pick = dot(col + 7, row + 61), x = east + (col + dot(col, row + 9) / 255) * pitch, z = south + (row + dot(col + 9, row) / 255) * pitch, here = at(x, z), house = at(x, z - 2.6);
    if (pick < 96 && here >= 0 && house >= 0 && kinds[here] === land.yard && tops[here] < -900 && tops[house] > -900) found.push({ x, z, kind: pick % 4, seed: pick });
  }
  return found;
}
