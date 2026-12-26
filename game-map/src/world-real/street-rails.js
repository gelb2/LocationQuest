// 정본: [선로](../../../design/GRAPHICS-RENDERING-CANON.md#선로)
import * as THREE from 'three';
import { railAt, railPieceSteps, railsOf, sleeperSteps } from '../mapped/rail-lines.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { recordedWorks } from '../mapped/record-cover.js';
import { recordsOf } from '../mapped/street-records-of.js';
import { areaIndex, boxOf } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { roadUnder, slabsOf } from '../mapped/platforms.js';
import { railDeckAt, sections } from '../mapped/viaducts.js';
import { settleUnder } from './rail-under.js';
import { Parts, partsMaterial } from './parts.js';
import { GeometryBatch, ownership } from './geometry.js';
import { bytes, colorBytes, halfSteps } from './small-attributes.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { boxAround } from './street-records.js';
import { cellSpanSteps } from './part-spans.js';
import { drain } from './steps.js';

const shoulder = 3.2, lift = .32, railHigh = .17, sleeperHigh = .06, platformHigh = 1.1, eaveHigh = 3.9, roofThick = .28;
// 상판의 난간 안에 들도록 고가 위의 자갈은 땅 위보다 이만큼 좁다. 승강장 밑으로 이만큼 비면 차가 지나간다(m).
const narrower = 1.4, passable = 4.5;
export const trackNames = { bed: 'Rail bed', rails: 'Rails', sleepers: 'Sleepers', works: 'Rail works', fittings: 'Rail fittings', wires: 'Rail wires' };

/**
 * Where the rails cross the wide river (잠실철교, whose record gives a deck for its north end only) they lie on a bridge of their own,
 * as high as the long deck that runs beside them, and come down to the ground over 150 m of the bank.
 * Returns y(x, z) of the rails there (undefined elsewhere) and over(x, z), whether the point is above the water. Undefined in a tile without such a crossing.
 */
function riverCrossing(data, rails) {
  const size = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0)) / 2;
  const rivers = (data.surface?.water ?? []).filter(item => item.ring && size(item.ring) > 60000 && item.name !== '석촌호수');
  if (!rivers.length) return;
  const wet = areaIndex(rivers), crossing = rails.pieces.filter(({ x, z }) => wet(x, z));
  if (crossing.length < 60) return;
  const { x: mx, z: mz, dir } = crossing[crossing.length >> 1];
  const span = ({ ring }, [ux, uz]) => { const run = ring.map(([x, z]) => x * ux + z * uz); return Math.max(...run) - Math.min(...run); };
  const beside = data.mobility.bridges.filter(item => item.crossesWater && item.deckY !== undefined && span(item, dir) > 260 && span(item, [-dir[1], dir[0]]) < 60 + span(item, dir) * .1)
    .map(item => [Math.abs((item.point[0] - mx) * dir[1] - (item.point[1] - mz) * dir[0]), item.deckY]).filter(([away]) => away < 40).sort((a, b) => b[1] - a[1])[0];
  const high = beside?.[1] ?? data.elevation.waterY + 13, known = new Map();
  const bank = (x, z) => {
    for (let away = 0; away <= 150; away += 15) if (wet(x + dir[0] * away, z + dir[1] * away) || wet(x - dir[0] * away, z - dir[1] * away)) return away;
  };
  const y = (x, z) => {
    const key = `${Math.round(x / 4)},${Math.round(z / 4)}`;
    if (!known.has(key)) known.set(key, bank(x, z));
    const away = known.get(key);
    return away === undefined ? undefined : [high, away];
  };
  return { y, over: (x, z) => Boolean(wet(x, z)), crossing, high };
}

/** 선로를 받치는 상판을 찾는 함수. 자갈은 좁은 상판 밖으로도 나가므로 4.5m 밖까지 그 상판의 것으로 본다. */
function railDecks(data, rails) {
  // A deck carries the rails when they run the way it does. One that crosses them is a street over the railway.
  const decks = data.mobility.bridges.filter(deck => {
    if (deck.deckY === undefined) return false;
    const box = boxAround(deck.ring), [long] = box.size[0] >= box.size[1] ? box.axes : box.axes.toReversed(), dir = railAt(rails, ...deck.point).dir ?? railAt(rails, ...box.middle).dir;
    return Boolean(dir) && Math.abs(dir[0] * long[0] + dir[1] * long[1]) > .85;
  }).map(deck => ({ deck, box: boxOf(deck, 4.5) }));
  return (x, z) => decks.find(({ deck, box: [west, north, east, south] }) => x >= west && x <= east && z >= north && z <= south && (containsPoint(deck, [x, z]) || edgeDistance(deck, x, z) < 4.5))?.deck;
}

/** The level the ballast lies at: the ground evened out over 16 m, never under it. On a viaduct or a bridge that carries the rails it is the deck. */
function bedLevel(carrier, ground, river, raised) {
  // `under` 는 고가 밑을 지나는 선로다(rail-under.js).
  return (x, z, under) => {
    const viaduct = under ? undefined : raised(x, z);
    if (viaduct !== undefined) return viaduct + lift;
    const deck = carrier(x, z), here = ground(x, z);
    if (deck) return Math.max(deck.deckY, here) + lift;
    const above = river?.y(x, z);
    if (above) return Math.max(here, here + (above[0] - here) * (1 - above[1] / 165)) + lift;
    let sum = 0;
    for (const dx of [-8, 0, 8]) for (const dz of [-8, 0, 8]) sum += ground(x + dx, z + dz);
    return Math.max(sum / 9, here) + lift;
  };
}

