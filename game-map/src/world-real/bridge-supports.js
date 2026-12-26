import { drain } from './steps.js';
import * as THREE from 'three';
import { bridgeRails, deckThickness } from '../mapped/bridge-details.js';
import { areaIndex } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { bridgeSites } from '../mapped/bridge-sites.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';

const wallStep = 1.2, pierSpacing = 8.5;

/** A wall under each land end of a road bridge, set back from the edge, with a return at both sides. It holds the bank the street stands on.
 * `meets`: 길이 상판과 같은 높이로 만나는 자리인지. 밑으로 지나는 길에는 벽을 세우지 않는다.
 * 큰 다리는 둘레가 2km를 넘어 쉰 점마다 쉰다. */
function* appendAbutments(batch, deck, ground, street, open, meets) {
  const top = deck.deckY - deckThickness + .04, depth = 3.9;
  const panel = (p, q) => {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [a, b, c, d] = [[p[0], top, p[1]], [q[0], top, q[1]], [p[0], Math.min(top, ground(...p)) - 2.6, p[1]], [q[0], Math.min(top, ground(...q)) - 2.6, q[1]]];
    const uv = [[0, a[1] / 5], [length / 5, b[1] / 5], [0, c[1] / 5], [length / 5, d[1] / 5]];
    batch.triangle(a, b, c, [uv[0], uv[1], uv[2]]);
    batch.triangle(b, d, c, [uv[1], uv[3], uv[2]]);
  };
  let looked = 0;
  for (let index = 1; index < deck.ring.length; index++) {
    const [ax, az] = deck.ring[index - 1], [bx, bz] = deck.ring[index];
    const length = Math.hypot(bx - ax, bz - az), count = Math.ceil(length / wallStep);
    if (!length) continue;
    const normal = [(bz - az) / length, (ax - bx) / length], middle = [(ax + bx) / 2, (az + bz) / 2];
    const inside = containsPoint(deck, [0, 1].map(axis => middle[axis] + normal[axis] * .5)) ? 1 : -1;
    const move = (point, reach) => [0, 1].map(axis => point[axis] + normal[axis] * inside * reach);
    const fits = point => { const back = move(point, -.8); return Boolean(street(...back)) && meets(back) && !open(move(point, depth)); };
    let standing = false, here = fits([ax, az]);
    for (let step = 0; step <= count; step++) {
      if (++looked % 50 === 0) yield;
      const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
      const next = step < count && fits(q), holds = here && next;
      here = next;
      if (holds) panel(move(p, depth), move(q, depth));
      if (holds !== standing) panel(p, move(p, depth));
      standing = holds;
    }
  }
}

/** A wall whose top and foot follow their own lines. `top` and `foot` give the height at a part of the way. */
function screen(batch, a, b, top, foot, thick = .45, from = 0) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), side = [(b[1] - a[1]) / length * thick, (a[0] - b[0]) / length * thick], count = Math.max(1, Math.round(length / 2));
  const at = (part, back) => [a[0] + (b[0] - a[0]) * part + side[0] * back, a[1] + (b[1] - a[1]) * part + side[1] * back];
  for (let step = 0; step < count; step++) {
    const [p, q] = [step / count, (step + 1) / count], uv = (part, y) => [(from + part * length) / 5, y / 5];
    for (const back of [0, 1]) {
      const [[ax, az], [bx, bz]] = [at(p, back), at(q, back)], [t1, t2, f1, f2] = [top(p), top(q), foot(p), foot(q)];
      const corners = [[[ax, t1, az], uv(p, t1)], [[bx, t2, bz], uv(q, t2)], [[ax, f1, az], uv(p, f1)], [[bx, f2, bz], uv(q, f2)]];
      for (const face of back ? [[0, 1, 2], [1, 3, 2]] : [[0, 2, 1], [1, 2, 3]]) batch.triangle(...face.map(index => corners[index][0]), face.map(index => corners[index][1]));
    }
    const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = [at(p, 0), at(q, 0), at(q, 1), at(p, 1)];
    batch.triangle([ax, top(p), az], [bx, top(q), bz], [cx, top(q), cz]);
    batch.triangle([ax, top(p), az], [cx, top(q), cz], [dx, top(p), dz]);
  }
}

