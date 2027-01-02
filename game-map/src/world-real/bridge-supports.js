import { drain } from './steps.js';
import * as THREE from 'three';
import { bigDeck, bridgeRails, deckSides, deckThickness } from '../mapped/bridge-details.js';
import { along, measure } from '../mapped/bridge-axis.js';
import { areaIndex, boxIndex, boxOf } from '../mapped/area-index.js';
import { edgeDistance, groundWalls } from '../mapped/bridge-grade.js';
import { bridgeSites } from '../mapped/bridge-sites.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { sections } from '../mapped/viaducts.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { hanBridge } from './han-bridges.js';
import { structurePiers } from './han-structures.js';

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

/** 외곽이 기록된 접속교, 좁은 둑, 상판 밑을 판 자리(mapped/bridge-grade.js의 groundWalls)의 옆과 끝을 막는 옹벽. 외곽의 선에 서서 높은 쪽 바닥에서 낮은 쪽 땅속까지 내려간다.
 * 외곽 안이 높으면 밖을, 깎아 낸 자리라 안이 낮으면 안을 본다. 양쪽 바닥이 같은 곳에는 없다. */
export function appendArms(batch, arms, ground) {
  for (const { ring, holds } of arms) for (let index = 1; index < ring.length; index++) {
    const [ax, az] = ring[index - 1], [bx, bz] = ring[index], length = Math.hypot(bx - ax, bz - az);
    if (length < .01) continue;
    const nx = (bz - az) / length * .01, nz = (ax - bx) / length * .01, count = Math.ceil(length / wallStep), inward = holds((ax + bx) / 2 + nx, (az + bz) / 2 + nz) ? 1 : -1;
    // 두 끝의 높이는 변을 따라 3cm 들어간 자리에서 읽는다. 뾰족한 모서리의 바로 안쪽은 이웃 변의 바깥이다.
    const at = step => {
      const t = step / count, own = Math.max(Math.min(.5, .03 / length), Math.min(1 - Math.min(.5, .03 / length), t)), x = ax + (bx - ax) * own, z = az + (bz - az) * own;
      return [ax + (bx - ax) * t, az + (bz - az) * t, ground(x + nx * inward, z + nz * inward), ground(x - nx * inward, z - nz * inward), length * t];
    };
    let from = at(0);
    for (let step = 1; step <= count; step++) {
      const to = at(step), cut = from[2] + to[2] < from[3] + to[3], [p, q] = inward > 0 !== cut ? [from, to] : [to, from], high = cut ? 3 : 2, low = cut ? 2 : 3;
      if (Math.max(Math.abs(from[2] - from[3]), Math.abs(to[2] - to[3])) > .03) {
        // 땅 메시가 꺾은 자리와 몇 mm 어긋나도 틈이 보이지 않게 위로 2cm, 땅속으로 60cm 더 간다.
        const [a, b, c, d] = [[p[0], p[high] + .02, p[1]], [q[0], q[high] + .02, q[1]], [p[0], p[low] - .6, p[1]], [q[0], q[low] - .6, q[1]]], uv = [[p[4] / 5, a[1] / 5], [q[4] / 5, b[1] / 5], [p[4] / 5, c[1] / 5], [q[4] / 5, d[1] / 5]];
        batch.triangle(a, c, b, [uv[0], uv[2], uv[1]]);
        batch.triangle(b, c, d, [uv[1], uv[2], uv[3]]);
      }
      from = to;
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

const riverSpan = 55, served = 40;
/** 큰 다리에서 `rows`가 닿지 않는 나머지의 기둥 줄. `pierRows`는 가장 긴 변 하나의 길이에만 줄을 세우므로, 둘레를 여러 점으로 적은 다리는 거의 전부가 기둥 없이 뜬다.
 * 이어지는 옆선을 따라 55m마다 줄을 세우고, 40m 안에 상판으로 이어진 기둥이 있으면 건너뛴다. 교각 자리를 측량한 다리(`record`)는 그 자리를 먼저 쓰고 측량한 범위 안에는 더 세우지 않는다.
 * `stands(점, 길이 방향)`은 기둥이 설 수 있는 자리인지이다. */
export function* moreRows(deck, rows, stands, record) {
  const made = [], inside = point => containsPoint(deck, point), mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  if (record) {
    const at = along(record);
    for (const s of record.piers.at) {
      const cuts = [];
      let run;
      for (let off = -60; off <= 60; off += .5) { if (inside(at(s, off))) { if (!run) cuts.push(run = [off, off]); run[1] = off; } else run = undefined; }
      for (const [left, right] of cuts) {
        const wide = right - left - 3.2, count = Math.max(1, Math.round(wide / pierSpacing));
        const row = Array.from({ length: count + 1 }, (_, i) => at(s, left + 1.6 + wide * i / count)).filter(point => stands(point, record.way));
        if (row.length > 1) made.push(row);
      }
    }
  }
  const measured = record && measure(record), columns = [...rows, ...made].flat();
  const near = point => columns.some(other => Math.hypot(other[0] - point[0], other[1] - point[1]) < served && [.2, .4, .6, .8].every(t => inside(mid(point, other, t))));
  const surveyed = point => { if (!measured) return false; const [s] = measured(point), [from, to] = record.piers.range; return s > from - 20 && s < to + 20; };
  for (const side of deckSides(deck).sort((a, b) => b.length - a.length)) {
    const total = side.reduce((sum, { length }) => sum + length, 0), count = Math.max(1, Math.round(total / riverSpan));
    for (let i = 0; i < count; i++) for (const shift of reachOfShift) {
      yield;
      let left = total * (i + .5) / count + shift, k = 0;
      while (k < side.length - 1 && left > side[k].length) left -= side[k++].length;
      const { a, way, length } = side[k], edge = mid(a, [a[0] + way[0], a[1] + way[1]], Math.max(0, Math.min(length, left)));
      const normal = [-way[1], way[0]], sign = [1, -1].find(turn => inside([edge[0] + normal[0] * turn * 2, edge[1] + normal[1] * turn * 2]));
      if (!sign) break;
      const at = distance => [edge[0] + normal[0] * sign * distance, edge[1] + normal[1] * sign * distance], row = [];
      if (near(at(1.6)) || surveyed(edge)) break;
      let wide = 1.6;
      while (inside(at(wide + 1.1)) && wide < 60) wide += .5;
      const gaps = Math.max(1, Math.round((wide - 1.6) / pierSpacing));
      if (wide >= 4) for (let n = 0; n <= gaps; n++) row.push(at(1.6 + (wide - 1.6) * n / gaps));
      if (row.length < 2 || !row.every(point => stands(point, way))) continue;
      made.push(row);
      columns.push(...row);
      break;
    }
  }
  return made;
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

export function* supportSteps(group, data, ground, paths, { bridge, span: material = bridge }) {
  const street = areaIndex(data.street.roadSurfaces);
  const { water } = data.surface, walls = new GeometryBatch(), posts = [], piers = [], sites = bridgeSites(data);
  const pathAt = areaIndex(paths), waterAt = areaIndex(water);
  const onPath = point => Boolean(pathAt(...point));
  const inWater = point => Boolean(waterAt(...point));
  // The rail bridge of Jamsil is only a street and a cycle way in the records: a long deck over water stands on piers whatever its source.
  const long = ({ ring, crossesWater, widthM }) => crossesWater && widthM >= 5 && Math.hypot(Math.max(...ring.map(([x]) => x)) - Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([, z]) => z)) - Math.min(...ring.map(([, z]) => z))) > 260;
  // Only the tiles of Seoul carry the settled list of bridges (tools/geography/bridge-decks.mjs).
  const lanes = data.ramps && areaIndex(data.mobility.roads.filter(road => !roadIsFootpath(road))), blocked = (x, z) => !waterAt(x, z) && Boolean(lanes(x, z) || pathAt(x, z));
  const crossed = data.ramps && crossedBy(data);
  const airUnder = deck => (x, z) => deck.deckY - deckThickness - (waterAt(x, z) ? data.elevation.waterY : ground(x, z));
  /** 더 낮은 상판이나 고가가 그 자리를 덮는지. 기둥이 아래층 상판을 뚫지 않게 한다. */
  const lower = data.ramps && boxIndex([...data.mobility.bridges.filter(item => item.ring?.length > 3 && !item.stones).map(item => [...boxOf(item, 1), { shape: item, y: item.deckY }]), ...(data.viaducts?.strips ?? []).flatMap(strip => {
    const rows = sections(strip);
    return rows.slice(1).map((b, i) => { const a = rows[i], shape = { ring: [a.l, b.l, b.r, a.r, a.l], holes: [] }; return [...boxOf(shape, 1), { shape, y: (a.y + b.y) / 2 }]; });
  })]);
  const below = (deck, x, z) => lower(x, z).some(([west, north, east, south, { shape, y }]) => x >= west && x <= east && z >= north && z <= south && y < deck.deckY - 1.2 && containsPoint(shape, [x, z]));
  const beside = (item, deck) => { const hits = deck.ring.filter(([x, z]) => containsPoint(item, [x, z]) || edgeDistance(item, x, z) < 4).length; return hits > deck.ring.length / 2; };
  const stand = (deck, rows) => {
    const top = deck.deckY - deckThickness;
    for (const row of rows) {
      // 같은 다리가 자료에 두세 번 들어 있으면 겹쳐 선 기둥의 주인도 같다.
      const own = 'pier ' + row[0].map(Math.round);
      for (const [x, z] of row) posts.push(columnAt(own, x, Math.min(ground(x, z), waterAt(x, z) || deck.crossesWater && !row.slim ? data.elevation.waterY : Infinity) - 1.5, z, top, row.slim ? .55 : 1));
      posts.push(capAt(own, row[0], row.at(-1), top, row.slim ? .5 : 1));
      piers.push({ at: row, r: .62 * (row.slim ? .55 : 1), top, own });   // 전투가 미는 자리(battle/pier-stand.js)
    }
  };
  for (const deck of data.mobility.bridges.filter(item => item.role === 'official_deck_outline' || long(item))) {
    yield;
    const site = sites.find(item => item.deck === deck), open = point => onPath(point) || inWater(point);
    if (site) appendEnds(walls, site, ground, onPath, inWater);
    else yield* appendAbutments(walls, deck, ground, street, open, ([x, z]) => !data.ramps || deck.deckY - ground(x, z) < 2.5);
    const record = hanBridge(deck.id) ?? structurePiers(deck.sourceId ?? deck.id, data.manifest?.tile), rows = deck.crossesWater && !record ? pierRows(deck, water, onPath, site?.spans, crossed) : [];
    // 한 줄도 없으면 아래의 22m 간격이 다리 전체에 선다.
    if (data.ramps && (record || !site?.spans && rows.length && bigDeck(deck))) {
      const air = airUnder(deck);
      rows.push(...yield* moreRows(deck, rows, (point, way) => air(...point) > under && !onPath(point) && !crossed(point, way) && !below(deck, ...point), record));
    }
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
  if (data.arms?.length || data.banks?.length || data.wells?.length) appendArms(walls, groundWalls(data), ground);
  yield;
  const mesh = addBatch(group, walls, material, { cast: true });
  if (mesh) mesh.name = 'Bridge abutments';
  if (!posts.length) return;
  group.userData.piers = piers;
  yield* postSteps(group, posts, material);
}

const column = new THREE.CylinderGeometry(.62, .62, 1, 14), cap = new THREE.BoxGeometry(1, 1, 1), helper = new THREE.Object3D();
const placed = (geometry, owner, place) => { helper.rotation.set(0, 0, 0); place(helper); helper.updateMatrix(); return { geometry, owner, matrix: helper.matrix.clone() }; };
const columnAt = (owner, x, low, z, top, thick) => placed(column, owner, each => { each.position.set(x, (low + top) / 2, z); each.scale.set(thick, top - low, thick); });
const capAt = (owner, [ax, az], [bx, bz], top, thick) => placed(cap, owner, each => {
  each.position.set((ax + bx) / 2, top - .4 * thick, (az + bz) / 2);
  each.rotation.y = -Math.atan2(bz - az, bx - ax);
  each.scale.set(Math.hypot(bx - ax, bz - az) + 2 * thick, .8 * thick, 1.5 * thick);
});

/** 조각의 기둥과 머리보를 한 메시에 적는다. 드로우콜은 하나이고, 단계와 화면 밖, 가림은 칸마다 고른다(part-spans.js). 전투는 교각의 제 구간을 지운다(battle/pier-stand.js). */
function* postSteps(group, posts, material) {
  const room = posts.reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0), corners = posts.reduce((sum, { geometry }) => sum + geometry.index.count, 0);
  const position = new Float32Array(room * 3), normal = new Int8Array(room * 4), uv = new Float32Array(room * 2), index = new (room > 65535 ? Uint32Array : Uint16Array)(corners), owners = [], at = new THREE.Vector3(), turn = new THREE.Matrix3();
  let vertex = 0, corner = 0;
  for (const [number, { geometry: { attributes, index: order }, owner, matrix }] of posts.entries()) {
    const { count } = attributes.position;
    turn.getNormalMatrix(matrix);
    for (let i = 0; i < count; i++) {
      at.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix).toArray(position, (vertex + i) * 3);
      at.fromBufferAttribute(attributes.normal, i).applyMatrix3(turn).normalize();
      normal[(vertex + i) * 4] = Math.round(at.x * 127); normal[(vertex + i) * 4 + 1] = Math.round(at.y * 127); normal[(vertex + i) * 4 + 2] = Math.round(at.z * 127);
    }
    uv.set(attributes.uv.array, vertex * 2);
    for (let i = 0; i < order.count; i++) index[corner++] = vertex + order.array[i];
    if (owners.at(-1)?.[0] === owner) owners.at(-1)[2] += count; else owners.push([owner, vertex, count]);
    vertex += count;
    if (number % 40 === 39) yield;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  if (ownership.on) geometry.userData.owners = owners;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Bridge columns';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