/** 승강장과 지붕의 토막. 고가 위의 것은 상판에 얹고, 땅 위의 것은 차도를 덮는 토막을 뺀다. */
function* stationSlabs(data, records, rails, { ground, level, raised }) {
  const made = (data.viaducts?.platforms ?? []).map((row, at) => ({ ...row, id: `platform/${at}`, role: 'station_area', attrs: { NAME: row.name } }));
  const areas = [...records.filter(row => row.role === 'station_area' && row.ring?.length > 3), ...made], isRoof = row => /A0201222/.test(row.id), under = row => ({ ring: row.ring, holes: row.holes ?? [] }), onRoad = roadUnder(data.mobility.roads);
  // Where the map records a roof alone and no rail runs beneath it, what it covers is the platform of the same outline.
  const recorded = areas.filter(row => !isRoof(row)), clearOfRails = row => {
    const box = boxAround(row.ring);
    for (let u = -.45; u <= .45; u += .05) for (let v = -.4; v <= .4; v += .2) {
      const [x, z] = [0, 1].map(axis => box.middle[axis] + box.axes[0][axis] * box.size[0] * u + box.axes[1][axis] * box.size[1] * v);
      if (containsPoint(under(row), [x, z]) && railAt(rails, x, z).away < .8) return false;
    }
    return railAt(rails, ...row.point).dir || box.axes.some((axis, at) => [-1, 1].some(way => railAt(rails, box.middle[0] + axis[0] * (box.size[at] / 2 + 1.5) * way, box.middle[1] + axis[1] * (box.size[at] / 2 + 1.5) * way).dir));
  };
  const rows = [...recorded, ...areas.filter(row => isRoof(row) && !recorded.some(other => containsPoint(under(other), row.point) || row.ring.some(point => containsPoint(under(other), point))) && clearOfRails(row))];
  // 땅 위의 승강장은 한 높이로 평평하고, 고가의 승강장은 상판을 따라간다. 윤곽이 옆 상판에 닿은 꼭짓점은 땅의 높이에 넣지 않는다.
  const flatTop = ({ ring }) => { const own = ring.filter(at => raised(...at) === undefined), points = own.length ? own : ring; return points.reduce((sum, [x, z]) => sum + level(x, z), 0) / points.length + railHigh + platformHigh; };
  const cut = row => {
    const box = boxAround(row.ring), [long, size] = box.size[0] >= box.size[1] ? [box.axes[0], box.size] : [box.axes[1], box.size.toReversed()], slabs = slabsOf(under(row), long);
    // 상판이 승강장 폭까지 덮지 않아도, 토막의 옆을 나란히 지나는 고가 선로가 그 승강장의 선로다.
    const beside = ([x, z]) => {
      if (raised(x, z) !== undefined) return level(x, z);
      const sides = [-1, 1].flatMap(way => rails.near(x - long[1] * size[1] / 2 * way, z + long[0] * size[1] / 2 * way));
      let found, least = size[1] / 2 + 4;
      for (const piece of sides) {
        // 토막에서 선로에 내린 수선의 발. 3m 조각의 가운데를 읽으면 이웃 토막과 턱이 진다.
        const along = (x - piece.x) * piece.dir[0] + (z - piece.z) * piece.dir[1], foot = [piece.x + piece.dir[0] * along, piece.z + piece.dir[1] * along], away = Math.hypot(foot[0] - x, foot[1] - z);
        if (away < least && Math.abs(piece.dir[0] * long[0] + piece.dir[1] * long[1]) > .95 && Math.abs(along) < 4 && raised(...foot) !== undefined) [least, found] = [away, foot];
      }
      return found && level(...found);
    };
    const touches = row.ring.some(at => raised(...at) !== undefined), decks = touches ? slabs.map(({ point }) => [point, beside(point)]).filter(([, y]) => y !== undefined) : [];
    const high = decks.length * 2 > slabs.length, mean = flatTop(row), lifted = mean - platformHigh - ground(...row.point) > passable;
    // 선로 끝을 넘어간 토막은 가장 가까운 토막의 높이를 잇는다.
    const nearest = (x, z) => { let y, least = Infinity; for (const [at, here] of decks) { const away = Math.hypot(at[0] - x, at[1] - z); if (away < least) [least, y] = [away, here]; } return y; };
    const floor = high ? (x, z) => (raised(x, z) === undefined ? nearest(x, z) : level(x, z)) + railHigh + platformHigh : () => mean;
    return { row, box, long, size, slabs, high: high || lifted, floor };
  };
  yield;
  const platforms = [];
  for (const row of rows) { platforms.push(cut(row)); yield; }
  const halts = new Map(), block = (id, slab, base, top) => {
    const known = halts.get(id), [x, z] = slab.point;
    if (known) { known.top = Math.max(known.top, top); return; }
    halts.set(id, { id, ring: slab.ring, holes: [], x, z, base, top, over: base - ground(x, z) > passable - .5 });
  };
  const stands = (slab, y) => { slab.gone = y - Math.max(...[slab.point, ...slab.ring].map(at => ground(...at))) <= passable && onRoad(slab); return !slab.gone; };
  let looked = 0;
  for (const [index, { slabs, floor, high }] of platforms.entries()) for (const slab of slabs) {
    const y = floor(...slab.point);
    slab.id = `halt/${index}/${slab.at}`;
    if (stands(slab, y)) block(slab.id, slab, high ? y - platformHigh - railHigh - lift : Math.min(ground(...slab.point), y - platformHigh), y);
    if (++looked % 12 === 0) yield;
  }
  const roofSteps = function* (row, index) {
    const made = cut(row), below = platforms.find(platform => platform.row === row || containsPoint(under(platform.row), row.point)) ?? platforms.find(platform => row.ring.some(point => containsPoint(under(platform.row), point)));
    // 지붕은 덮는 승강장의 높이를 따른다. 승강장이 없으면 고가 위에서는 상판을, 땅에서는 그 자리의 선로를 따른다.
    const mean = level(...row.point) + railHigh + platformHigh, floor = below ? below.floor : made.high ? made.floor : () => mean;
    yield;
    for (const slab of made.slabs) {
      if (++looked % 6 === 0) yield;
      const y = floor(...slab.point) + eaveHigh, [x, z] = slab.point, holder = below?.slabs.find(each => !each.gone && containsPoint({ ring: each.ring, holes: [] }, [x, z]));
      slab.id = holder?.id ?? `roof/${index}/${slab.at}`;
      // 밑으로 차가 지나는 지붕은 남긴다. 승강장이 비킨 자리에서는 지붕의 기둥도 서지 않는다.
      slab.bare = below?.slabs.some(each => each.gone && containsPoint({ ring: each.ring, holes: [] }, [x, z])) || !holder && onRoad(slab);
      if (holder) block(slab.id, slab, 0, y + roofThick); else halts.set(slab.id, { id: slab.id, ring: slab.ring, holes: [], x, z, base: y, top: y + roofThick, over: true });
    }
    return { ...made, floor };
  }, roofs = [];
  for (const [index, row] of areas.filter(isRoof).entries()) roofs.push(yield* roofSteps(row, index));
  return { platforms, roofs, halts: [...halts.values()], recorded: recorded.length };
}