/** The wall below each end of a photographed bridge and the wings that hold the bank beside it. */
function appendEnds(batch, { deck, runs, run }, ground, open, wet) {
  const line = (a, b) => [.1, .3, .5, .7, .9].map(part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]);
  const free = (a, b) => !line(a, b).some(open), first = (list, fits) => list.find(fits) ?? list.at(-1);
  const move = (point, along, by, out, off) => [0, 1].map(axis => point[axis] + along[axis] * by + out[axis] * off);
  for (const [end, inward] of [['a', run.along], ['b', run.along.map(value => -value)]]) {
    const corner = run[end], other = runs.find(item => item !== run), far = other && ['a', 'b'].map(key => other[key]).sort((p, q) => Math.hypot(p[0] - corner[0], p[1] - corner[1]) - Math.hypot(q[0] - corner[0], q[1] - corner[1]))[0];
    const corners = [[corner, run.out], [far && Math.hypot(far[0] - corner[0], far[1] - corner[1]) < deck.widthM * 1.6 ? far : move(corner, inward, 0, run.out, -deck.widthM), run.out.map(value => -value)]];
    const depth = first([3.4, 2.4, 1.4], by => free(...corners.map(([point, out]) => move(point, inward, by, out, 0)))), face = corners.map(([point, out]) => move(point, inward, depth, out, 1.1));
    const top = deck.deckY - deckThickness + .04, low = ([x, z]) => Math.min(top, ground(x, z), ground(x + 3, z), ground(x - 3, z), ground(x, z + 3), ground(x, z - 3)) - 2.4;
    const foot = (p, q) => { const levels = line(p, q).map(low); return part => levels[Math.round(part * 4)]; };
    screen(batch, ...face, () => top, foot(...face));
    for (const [index, [point, out]] of corners.entries()) {
      const tip = first([7, 5.4, 4], off => free(face[index], move(point, inward, -6.5, out, off))), end = move(point, inward, -6.5, out, tip), drop = deck.deckY - .25 - ground(...end);
      // A bank that is as high as the street, or falls straight into the water, needs no wing. The block ends in it.
      if (drop < 1.6 || line(face[index], end).some(wet)) screen(batch, face[index], move(face[index], inward, -depth - 1.5, out, 0), () => top, foot(face[index], face[index]), .45, 3);
      else screen(batch, face[index], end, part => deck.deckY - .25 - (drop - .4) * part ** 1.25, foot(face[index], end), .45, 3);
    }
  }
}

/** 상판을 가로지르는 차도 위인지 묻는 함수. 상판이 나르는 제 길(상판과 나란한 길)과 물속은 세지 않는다. */
export function crossedBy(data) {
  const roads = areaIndex(data.mobility.roads.filter(road => !roadIsFootpath(road)).flatMap(road => (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, at) => {
    const a = line[at], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, way = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], side = [-way[1] * road.widthM / 2, way[0] * road.widthM / 2];
    return { ring: [[a[0] + side[0], a[1] + side[1]], [b[0] + side[0], b[1] + side[1]], [b[0] - side[0], b[1] - side[1]], [a[0] - side[0], a[1] - side[1]], [a[0] + side[0], a[1] + side[1]]], holes: [], way };
  })))), water = areaIndex(data.surface.water);
  return (point, along) => { const hit = !water(...point) && roads(...point); return Boolean(hit) && Math.abs(hit.way[0] * along[0] + hit.way[1] * along[1]) < .9; };
}

/** 다리 끝에서 30%와 70%(기록이 있으면 경간마다)의 기둥 줄. `crossed`가 있으면 가로지르는 차도를 피해 상판을 따라 9m까지 줄을 옮기고, 자리가 없으면 그 차도의 기둥만 뺀다. */
export function pierRows(deck, water, open, spans, crossed) {
  const side = bridgeRails(deck, water).map(run => ({ ...run, length: Math.hypot(run.end[0] - run.start[0], run.end[1] - run.start[1]) }))
    .sort((a, b) => b.length - a.length)[0];
  if (!side) return [];
  const { start, end, normal } = side;
  const inside = [1, -1].find(sign => containsPoint(deck, [0, 1].map(i => (start[i] + end[i]) / 2 + normal[i] * sign * 2)));
  if (!inside) return [];
  // A bridge over the wide river whose record gives no spans stands on a row of piers about every 55 m of the part in this tile.
  const river = !spans && side.length > 220 && Math.max(2, Math.round(side.length / 55)), narrow = river && deck.widthM < 10;
  const first = narrow ? .9 : 1.6, spacing = narrow ? Math.max(1.4, deck.widthM - 2.4) : pierSpacing;
  const along = [0, 1].map(i => (end[i] - start[i]) / side.length);
  return (spans ? Array.from({ length: spans - 1 }, (_, index) => (index + 1) / spans) : river ? Array.from({ length: river }, (_, index) => (index + .5) / river) : [.3, .7]).map(part => {
    const row = shift => {
      const at = distance => [0, 1].map(i => start[i] + (end[i] - start[i]) * part + along[i] * shift + normal[i] * inside * distance);
      const columns = [];
      for (let distance = first; containsPoint(deck, at(distance)) && containsPoint(deck, at(distance + (narrow ? .3 : 1))); distance += spacing) {
        if (!open(at(distance))) columns.push(at(distance));
      }
      return columns;
    };
    const here = row(0);
    if (!crossed || !here.some(point => crossed(point, along))) return here;
    for (const shift of reachOfShift.slice(1)) {
      const moved = row(shift);
      if (moved.length >= here.length && !moved.some(point => crossed(point, along))) return moved;
    }
    return here.filter(point => !crossed(point, along));
  }).filter(columns => columns.length > 1);
}

const under = 1.6, reachOfShift = [0, 3, -3, 6, -6, 9, -9];

export const plainPiers = (...args) => drain(plainPierSteps(...args));

/** Piers for a long deck the rule above leaves in the air: a row about every 22 m along its longest direction, moved up to 9 m off a lane or a path.
 * `air` is the height of the open space below the deck at a point. A deck under 6 m wide stands on one column at a time.
 * 진입로가 한 면으로 묶인 큰 다리(동작대교)는 폭이 390m라 줄 하나를 옮겨 볼 때마다 쉰다. */
export function* plainPierSteps(deck, air, blocked) {
  let from, to, long = 0;
  for (const a of deck.ring) for (const b of deck.ring) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > long) [from, to, long] = [a, b, d]; }
  if (long < 30) return [];
  // The longest diagonal leans across a wide deck. The longest edge does not.
  if (deck.widthM > long * .12) {
    let edge = 0;
    deck.ring.slice(1).forEach((b, index) => { const a = deck.ring[index], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > edge) { edge = d; from = a; to = b; } });
  }
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length], across = [-along[1], along[0]];
  const span = deck.ring.map(([x, z]) => (x - from[0]) * along[0] + (z - from[1]) * along[1]), start = Math.min(...span), run = Math.max(...span) - start, count = Math.round(run / 22), rows = [];
  const side = deck.ring.map(([x, z]) => (x - from[0]) * across[0] + (z - from[1]) * across[1]), [low, high] = [Math.min(...side), Math.max(...side)];
  const at = (u, v) => [from[0] + along[0] * u + across[0] * v, from[1] + along[1] * u + across[1] * v], places = [];
  for (let v = low; v <= high; v += .5) places.push(v);
  for (let index = 1; index < count; index++) for (const shift of reachOfShift) {
    yield;
    const u = start + run * index / count + shift, on = v => containsPoint(deck, at(u, v)), left = places.find(on);
    if (left === undefined) continue;
    const right = places.findLast(on), wide = right - left, gaps = wide < 6 ? 0 : Math.max(1, Math.round((wide - 3) / pierSpacing));
    const stands = gaps ? Array.from({ length: gaps + 1 }, (_, i) => left + 1.5 + (wide - 3) * i / gaps) : [(left + right) / 2];
    const row = stands.map(v => at(u, v)).filter(point => containsPoint(deck, point) && air(...point) > under);
    if (!row.length || row.some(point => blocked(...point))) continue;
    rows.push(Object.assign(row, { slim: deck.widthM < 4.5 }));
    break;
  }
  return rows;
}

export const assembleBridgeSupports = (...args) => drain(supportSteps(...args));