/** 조각의 선로가 놓이는 높이와 역의 토막. 그림과 전투가 함께 쓴다. */
export function* railPlanSteps(data, ground) {
  const records = recordsOf(data), rails = yield* railPieceSteps([...records, ...(data.viaducts?.tracks ?? []).flatMap(railsOf)]);
  yield;
  const raised = railDeckAt(data.viaducts), river = rails.pieces.length ? riverCrossing(data, rails) : undefined;
  yield;
  const carrier = railDecks(data, rails), level = bedLevel(carrier, ground, river, raised);
  if (raised.any) yield* settleUnder(rails, raised, level);
  if (!rails.pieces.length) return { records, rails, river, carrier, raised, level, platforms: [], roofs: [], halts: [] };
  yield;
  return { records, rails, river, carrier, raised, level, ...yield* stationSlabs(data, records, rails, { ground, level, raised }) };
}
export const railPlan = (data, ground) => drain(railPlanSteps(data, ground));

/**
 * 전주 한 틀의 두 발. 나란한 선로를 모두 건너 바깥 선로에서 2.5m(상판 위 2.15m) 떨어져 선다.
 * 상판 위에서는 상판에 얹힌 선로만 센다. 상판이 좁으면 1.7m까지 다가서고, 그래도 상판 밖이면 상판 끝에서 받침대를 내어 세운다.
 */
export function mastFeet(tie, across, rails, raised) {
  const at = (far, way) => [tie.x + across[0] * far * way, tie.z + across[1] * far * way], on = (far, way) => !raised || raised(...at(far, way)) !== undefined, arms = [];
  const reach = [-1, 1].map(way => { let last = 0; for (let far = 1; far < last + 6.5 && far < 34; far += .5) if (railAt(rails, ...at(far, way)).away < .3 && on(far, way)) last = far; return last; });
  const feet = [[-1, reach[0]], [1, reach[1]]].map(([way, last]) => {
    let far = last + (raised ? 2.15 : 2.5);
    if (on(far, way)) return at(far, way);
    let edge = far;
    while (edge > last && !on(edge, way)) edge -= .05;
    if (edge >= last + 1.7) far = edge; else arms.push([at(edge, way), at(far, way)]);
    return at(far, way);
  });
  return { reach, feet, arms };
}

/** 고가 위의 세모는 꼭짓점을 나누지 않고 뒤에 모은다. 전투에서 끊긴 칸 위의 것만 지울 수 있다. */
function* apartSteps(position, track, index, raised) {
  const at = [], from = [], fresh = new Map(), high = [], out = [];
  const copy = i => { at.push(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]); from.push(track[i * 2], track[i * 2 + 1]); return at.length / 3 - 1; };
  const sort = i => {
    const a = index[i], b = index[i + 1], c = index[i + 2], middle = axis => (position[a * 3 + axis] + position[b * 3 + axis] + position[c * 3 + axis]) / 3;
    if (middle(1) > raised(middle(0), middle(2)) - 1.5) high.push(a, b, c);
    else for (const corner of [a, b, c]) { if (!fresh.has(corner)) fresh.set(corner, copy(corner)); out.push(fresh.get(corner)); }
  };
  const sortFrom = first => { for (let i = first; i < Math.min(index.length, first + 2400); i += 3) sort(i); };
  for (let i = 0; i < index.length; i += 2400) { sortFrom(i); yield; }
  const start = at.length / 3, copyFrom = first => { for (let i = first; i < Math.min(high.length, first + 9000); i++) out.push(copy(high[i])); };
  for (let i = 0; i < high.length; i += 9000) { copyFrom(i); yield; }
  return { position: at, track: from, index: out, high: high.length ? { start, count: high.length, size: 3 } : undefined };
}