export function* supportSteps(group, data, ground, paths, { bridge: material }) {
  const street = areaIndex(data.street.roadSurfaces);
  const { water } = data.surface, walls = new GeometryBatch(), columns = [], caps = [], piers = [], sites = bridgeSites(data);
  const pathAt = areaIndex(paths), waterAt = areaIndex(water);
  const onPath = point => Boolean(pathAt(...point));
  const inWater = point => Boolean(waterAt(...point));
  // The rail bridge of Jamsil is only a street and a cycle way in the records: a long deck over water stands on piers whatever its source.
  const long = ({ ring, crossesWater, widthM }) => crossesWater && widthM >= 5 && Math.hypot(Math.max(...ring.map(([x]) => x)) - Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([, z]) => z)) - Math.min(...ring.map(([, z]) => z))) > 260;
  // Only the tiles of Seoul carry the settled list of bridges (tools/geography/bridge-decks.mjs).
  const lanes = data.ramps && areaIndex(data.mobility.roads.filter(road => !roadIsFootpath(road))), blocked = (x, z) => !waterAt(x, z) && Boolean(lanes(x, z) || pathAt(x, z));
  const crossed = data.ramps && crossedBy(data);
  const airUnder = deck => (x, z) => deck.deckY - deckThickness - (waterAt(x, z) ? data.elevation.waterY : ground(x, z));
  const beside = (item, deck) => { const hits = deck.ring.filter(([x, z]) => containsPoint(item, [x, z]) || edgeDistance(item, x, z) < 4).length; return hits > deck.ring.length / 2; };
  const stand = (deck, rows) => {
    const top = deck.deckY - deckThickness;
    for (const row of rows) {
      for (const [x, z] of row) columns.push([x, Math.min(ground(x, z), waterAt(x, z) || deck.crossesWater && !row.slim ? data.elevation.waterY : Infinity) - 1.5, z, top, row.slim ? .55 : 1]);
      caps.push([row[0], row.at(-1), top, row.slim ? .5 : 1]);
      piers.push({ at: row, r: .62 * (row.slim ? .55 : 1), top });   // 전투가 미는 자리(battle/pier-stand.js)
    }
  };
  for (const deck of data.mobility.bridges.filter(item => item.role === 'official_deck_outline' || long(item))) {
    yield;
    const site = sites.find(item => item.deck === deck), open = point => onPath(point) || inWater(point);
    if (site) appendEnds(walls, site, ground, onPath, inWater);
    else yield* appendAbutments(walls, deck, ground, street, open, ([x, z]) => !data.ramps || deck.deckY - ground(x, z) < 2.5);
    const rows = deck.crossesWater ? pierRows(deck, water, onPath, site?.spans, crossed) : [];
    if (rows.length || !data.ramps) stand(deck, rows);
    else stand(deck, yield* plainPierSteps(deck, airUnder(deck), blocked));
  }
  // A long footbridge of the map stands on columns too, unless it is the walk of a road bridge.
  const main = data.ramps ? data.mobility.bridges.filter(item => item.role === 'official_deck_outline') : [];
  for (const deck of data.ramps ? data.mobility.bridges : []) {
    if (deck.role === 'official_deck_outline' || deck.stones || long(deck) || main.some(item => beside(item, deck))) continue;
    yield;
    stand(deck, yield* plainPierSteps(deck, airUnder(deck), blocked));
  }
  yield;
  const mesh = addBatch(group, walls, material, { cast: true });
  if (mesh) mesh.name = 'Bridge abutments';
  const helper = new THREE.Object3D();
  /** 긴 다리의 기둥은 120m 칸마다 묶음을 나눠 시야 밖의 칸을 그리지 않는다. */
  function instances(geometry, rows, place, spot, name) {
    const cells = new Map();
    for (const row of rows) { const [x, z] = spot(row), key = Math.floor(x / 120) + ',' + Math.floor(z / 120); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(row); }
    for (const own of cells.values()) standRow(geometry, own, place, name);
  }
  function standRow(geometry, rows, place, name) {
    const batch = new THREE.InstancedMesh(geometry, material, rows.length);
    rows.forEach((row, index) => {
      helper.rotation.set(0, 0, 0);
      place(row);
      helper.updateMatrix();
      batch.setMatrixAt(index, helper.matrix);
    });
    batch.name = name;
    batch.castShadow = batch.receiveShadow = true;
    if (ownership.on) batch.userData.support = true;
    group.add(batch);
  }
  if (!columns.length) return;
  group.userData.piers = piers;
  instances(new THREE.CylinderGeometry(.62, .62, 1, 14), columns, ([x, low, z, top, thick]) => {
    helper.position.set(x, (low + top) / 2, z);
    helper.scale.set(thick, top - low, thick);
  }, ([x, , z]) => [x, z], 'Bridge columns');
  instances(new THREE.BoxGeometry(1, 1, 1), caps, ([[ax, az], [bx, bz], top, thick]) => {
    helper.position.set((ax + bx) / 2, top - .4 * thick, (az + bz) / 2);
    helper.rotation.y = -Math.atan2(bz - az, bx - ax);
    helper.scale.set(Math.hypot(bx - ax, bz - az) + 2 * thick, .8 * thick, 1.5 * thick);
  }, ([[ax, az], [bx, bz]]) => [(ax + bx) / 2, (az + bz) / 2], 'Bridge caps');
}