/** Gravel with its own shades up close, and the rust of the rails and the brown of the sleepers laid between each pair of them, which stays to be seen when the rails themselves are thinner than a pixel. */
function bedMaterial(detail) {
  const material = new THREE.MeshStandardMaterial({ name: 'Rail ballast', roughness: .97 });
  material.userData.extraTextures = detail ? [detail] : [];
  material.onBeforeCompile = shader => {
    shader.uniforms.bedDetail = { value: detail };
    shader.vertexShader = 'attribute vec2 track; varying vec2 trackAt; varying vec2 bedAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntrackAt = track; bedAt = position.xz;');
    shader.fragmentShader = 'uniform sampler2D bedDetail; varying vec2 trackAt; varying vec2 bedAt;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec4 wide = texture2D(bedDetail, bedAt / 23.), stone = texture2D(bedDetail, bedAt / 1.9), grain = texture2D(bedDetail, mat2(.8, .6, -.6, .8) * bedAt / .62);
      vec3 gravel = mix(vec3(.085, .074, .064), vec3(.205, .19, .17), stone.r * .55 + grain.g * .45) * (.82 + .36 * wide.g);
      float px = max(length(dFdx(bedAt)), length(dFdy(bedAt)));
      if (trackAt.x > -.5) {
        // Oil and brake dust between the rails, then the sleepers and the rails. Each gives way to its mean as it grows thinner than a pixel.
        gravel *= mix(1., .70, smoothstep(1.35, .5, abs(trackAt.x - 2.)));
        float sleeper = mix(smoothstep(.14, .10, abs(fract(trackAt.y / .6) - .5) * .6), .40, smoothstep(.10, .34, px)) * step(abs(trackAt.x - 2.), 1.25);
        gravel = mix(gravel, vec3(.115, .108, .098) * (.8 + .4 * grain.r), sleeper * .85);
        float off = abs(abs(trackAt.x - 2.) - .75), rail = clamp((.035 + px * .5 - off) / max(px, .004), 0., 1.) * min(1., .07 / max(px, .004) + .18);
        // 고가 위에는 레일을 세우지 않는다. 바퀴에 닳은 밝은 윗면까지 무늬로 보인다. 땅 위에서는 세운 레일이 이 자리를 덮는다.
        gravel = mix(gravel, mix(vec3(.085, .048, .032), vec3(.5), smoothstep(.03, .02, off) * smoothstep(.05, .015, px)), rail);
      }
      diffuseColor.rgb = gravel;`);
  };
  material.customProgramCacheKey = () => 'rail-ballast';
  return material;
}

/**
 * The ballast, as a smooth outline 3.2 m outside the outermost rails that closes over every gap of up to 6.4 m, with its shoulder down to the ground.
 * Over it lies a ribbon for each track that a far camera reads as rails. Both are one mesh. It belongs to what a far camera sees.
 */
export function* railBedSteps(group, data, { ground, detail, half = 480, plan = railPlan(data, ground) }) {
  const { records, rails, river, carrier, raised, level } = plan, tally = { records: records.filter(row => row.role === 'rail_line').length, rails, bed: undefined };
  if (!rails.pieces.length) return tally;
  yield;
  const pitch = 3, side = Math.ceil((half * 2) / pitch) + 1, away = new Map();
  yield;
  // Every face turns up to the sky, whichever way its corners came.
  const face = (a, b, c) => {
    const [ax, az, bx, bz, cx, cz] = [a, b, c].flatMap(at => [position[at * 3], position[at * 3 + 2]]), up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0;
    index.push(a, up ? b : c, up ? c : b);
  };
  // 상판이나 차도 위, 큰 강을 건너 내려오는 구간에서 높이 뜬 선로는 둑이 아니라 다리다. 밑의 길을 막지 않는다.
  const streetAt = areaIndex(data.street.roadSurfaces ?? []);
  const spans = (x, z, fx, fz) => level(x, z) - ground(fx, fz) > 4 && Boolean(river?.y(x, z) || carrier(x, z) || streetAt(fx, fz));
  const touched = new Set(), parapeted = raised.any;
  // 상판 위의 선로는 위의 납작한 면이 자갈이다. 땅의 자갈은 땅에 놓인 선로 둘레에만 깐다.
  const touch = ({ x, z, under }) => { if (!parapeted || under || raised(x, z) === undefined) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) touched.add((Math.floor((x + half) / pitch) + dx) * side + Math.floor((z + half) / pitch) + dz); };
  yield;
  for (const [at, piece] of rails.pieces.entries()) { touch(piece); if (at % 400 === 399) yield; }
  let position = [], track = [], index = [];
  const points = new Map();
  const measured = (col, row) => { const key = col * side + row; if (!away.has(key)) { const x = col * pitch - half, z = row * pitch - half; away.set(key, railAt(rails, x, z).away + (raised(x, z) === undefined ? 0 : narrower)); } return away.get(key); };
  // A spot a little past the edge with ballast a cell off on either side is a hole between tracks, and is filled.
  const value = (col, row) => {
    const here = measured(col, row), on = (dx, dz) => measured(col + dx, row + dz) < shoulder;
    return here >= shoulder && (on(-1, 0) && on(1, 0) || on(0, -1) && on(0, 1) || on(-1, -1) && on(1, 1) || on(-1, 1) && on(1, -1)) ? shoulder - .4 : here;
  };
  // 높이는 새 꼭짓점에서만 셈한다. 큰 강을 건너는 선로의 높이는 물까지의 거리를 재느라 비싸다.
  const corner = (key, x, z, height = level) => {
    if (!points.has(key)) { points.set(key, position.length / 3); position.push(x, height(x, z), z); track.push(-1, 0); }
    return points.get(key);
  };
  let done = 0;
  let before;
  // 고가 위의 자갈은 상판을 따라 난간 사이를 덮는 납작한 면이다. 4m마다 끊어 전투에서 떨어진 칸의 것만 지운다.
  for (const strip of data.viaducts?.strips ?? []) if (strip.rail) for (const [at, b] of sections(strip).entries()) {
    if (at % 40 === 0) yield;
    const a = at ? before : undefined;
    before = b;
    if (!a) continue;
    const count = Math.max(1, Math.ceil(Math.hypot(b.l[0] - a.l[0], b.l[1] - a.l[1]) / 4)), mix = (p, q, t) => p + (q - p) * t;
    for (let i = 0; i < count; i++) {
      const base = position.length / 3;
      for (const t of [i / count, (i + 1) / count]) for (const [p, q] of [[a.l, b.l], [a.r, b.r]]) { position.push(mix(p[0], q[0], t), mix(a.y, b.y, t) + lift, mix(p[1], q[1], t)); track.push(-1, 0); }
      face(base, base + 1, base + 3); face(base, base + 3, base + 2);
    }
  }
  for (const key of touched) {
    if (++done % 40 === 0) yield;
    const col = Math.floor(key / side), row = key - col * side;
    if (col < 0 || row < 0 || col >= side - 1 || row >= side - 1) continue;
    const around = [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1]], ring = [], edge = [];
    around.forEach(([c, r], at) => {
      const [c2, r2] = around[(at + 1) % 4], here = value(c, r) - shoulder, next = value(c2, r2) - shoulder;
      if (here < 0) ring.push(corner(`${c},${r}`, c * pitch - half, r * pitch - half));
      if (here < 0 !== next < 0) {
        const t = here / (here - next), x = (c + (c2 - c) * t) * pitch - half, z = (r + (r2 - r) * t) * pitch - half, name = [`${c},${r}`, `${c2},${r2}`].sort().join('|');
        ring.push(corner(name, x, z));
        edge.push([name, x, z, here < 0]);
      }
    });
    // 다리 위 선로와 땅 위 옆 선로의 자갈은 한 장으로 잇지 않는다.
    // 고가 위는 위의 납작한 면이 덮는다. 땅으로 이어지는 끝의 칸만 남긴다.
    if (parapeted && around.every(([c, r]) => value(c, r) >= shoulder || raised(c * pitch - half, r * pitch - half) !== undefined)) continue;
    const levels = ring.map(at => position[at * 3 + 1]);
    if (Math.max(...levels) - Math.min(...levels) > 4) continue;
    for (let at = 2; at < ring.length; at++) face(ring[0], ring[at], ring[at - 1]);
    // The shoulder of the ballast slopes down to the ground, a metre out.
    if (edge.length === 4 && !edge[0][3]) edge.push(edge.shift());
    for (let at = 0; at + 1 < edge.length; at += 2) {
      const foot = ([name, x, z]) => {
        const dx = value(Math.min(side - 1, Math.round((x + half) / pitch) + 1), Math.round((z + half) / pitch)) - value(Math.max(0, Math.round((x + half) / pitch) - 1), Math.round((z + half) / pitch));
        const dz = value(Math.round((x + half) / pitch), Math.min(side - 1, Math.round((z + half) / pitch) + 1)) - value(Math.round((x + half) / pitch), Math.max(0, Math.round((z + half) / pitch) - 1)), size = Math.hypot(dx, dz) || 1;
        // Over the river the side is the bridge's girder, not a bank.
        const [fx, fz] = [x + dx / size, z + dz / size];
        return corner(name + 'foot', fx, fz, () => raised(x, z) !== undefined ? level(x, z) - lift - .03 : river?.over(fx, fz) ? level(fx, fz) - 2.6 : spans(x, z, fx, fz) ? level(x, z) - 2.6 : ground(fx, fz) - .15);
      };
      const [p, q] = [edge[at], edge[at + 1]], [a, b] = [corner(p[0]), corner(q[0])], [c, d] = [foot(q), foot(p)];
      face(a, b, c); face(a, c, d);
    }
  }
  yield;
  // Ribbons along the sleepers: each joins the next one of its own rail.
  const ties = yield* sleeperSteps(rails);
  tally.sleepers = ties;
  yield;
  let start;
  for (const [at, tie] of ties.entries()) {
    if (at % 200 === 199) yield;
    const next = ties[at + 1], joined = next && next.id === tie.id && Math.hypot(next.x - tie.x, next.z - tie.z) < 1.3;
    if (!start) start = { tie, length: 0 };
    if (joined && Math.hypot(next.x - start.tie.x, next.z - start.tie.z) < 6) continue;
    const first = start.tie, last = joined ? next : tie, length = Math.hypot(last.x - first.x, last.z - first.z);
    if (length > .3) {
      const base = position.length / 3;
      for (const [end, far] of [[first, 0], [last, Math.round(length / .6) * .6]]) for (const out of [-1.4, 1.4]) {
        const x = end.x - end.dir[1] * out, z = end.z + end.dir[0] * out;
        position.push(x, level(x, z, end.under) + .02, z);
        track.push(2 + out * 1.5 / end.gauge, far);
      }
      face(base, base + 1, base + 3); face(base, base + 3, base + 2);
    }
    start = joined ? { tie: next } : undefined;
  }
  yield;
  const parted = parapeted ? yield* apartSteps(position, track, index, raised) : undefined;
  if (parted) ({ position, track, index } = parted);
  yield;
  const geometry = new THREE.BufferGeometry();
  if (parted?.high && ownership.on) geometry.userData.track = parted.high;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  yield;
  geometry.setAttribute('track', yield* halfSteps(track, 2));
  yield;
  geometry.setIndex(index);
  // Ballast is level from side to side, and its low shoulder takes the light of the rest.
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from({ length: position.length / 3 * 4 }, (_, at) => at % 4 === 1 ? 127 : 0), 4, true));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  yield;
  if (parapeted) geometry.userData.spans = yield* cellSpanSteps(geometry);
  const mesh = new THREE.Mesh(geometry, bedMaterial(detail));
  mesh.name = trackNames.bed;
  mesh.receiveShadow = true;
  group.add(mesh);
  tally.bed = level;
  if (river) {
    // Piers every 60 m or so under the rails that cross the water: a wide cap on a round-nosed wall.
    const piers = new Parts(), { crossing, high } = river, { dir: [ux, uz] } = crossing[crossing.length >> 1], along = ({ x, z }) => x * ux + z * uz, low = data.elevation.waterY - 2;
    const runs = crossing.map(along), from = Math.min(...runs), to = Math.max(...runs), count = Math.max(1, Math.round((to - from) / 60));
    for (let i = 0; i < count; i++) {
      yield;
      const at = from + (i + .5) * (to - from) / count, here = crossing.filter(piece => Math.abs(along(piece) - at) < 2.2);
      if (!here.length) continue;
      const x = here.reduce((sum, piece) => sum + piece.x, 0) / here.length, z = here.reduce((sum, piece) => sum + piece.z, 0) / here.length, turn = [0, Math.atan2(ux, uz), 0];
      piers.box([13, 1.6, 3.2], [x, high - 3, z], '#b3b0a6', { turn, rough: .9 }).box([9.5, high - 3.6 - low, 2.2], [x, (high - 3.6 + low) / 2, z], '#a6a39a', { turn, rough: .9 });
    }
    // 강가에서 땅 위로 이어지는 구간은 나란한 선로 묶음마다 30m 간격으로, 차도를 피해 세운다.
    const rows = new Map();
    let seen = 0;
    for (const piece of rails.pieces) {
      if (++seen % 200 === 0) yield;
      const { x, z } = piece, row = Math.round(along(piece) / 30);
      if (Math.abs(along(piece) - row * 30) > 1.5 || river.over(x, z) || !river.y(x, z) || level(x, z) - ground(x, z) < 5) continue;
      (rows.get(row) ?? rows.set(row, []).get(row)).push([z * ux - x * uz, x, z]);
    }
    for (const row of rows.values()) {
      row.sort((a, b) => a[0] - b[0]);
      for (let first = 0, at = 1; at <= row.length; at++) {
        if (at < row.length && row[at][0] - row[at - 1][0] < 7) continue;
        const group = row.slice(first, at), wide = group.at(-1)[0] - group[0][0] + 3, x = group.reduce((sum, item) => sum + item[1], 0) / group.length, z = group.reduce((sum, item) => sum + item[2], 0) / group.length;
        first = at;
        if ([-.5, -.25, 0, .25, .5].some(part => streetAt(x - uz * wide * part, z + ux * wide * part))) continue;
        const top = level(x, z) - 2.4, foot = ground(x, z) - 1;
        piers.box([wide, top - foot, 1.8], [x, (top + foot) / 2, z], '#a6a39a', { turn: [0, Math.atan2(ux, uz), 0], rough: .9 });
      }
    }
    const mesh = new THREE.Mesh(piers.build(), partsMaterial('Rail bridge piers', detail, [0, -1000, 0]));
    mesh.name = 'Rail bridge piers';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  yield;
  yield* railWorks(group, data, tally, { ground, detail, plan });
  return tally;
}

const up = new THREE.Vector3(0, 1, 0), rod = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, .5, 0);
/** A thin square bar without end faces: eight triangles. A lattice beam has some sixty of them. */
function strut(parts, from, to, radius, hex, finish) {
  const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a), length = along.length(), turn = new THREE.Quaternion().setFromUnitVectors(up, along.divideScalar(length));
  parts.add(rod, new THREE.Matrix4().compose(a, turn, new THREE.Vector3(radius, length, radius)), hex, finish);
}

/** Platforms, their roofs, and the posts and beams that hold the wires: one mesh. */
function* railWorks(group, data, tally, { ground, detail, plan }) {
  const { rails, sleepers: ties } = tally, { level, raised, platforms, roofs } = plan, works = { parts: new Parts(), owners: [] }, near = { parts: new Parts(), owners: [] };
  // 고가역의 기둥, 바닥 선, 전주는 가까이서만 그리고 그림자를 드리우지 않는다(`near`). 나머지는 `works` 에 담는다.
  let parts = works.parts;
  /** 이제부터 넣는 부품의 주인. 전투에서 무너진 것만 지운다. */
  const own = (id, { parts: into, owners } = works) => { parts = into; owners.push([id, into.position.length / 3]); };
  const recorded = recordedWorks(data), built = areaIndex(data.structures.buildings.filter(item => !recorded.has(item.id))), concrete = { rough: .9 }, steel = { rough: .5, metal: .4 };
  const flat = (faces, height, hex, finish, down) => {
    const out = [];
    for (const [a, b, c] of faces) {
      const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
      for (const [x, z] of up !== Boolean(down) ? [a, b, c] : [a, c, b]) out.push(x, height(x, z), z);
    }
    if (out.length) parts.flat(out, hex, finish);
  };
  /** 변을 따라 선 벽. `inside` 의 반대쪽을 본다. */
  const wall = (edges, inside, low, high, hex, finish) => {
    const out = [];
    for (const [p, q] of edges) {
      const turned = (q[0] - p[0]) * (inside[1] - p[1]) - (q[1] - p[1]) * (inside[0] - p[0]) > 0, [a, b] = turned ? [p, q] : [q, p];
      out.push(a[0], low(...a), a[1], b[0], high(...b), b[1], b[0], low(...b), b[1], a[0], low(...a), a[1], a[0], high(...a), a[1], b[0], high(...b), b[1]);
    }
    if (out.length) parts.flat(out, hex, finish);
  };
  for (const { row, slabs, floor, high } of platforms) {
    const foot = Math.min(...row.ring.map(([x, z]) => level(x, z))) - .9, low = high ? (x, z) => floor(x, z) - platformHigh - railHigh - lift - .05 : () => foot;
    for (const slab of slabs) {
      if (slab.gone) continue;
      own(slab.id);
      flat(slab.faces, floor, '#b9b5aa', concrete);
      wall([...slab.sides, ...slab.cuts], slab.point, low, floor, '#98948a', concrete);
      if (high) own(slab.id, near);
      // On the sides along the track: the white edge and, 90 cm in, the yellow blocks for feet that cannot see.
      for (const [a, b] of slab.sides) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], { away, dir: way } = railAt(rails, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (length < 1 || away > 3 || !way || Math.abs(way[0] * dir[0] + way[1] * dir[1]) < .9) continue;
        const sign = containsPoint({ ring: row.ring, holes: row.holes ?? [] }, [(a[0] + b[0]) / 2 - dir[1] * .5, (a[1] + b[1]) / 2 + dir[0] * .5]) ? 1 : -1, over = (x, z) => floor(x, z) + .012;
        for (const [from, to, hex] of [[0, .22, '#e6e4da'], [.9, 1.2, '#d9a520']]) {
          const [p, q, r, t] = [[a, from], [b, from], [b, to], [a, to]].map(([point, far]) => [point[0] - dir[1] * far * sign, point[1] + dir[0] * far * sign]);
          flat([[p, q, r], [p, r, t]], over, hex, { rough: .8 });
        }
      }
    }
    yield;
  }
  for (const { row, box, long, size, slabs, floor, high } of roofs) {
    const item = { ring: row.ring, holes: row.holes ?? [] }, eave = (x, z) => floor(x, z) + eaveHigh, top = (x, z) => eave(x, z) + roofThick;
    const bays = Math.max(1, Math.round(size[0] / 8)), across = [-long[1], long[0]], sides = size[1] > 7 ? [-size[1] * .22, size[1] * .22] : [0], posts = [];
    for (let bay = 0; bay <= bays; bay++) for (const off of sides) {
      const far = (bay / bays - .5) * (size[0] - 2), x = box.middle[0] + long[0] * far + across[0] * off, z = box.middle[1] + long[1] * far + across[1] * off;
      // A post keeps clear of the track and stands only under the roof.
      if (containsPoint(item, [x, z]) && railAt(rails, x, z).away >= 1.4) posts.push([x, z]);
    }
    for (const slab of slabs) {
      own(slab.id);
      flat(slab.faces, top, '#7f8f97', { rough: .55, metal: .25 });
      flat(slab.faces, eave, '#cfd3d2', { rough: .7 }, true);
      wall([...slab.sides, ...slab.cuts], slab.point, eave, top, '#5f6f78', steel);
      if (slab.bare) continue;
      if (high) own(slab.id, near);
      for (const [x, z] of posts) {
        if (!containsPoint({ ring: slab.ring, holes: [] }, [x, z])) continue;
        const onto = platforms.find(platform => containsPoint({ ring: platform.row.ring, holes: platform.row.holes ?? [] }, [x, z])), y = eave(x, z);
        if (high) { strut(parts, [x, onto ? onto.floor(x, z) : level(x, z) - .3, z], [x, y, z], .13, '#8c979b', steel); continue; }
        parts.bar([x, onto ? onto.floor(x, z) : level(x, z) - .3, z], [x, y, z], .13, '#8c979b', { sides: 8, ...steel });
        for (const way of [-1, 1]) strut(parts, [x, y - .9, z], [x + across[0] * way * 1.2, y, z + across[1] * way * 1.2], .05, '#8c979b', steel);
      }
    }
    yield;
  }
  own(undefined);
  // Posts 45 m apart beside the electric tracks, with a lattice beam over as many of them as lie side by side.
  const stands = [], wires = [], tracks = new Map();
  for (const tie of ties) if (tie.electric) { if (!tracks.has(tie.id)) tracks.set(tie.id, []); tracks.get(tie.id).push(tie); }
  for (const line of tracks.values()) {
    for (let at = 8; at < line.length; at += 5) {
      const tie = line[at], across = [-tie.dir[1], tie.dir[0]];
      if (stands.some(stand => Math.hypot(stand.x - tie.x, stand.z - tie.z) < Math.max(42, stand.reach + 22) && Math.abs((tie.x - stand.x) * stand.dir[0] + (tie.z - stand.z) * stand.dir[1]) < 42)) continue;
      const high = !tie.under && raised(tie.x, tie.z) !== undefined, { reach, feet, arms } = mastFeet(tie, across, rails, high && raised);
      if (feet.some(foot => built(...foot) && !high || platforms.some(platform => containsPoint({ ring: platform.row.ring, holes: [] }, foot))) || built(tie.x, tie.z) && !high) continue;
      const base = level(tie.x, tie.z, tie.under), beam = base + 7.1;
      if (high) own(`mast/${stands.length}`, near);
      stands.push({ id: high ? `mast/${stands.length}` : undefined, x: tie.x, z: tie.z, dir: tie.dir, reach: Math.max(...reach) });
      if (high) {
        // 고가 위의 전주는 곧은 막대 셋이다.
        for (const foot of feet) strut(parts, [foot[0], base - lift, foot[1]], [foot[0], beam + .7, foot[1]], .15, '#8b9498', steel);
        for (const [from, to] of arms) strut(parts, [from[0], base - lift - .1, from[1]], [to[0], base - lift - .1, to[1]], .2, '#8b9498', steel);
        strut(parts, [feet[0][0], beam + .3, feet[0][1]], [feet[1][0], beam + .3, feet[1][1]], .14, '#8b9498', steel);
        own(undefined);
        continue;
      }
      for (const foot of feet) parts.bar([foot[0], Math.min(ground(...foot), base) - .3, foot[1]], [foot[0], beam + .7, foot[1]], .15, '#8b9498', { sides: 8, ...steel });
      const wide = Math.hypot(feet[1][0] - feet[0][0], feet[1][1] - feet[0][1]), bays = Math.max(3, Math.round(wide / 1.4)), on = (t, y) => [feet[0][0] + (feet[1][0] - feet[0][0]) * t, beam + y, feet[0][1] + (feet[1][1] - feet[0][1]) * t];
      for (const y of [0, .55]) strut(parts, on(0, y), on(1, y), .05, '#8b9498', steel);
      for (let bay = 0; bay < bays; bay++) strut(parts, on(bay / bays, bay % 2 ? .55 : 0), on((bay + 1) / bays, bay % 2 ? 0 : .55), .03, '#8b9498', steel);
    }
    yield;
  }
  // The contact wire over the middle of each electric track and the cable that carries it.
  let hung = 0;
  for (const line of tracks.values()) {
    let from = 0;
    for (let at = 1; at <= line.length; at++) {
      if (++hung % 300 === 0) yield;
      const broken = at === line.length || Math.hypot(line[at].x - line[at - 1].x, line[at].z - line[at - 1].z) > 3;
      if (!broken && at - from < 12) continue;
      const [a, b] = [line[from], line[broken ? at - 1 : at]], [low, next] = [level(a.x, a.z, a.under), level(b.x, b.z, b.under)];
      if (a !== b) for (const y of [5.4, 6.5]) wires.push(a.x, low + y, a.z, b.x, next + y, b.z);
      from = at;
    }
  }
  yield;
  let material;
  for (const [name, { parts: made, owners }] of [[trackNames.works, works], [trackNames.fittings, near]]) {
    if (!made.index.length) continue;
    const geometry = made.build(), { normal, color, finish } = geometry.attributes;
    // Directions and colours in four bytes a corner and the finish in halves: 32 bytes for 48, and no difference to be seen.
    yield;
    geometry.setAttribute('normal', bytes(normal.array));
    yield;
    geometry.setAttribute('color', colorBytes(color.array));
    yield;
    geometry.setAttribute('finish', yield* halfSteps(finish.array, 3));
    yield;
    // 주인이 있는 구간만 남긴다. 탐색만 하는 지도는 구간을 적지 않아 좌표를 GPU에 올린 뒤 놓는다.
    if (ownership.on) geometry.userData.owners = owners.map(([id, start], at) => [id, start, (owners[at + 1]?.[1] ?? normal.count) - start]).filter(([id, , count]) => id !== undefined && count);
    if (near.parts.index.length && name === trackNames.works) geometry.userData.spans = yield* cellSpanSteps(geometry);
    const mesh = new THREE.Mesh(geometry, material ??= partsMaterial(trackNames.works, detail, [0, -1000, 0]));
    mesh.name = name;
    mesh.castShadow = name === trackNames.works;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  Object.assign(tally, { platforms: platforms.length, roofs: roofs.length, stands: stands.length, masts: stands.filter(({ id }) => id), wires, raised: raised.any && raised });
}

/** One bar for every copy: a metre long along x, a metre high, a metre wide. Its two ends and its underside are left out: the next rail, the ballast and the 11 cm of a sleeper's height hide them. Six triangles. */
function boxModel(places = [0]) {
  const batch = new GeometryBatch({ textured: false });
  for (const z of places) {
    let faces = 0;
    relief({ triangle: (...corners) => { if (![2, 3, 6, 7].includes(faces++)) batch.triangle(...corners); } }, wallFrame([0, z], [1, z]), -.5, .5, 0, 1, -.5, .5);
  }
  return batch.mesh().geometry;
}

/** The same bar as a rail: rust on its sides, and a top the wheels keep bright. */
function railModel() {
  const geometry = boxModel(), { normal } = geometry.attributes, tones = new Float32Array(normal.count * 3), rust = new THREE.Color('#5a3a28'), bright = new THREE.Color('#c3c4c4');
  for (let at = 0; at < normal.count; at++) (normal.getY(at) > .5 ? bright : rust).toArray(tones, at * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  return geometry;
}

/** The rails and the sleepers around a close camera, and the wires: one mesh each. `tally` is what `railBedSteps` returned. */
export function* railSteps(group, tally) {
  const { rails, bed: level, wires, raised } = tally, ground = raised ? ({ x, z, under }) => under || raised(x, z) === undefined : undefined;
  if (!rails?.pieces.length || !level) return;
  // 고가 위의 레일과 침목은 자갈의 무늬로 보인다. 땅 위에서만 세운다.
  const ties = ground ? tally.sleepers.filter(ground) : tally.sleepers, pieces = ground ? rails.pieces.filter(ground) : rails.pieces;
  const place = new THREE.Matrix4(), put = (mesh, at, [dx, dz], [x, y, z], long, high, wide, rise = 0) => mesh.setMatrixAt(at, place.set(dx * long, 0, -dz * wide, x, rise * long, high, 0, y, dz * long, 0, dx * wide, z, 0, 0, 0, 1));
  // Pieces that run on in one line and one slope, within 2 cm, are one bar of up to 15 m.
  const bars = [];
  for (const [at, { id, a, b, dir, under }] of pieces.entries()) {
    if (at % 30 === 29) yield;
    const next = level(...b, under), last = bars.at(-1);
    if (last?.id === id && last.b[0] === a[0] && last.b[1] === a[1] && Math.hypot(b[0] - last.a[0], b[1] - last.a[1]) < 15.2) {
      const long = Math.hypot(b[0] - last.a[0], b[1] - last.a[1]), off = p => Math.abs((p.b[0] - last.a[0]) * (b[1] - last.a[1]) - (p.b[1] - last.a[1]) * (b[0] - last.a[0])) / long;
      const joints = [...last.joints, { b: last.b, level: last.next }];
      if (joints.every(p => off(p) < .02 && Math.abs(last.low + (next - last.low) * Math.hypot(p.b[0] - last.a[0], p.b[1] - last.a[1]) / long - p.level) < .02)) { Object.assign(last, { b, next, joints }); continue; }
    }
    bars.push({ id, a, b, dir, low: level(...a, under), next, joints: [] });
  }
  if (bars.length) {
    const rail = new THREE.InstancedMesh(railModel(), new THREE.MeshStandardMaterial({ name: 'Rail steel', color: '#ffffff', roughness: .5, metalness: .35, vertexColors: true }), bars.length);
    for (const [at, { a, b, low, next }] of bars.entries()) {
      if (at % 1500 === 1499) yield;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      put(rail, at, [(b[0] - a[0]) / length, (b[1] - a[1]) / length], [(a[0] + b[0]) / 2, (low + next) / 2 + sleeperHigh - .01, (a[1] + b[1]) / 2], length + .02, railHigh - sleeperHigh, .07, (next - low) / length);
    }
    rail.name = trackNames.rails;
    rail.castShadow = rail.receiveShadow = true;
    group.add(rail);
    yield;
  }
  if (ties.length) {
    // Eight sleepers 60 cm apart in a row are one copy of a model of eight, which takes an eighth of the memory. The few beside a switch stand alone.
    const material = new THREE.MeshStandardMaterial({ name: 'Concrete sleepers', color: '#5f5b54', roughness: .92 }), rows = [], single = [], together = 8, wide = .25;
    const follows = (a, b) => b && b.id === a.id && Math.abs((b.x - a.x) * a.dir[0] + (b.z - a.z) * a.dir[1] - .6) < .03 && Math.abs((b.x - a.x) * a.dir[1] - (b.z - a.z) * a.dir[0]) < .03;
    for (let at = 0, rest = 0; at < ties.length;) {
      if (at >= rest) { yield; rest = at + 32; }
      let end = at;
      const a = ties[at];
      while (end - at < together - 1 && follows(ties[end], ties[end + 1])) end++;
      const b = ties[end], long = Math.hypot(b.x - a.x, b.z - a.z), low = level(a.x, a.z, a.under), next = level(b.x, b.z, b.under);
      // A bend or a hump of more than 2 cm keeps them apart.
      const even = end - at === together - 1 && ties.slice(at + 1, end).every((tie, index) => {
        const part = (index + 1) / (together - 1);
        return Math.hypot(a.x + (b.x - a.x) * part - tie.x, a.z + (b.z - a.z) * part - tie.z) < .03 && Math.abs(low + (next - low) * part - level(tie.x, tie.z, tie.under)) < .02;
      });
      if (even) { rows.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (low + next) / 2, dir: [(b.x - a.x) / long, (b.z - a.z) / long], climb: (next - low) / long }); at = end + 1; }
      else { single.push({ x: a.x, z: a.z, y: low, dir: a.dir, climb: 0 }); at++; }
    }
    for (const [list, places] of [[rows, Array.from({ length: together }, (_, index) => (index - (together - 1) / 2) * .6 / wide)], [single, [0]]]) {
      if (!list.length) continue;
      const sleeper = new THREE.InstancedMesh(boxModel(places), material, list.length);
      for (const [at, { x, y, z, dir: [dx, dz], climb }] of list.entries()) sleeper.setMatrixAt(at, place.set(-dz * 2.4, 0, -dx * wide, x, 0, sleeperHigh + .05, -climb * wide, y - .04, dx * 2.4, 0, -dz * wide, z, 0, 0, 0, 1));
      sleeper.name = trackNames.sleepers;
      sleeper.receiveShadow = true;
      // Past this the ribbon under them shows the same stripes.
      sleeper.userData.range = [0, 110];
      group.add(sleeper);
    }
  }
  if (wires?.length) {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    if (raised && ownership.on) geometry.userData.track = { start: 0, count: wires.length / 3, size: 2 };
    const material = new THREE.LineBasicMaterial({ name: 'Rail wires', color: '#1b1d1e', transparent: true, depthWrite: false });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying float wireAway;\n' + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nwireAway = isOrthographic ? 1e3 : -mvPosition.z;');
      shader.fragmentShader = 'varying float wireAway;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= .8 * (1. - smoothstep(60., 220., wireAway));\nif (gl_FragColor.a < .02) discard;');
    };
    material.customProgramCacheKey = () => 'rail-wires';
    const mesh = new THREE.LineSegments(geometry, material);
    mesh.name = trackNames.wires;
    group.add(mesh);
  }
}
