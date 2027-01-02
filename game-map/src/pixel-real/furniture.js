import { axisOf, green as greenLight, signalAt } from '../mapped/signal-clock.js';
import { dot, stain } from './grain.js';
import { deckInk } from './ground.js';
import { ink } from './inks.js';
import { fill, trace } from './raster.js';
import { drawStop, roadDir } from './stop-picture.js';
import { land } from './world.js';

export { roadDir };

const paints = ['#e7e5dd', '#cfd1ce', '#3c4148', '#7b8187', '#efece2', '#3d5f92', '#b03c32', '#b4b8b6', '#d8a63a'].map(color => ink(color));
const pane = ink('#2b3d4a'), tire = ink('#23262b'), steel = ink('#66706f'), bulb = ink('#ffe9b4', true), post = ink('#8d8f88'), wood = ink('#80664c'), red = ink('#e2503f', true), green = ink('#46cf7c', true), plate = ink('#2f6fb5'), yellow = ink('#f0b93a'), hydrant = ink('#c2402f'), box = ink('#7d8f86');
const stone = ink('#b3a587'), crest = ink('#ded2b2'), joint = ink('#7c725c'), brick = ink('#a98468'), rail = ink('#d4d3c8'), pier = ink('#8d897c'), foam = ink('#d4ece4');

/** A parked car seen from above, turned the way it stands. Cars are dressing. */
export function drawCar(sheet, { point: [x, z], axis: [ax, az], seed }) {
  const { metres } = sheet;
  if (metres > 1.3) return;
  const y = sheet.ground(x, z), paint = paints[seed % paints.length], reach = Math.ceil(2.6 / metres), [cx, cy] = sheet.project(x, z, y), lit = sheet.shaded(x, z, y + 1.4) ? -2.6 : 0, half = Math.max(.95, metres * .75);
  for (let row = -reach; row <= reach; row++) for (let col = -reach; col <= reach; col++) {
    const dx = (Math.floor(cx) + col + .5 - cx) * metres, dz = (Math.floor(cy) + row + .5 - cy) * metres, u = dx * ax + dz * az, v = dz * ax - dx * az, side = Math.abs(u), end = Math.abs(v);
    if (side > half || end > 2.2) continue;
    const sx = Math.floor(cx) + col, sy = Math.floor(cy) + row, window = end > .75 && end < 1.35 && side < half - metres * .4, roof = end <= .75;
    sheet.put(sx, sy, y + .4, tire, 4 + lit);
    sheet.put(sx, sy - 1, y + (roof || window ? 1.6 : 1.1), window ? pane : paint, (window ? 8.5 : roof ? 10 : 8.2) - (end > 2.2 - metres ? 1.4 : 0) - (side > half - metres && metres < .7 ? 1 : 0) + lit);
  }
}

function pole(sheet, x, z, height, color, tone = 7, baseY = sheet.ground(x, z)) {
  const [px, py] = sheet.project(x, z, baseY), tall = Math.round(height * sheet.lift), sx = Math.floor(px), sy = Math.floor(py);
  for (let up = 0; up < tall; up++) sheet.put(sx, sy - up, baseY + up / sheet.lift + .3, color, tone);
  for (let step = 1; step < tall; step++) sheet.darken(sx + step, sy + step, baseY, 1.4);
  return { x: sx, y: sy - tall, base: baseY, top: baseY + height };
}

export function drawPost(sheet, item) {
  const { kind, point: [x, z], toRoad, heightM = 7, y } = item, { metres, dusk } = sheet;
  if (metres > (kind === 'lamp' || kind === 'signal' ? 1 : .7)) return;
  if (kind === 'stop') {
    drawStop(sheet, item);
    return;
  }
  const [dx, dz] = roadDir(toRoad), baseY = y ?? sheet.ground(x, z);
  if (kind === 'lamp') {
    const head = pole(sheet, x, z, heightM, steel, 7, baseY), topY = baseY + heightM;
    const [hx, hy] = sheet.project(x + dx * 1.75, z + dz * 1.75, topY), bx = Math.floor(hx), by = Math.floor(hy);
    trace([[head.x, head.y], [bx, by]], (col, row) => sheet.put(col, row, topY + 1, steel, 8));
    sheet.put(bx, by, topY + 1.1, bulb, dusk ? 12 : 8);
    if (dusk) sheet.put(bx, by + 1, topY + 1.1, bulb, 10);
  } else if (kind === 'signal') {
    pole(sheet, x, z, 6.2, steel, 7, baseY);
    const armY = baseY + 5.95, [ax, ay] = sheet.project(x, z, armY), [ex, ey] = sheet.project(x + dx * 4.2, z + dz * 4.2, armY);
    const sx = Math.floor(ax), sy = Math.floor(ay), tx = Math.floor(ex), ty = Math.floor(ey);
    trace([[sx, sy], [tx, ty]], (col, row) => sheet.put(col, row, armY + 1, steel, 7));
    sheet.put(tx, ty, armY + 1, steel, 7);
    const len = Math.hypot(ex - ax, ey - ay) || 1, ux = (ex - ax) / len, uy = (ey - ay) / len;
    // 멈춘 그림은 신호의 첫 순간을 그린다. 3D와 같은 축 규칙이다.
    const go = signalAt(0, axisOf([dx, dz])) === greenLight;
    for (let step = 0; step < 3; step++) {
      const lx = Math.floor(ex - ux * step), ly = Math.floor(ey - uy * step) + 1, lit = step === (go ? 0 : 2);
      sheet.put(lx, ly, armY + (lit ? 1.2 : 1.1), lit ? (go ? green : red) : tire, lit ? 9 : 5);
    }
  } else if (kind === 'utility_pole') {
    const head = pole(sheet, x, z, 9, post, 7.4, baseY);
    for (let step = -1; step <= 1; step++) sheet.put(head.x + step, head.y + 1, head.top + 1, wood, 7);
  } else if (kind === 'hydrant' || kind === 'power_box') {
    const [px, py] = sheet.project(x, z, baseY).map(Math.floor), tall = kind === 'hydrant' ? 2 : Math.max(2, Math.round(1.6 * sheet.lift));
    for (let up = 0; up < tall; up++) for (let col = 0; col < (kind === 'hydrant' ? 1 : 2); col++) sheet.put(px + col, py - up, baseY + .8, kind === 'hydrant' ? hydrant : box, up === tall - 1 ? 10 : 7 - col);
  } else {
    const head = pole(sheet, x, z, 2.8, steel, 7, baseY);
    sheet.put(head.x, head.y, head.top + 1, kind === 'guide_sign' ? green : yellow, 9);
    sheet.put(head.x + 1, head.y, head.top + 1, kind === 'guide_sign' ? green : yellow, 8);
  }
}

const tiles = ink('#4d5660'), ridge = ink('#b9b5a6'), vine = ink('#5d8f45'), wisteria = ink('#9a78cf'), boulder = ink('#a39886'), juniper = ink('#2f5a35'), seatWood = ink('#b07c46');
/** The thing a course photographs in a park, and the split rock with its tree. They stand a little south of the marker. */
export function drawSpot(sheet, { kind, thing, point: [x, north] }) {
  const { metres } = sheet, z = north + 5, y = sheet.ground(x, z), [cx, cy] = sheet.project(x, z, y).map(Math.round), px = value => Math.max(1, Math.round(value / metres)), up = value => Math.round(value * sheet.lift);
  if (kind === '타워') return drawTower(sheet, x, north);
  if (metres > 1) return;
  if (kind === '바위') {
    const heap = (dx, wide, tall) => { for (let col = -wide; col <= wide; col++) { const high = Math.round(tall * Math.sqrt(1 - (col / (wide + .5)) ** 2)); for (let row = 0; row <= high; row++) sheet.put(cx + dx + col, cy - row, y + 1, boulder, 6 + row / high * 4 - (col > 0 ? 1.4 : 0) + (dot(col + dx, row) > 190 ? -1 : 0)); } };
    heap(px(-4), px(2), up(2));
    heap(px(2), px(3), up(3.4));
    for (let row = 0; row < up(7); row++) { const wide = px(1.9) * Math.sin(Math.PI * Math.min(1, (row + 1.5) / (up(7) + 1))) ** .6; for (let col = -Math.round(wide); col <= wide; col++) sheet.put(cx + px(1) + col, cy - up(2.6) - row, y + 4 + row / sheet.lift, juniper, 5.6 + row / up(7) * 3 - col / wide * 1.6 + (dot(col, row) > 170 ? 1.4 : 0)); }
  } else if (thing === '파고라' || thing === '정자') {
    const hall = thing === '정자', wide = px(hall ? 3.4 : 3.1), deep = up(hall ? 2.4 : 1.2) + px(1.4), tall = up(2.4);
    for (const side of [-1, 1]) for (let row = 0; row <= tall; row++) sheet.put(cx + side * (wide - 1), cy - row, y + 1, hall ? red : ridge, 7);
    for (let row = 0; row <= deep; row++) {
      const half = hall ? Math.round(wide * (1 - row / (deep + 2) * .92)) : wide;
      for (let col = -half; col <= half; col++) sheet.put(cx + col, cy - tall - row, y + 3 + row * .1, hall ? tiles : dot(cx + col, row) > 200 ? wisteria : vine, (hall ? 7.4 : 7) - col / half * 1.6 + (row === 0 ? -2 : 0) + (hall && Math.abs(col) === half ? 3 : 0));
    }
  } else if (thing === '벤치' || thing === '미세먼지 안내판') {
    for (const side of [-1, 1]) for (let col = 0; col < px(1.8); col++) { sheet.put(cx + side * px(1.6) + col - (px(1.8) >> 1), cy, y + .6, seatWood, 9); sheet.put(cx + side * px(1.6) + col - (px(1.8) >> 1), cy - 1, y + .9, seatWood, 7); }
    if (thing !== '벤치') for (let row = 0; row < up(3); row++) for (let col = 0; col <= px(.8); col++) sheet.put(cx + col, cy - row, y + 1 + row / sheet.lift, row > up(1) && (row + col) % 3 === 0 ? [green, yellow, red][row % 3] : plate, 7.5);
  }
}

const towerWhite = ink('#e9e7e1'), towerGlass = ink('#3c5966'), towerRed = ink('#c8402f');
/** N서울타워 as 3D draws it (street-buildings/namsan-tower.js): the shaft, the drum of glazed floors and the banded mast, lit from the upper left.
 * It stands on its base building's roof, about 9 m up. It shows at every step of the zoom. */
function drawTower(sheet, x, z) {
  const { metres } = sheet, base = sheet.ground(x, z) + 9, [cx, cy] = sheet.project(x, z, base).map(Math.round);
  const profile = [[0, 7.6], [117, 5.9], [119, 9], [121.5, 12.6], [140, 13.4], [145.5, 8.6], [146, 7.6], [152, 6.2], [152, 3.4], [236.7, .12]];
  const radius = h => { for (let at = 1; at < profile.length; at++) { const [h0, r0] = profile[at - 1], [h1, r1] = profile[at]; if (h <= h1) return r0 + (r1 - r0) * (h - h0) / Math.max(.01, h1 - h0); } return 0; };
  const rows = Math.round(236.7 * sheet.lift);
  for (let row = 0; row <= rows; row++) {
    const h = row / sheet.lift, half = Math.max(.5, radius(h) / metres), band = h > 121.5 && h < 140 && (h - 121.5) % 5.8 > 1.6;
    const ink = h > 152 ? (Math.floor((h - 152) / 12) % 2 ? towerRed : towerWhite) : band ? towerGlass : towerWhite;
    for (let col = -Math.ceil(half); col <= Math.ceil(half); col++) {
      if (Math.abs(col) > half + .5) continue;
      sheet.put(cx + col, cy - row, base + h + 2, ink, 7.6 - col / Math.max(1, half) * 2.2 + (band ? 1 : 0), band ? 1 : 0);
    }
  }
}

const walls = { garden_wall: [1.7, brick, 1.3], retaining_wall: [1.9, pier, 1.3], revetment: [1.4, pier, 1.3], median: [1, rail, 1], fence: [1.1, rail, .7], city_wall: [4.4, stone, 9] };
/** Walls along a path. The fortress wall keeps its battlements at every step of the zoom. */
export function drawFence(sheet, { role, path }) {
  if (role === 'weir') {
    // Water breaks white over the sill.
    const y = sheet.ground(...path[0]), line = path.map(([x, z]) => sheet.project(x, z, y));
    fill([[...line, line[0]]], sheet.width, sheet.height, (row, from, to) => { for (let col = from; col < to; col++) sheet.put(col, row, y + .4, pier, 7.6 + stain(col * 2, row * 2)); });
    trace(line, (col, row) => { for (const side of [0, 1]) if (dot(col, row + side) > 60) sheet.put(col + side, row, y + .5, foam, 9 + (row & 1)); });
    return;
  }
  const [height, color, until] = walls[role] ?? walls.fence, fort = role === 'city_wall', tall = fort ? Math.max(4, Math.round(height * sheet.lift)) : Math.max(1, Math.round(height * sheet.lift)), thick = fort ? Math.max(1, Math.round(1.4 / sheet.metres)) : 1;
  if (sheet.metres > until) return;
  trace(path.map(([x, z]) => [x / sheet.metres, z / sheet.metres]), (px, pz, run) => {
    const x = (px + .5) * sheet.metres, z = (pz + .5) * sheet.metres, y = sheet.ground(x, z), [sx, sy] = sheet.project(x, z, y).map(Math.floor), step = Math.floor(run);
    if (sx < 0 || sx >= sheet.width || sy < -9 || sy > sheet.height + 40) return;
    for (let up = 0; up < tall; up++) {
      const seams = fort && ((up + (step >> 2 & 1)) % 3 === 0 || (step + up) % 5 === 0);
      sheet.put(sx, sy - up, y + up / sheet.lift + .5, seams ? joint : color, 7.2 + (dot(px, up) > 200 ? .9 : 0) - (up === 0 ? 1.6 : 0) + (role === 'fence' && step % 3 ? -1.2 : 0));
    }
    for (let back = 0; back < thick; back++) {
      const merlon = fort && step % 5 < 3;
      sheet.put(sx, sy - tall - back, y + height + .6, fort ? crest : color, (merlon ? 11 : 8) - back * .4);
      if (merlon && back === 0) sheet.put(sx, sy - tall - 1, y + height + .7, crest, 10);
    }
  });
}

const jar = ink('#6b3f2c'), leaf = ink('#5c8f45'), blooms = ['#e0607a', '#f0c04a', '#efe6d2'].map(color => ink(color)), crate = ink('#a9824f'), tub = ink('#b9563c');
export function drawClutter(sheet, { x, z, kind, seed }) {
  const { metres } = sheet, y = sheet.ground(x, z), [cx, cy] = sheet.project(x, z, y).map(Math.round), size = Math.max(2, Math.round(.9 / metres)), light = sheet.shaded(x, z, y + .8) ? -2.6 : 0;
  const block = (left, top, wide, tall, color, tone) => { for (let row = 0; row < tall; row++) for (let col = 0; col < wide; col++) sheet.put(left + col, top + row, y + .9, color, tone - (col === wide - 1 ? 1.6 : 0) - (row === tall - 1 ? 2 : 0) + (row === 0 && col < wide - 1 ? 1.4 : 0) + light); };
  for (let index = 0; index < 2 + seed % 3; index++) {
    const left = cx + (index % 3) * (size + 1), top = cy + (index > 2 ? size + 1 : 0);
    if (kind === 0) block(left, top, size, size + 1, jar, 7.6);
    else if (kind === 1) { block(left, top + 1, size, size, tub, 7.4); block(left, top - 1, size, 2, leaf, 8.4); sheet.put(left + index % size, top - 1, y + 1, blooms[(seed + index) % 3], 9.5 + light); }
    else if (kind === 2) block(left, top, size + 1, size, crate, 8.4);
    else block(left, top, size * 2, size, leaf, 7 + index % 2);
  }
}

/** Distance from a point to a straight line between two ends. */
function gap([[ax, az], [bx, bz]], x, z) {
  const dx = bx - ax, dz = bz - az, part = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - part * dx, z - az - part * dz);
}

/** One stretch of a viaduct: its side, its road, path or bed of rails, and a parapet where the edge is open air. */
export function drawDeck(sheet, { a, b, rail: tracks, foot }) {
  const { lift } = sheet, y = (a.y + b.y) / 2, thick = Math.max(1, Math.round(1.8 * lift)), color = deckInk(tracks ? land.ballast : foot ? land.walk : land.road);
  const edges = [[a.l, b.l, a.left || b.left], [a.r, b.r, a.right || b.right]].map(([from, to, joined]) => ({ line: [sheet.project(...from, a.y), sheet.project(...to, b.y)], joined }));
  for (const { line: [p, q], joined } of edges) if (!joined) {
    const [[ax, ay], [bx, by]] = p[0] < q[0] ? [p, q] : [q, p];
    for (let col = Math.max(0, Math.floor(ax)); col < Math.min(sheet.width, bx); col++) {
      const edge = Math.round(ay + (by - ay) * (col + .5 - ax) / (bx - ax || 1));
      for (let down = 0; down <= thick; down++) sheet.put(col, edge + down, y - .2 - down / lift, pier, down ? 5.4 : 8.4);
    }
  }
  const [{ line: [p, q] }, { line: [s, t] }] = edges;
  fill([[p, q, t, s, p]], sheet.width, sheet.height, (row, from, to) => {
    for (let col = from; col < to; col++) {
      const [px, pz] = sheet.plan(col, row, y), grain = dot(px, pz), lamp = sheet.lampAt((px + .5) * sheet.metres, (pz + .5) * sheet.metres);
      sheet.put(col, row, y + .1, color, 8 + stain(px, pz) * .6 + (tracks ? grain > 190 ? 1.2 : grain < 60 ? -1.2 : 0 : grain < 12 ? -1.2 : 0) + (sheet.shadedAt(px, pz, y + .3) ? -3.2 : 0) + lamp * 3.6, Number(lamp * 1.5 > .12 + grain / 400));
      sheet.floor(col, row, y);
    }
  });
  const rim = Math.max(1, Math.round(lift));
  for (const { line, joined } of edges) if (!joined) trace(line, (col, row) => sheet.put(col, row - rim, y + 1, rail, 10));
}

/** 상부구조의 막대 하나를 제 색으로 그린다. 높이 비교(`put`)가 상판 밑의 것을 가리고 위의 것을 덮는다.
 * 굵기는 막대가 그림에 드리우는 폭이다. 옆(실제 폭)과 위(높이)를 막대가 뻗은 방향에 직각으로 잰다. */
export function drawStructure(sheet, { path: [[ax, az], [bx, bz]], levels: [ay, by], width, height, color }) {
  const from = sheet.project(ax, az, ay), to = sheet.project(bx, bz, by), dx = to[0] - from[0], dy = to[1] - from[1], long = Math.hypot(dx, dy);
  // 땅에서의 옆 방향. 세로 막대는 동서를 옆으로 삼는다.
  const flat = Math.hypot(bx - ax, bz - az), sx = flat > 1e-6 ? (az - bz) / flat : 1, sz = flat > 1e-6 ? (bx - ax) / flat : 0;
  const nx = long > 1e-6 ? -dy / long : 1, ny = long > 1e-6 ? dx / long : 0;
  const across = (width * Math.abs(sx * nx + sz * ny) + height * sheet.lift * sheet.metres * Math.abs(ny)) / sheet.metres;
  // 긴 축을 따라 한 화소씩 가고, 짧은 축으로 채워 비스듬한 막대도 틈이 없다.
  const steep = Math.abs(ny) < Math.abs(nx), major = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const thick = Math.max(1, Math.round(across / Math.max(Math.SQRT1_2, Math.abs(steep ? nx : ny)))), paint = ink(color);
  for (let step = 0; step <= major; step++) {
    const t = step / major, x = from[0] + dx * t, y = from[1] + dy * t, at = ay + (by - ay) * t;
    const left = Math.round(steep ? x - (thick - 1) / 2 : x), top = Math.round(steep ? y : y - (thick - 1) / 2);
    for (let k = 0; k < thick; k++) sheet.put(left + (steep ? k : 0), top + (steep ? 0 : k), at, paint, k ? 7 : 10);
  }
}

/** The deck with its sides, rails and street, at the height of the streets it joins. */
export function drawBridge(sheet, { ring, rails, deckY, waterY, widthM }) {
  const { metres, lift } = sheet, points = ring.map(([x, z]) => sheet.project(x, z, deckY)), thick = Math.max(1, Math.round(1.1 * lift));
  for (let index = 1; index < ring.length; index++) {
    const [[ax, ay], [bx, by]] = points[index - 1][0] < points[index][0] ? [points[index - 1], points[index]] : [points[index], points[index - 1]];
    for (let col = Math.max(0, Math.floor(ax)); col < Math.min(sheet.width, bx); col++) {
      const foot = Math.round(ay + (by - ay) * (col + .5 - ax) / (bx - ax || 1));
      // The street runs on where the deck ends.
      const [px, pz] = sheet.plan(col, foot + 3, deckY);
      if (sheet.streetAt(px, pz)) {
        for (let down = 0; down <= (deckY - sheet.ground(px * metres, pz * metres)) * lift + 1; down++) sheet.put(col, foot + down, deckY - down / lift, deckInk(land.road), 7.6);
        continue;
      }
      for (let down = 0; down <= thick; down++) sheet.put(col, foot + down, deckY - .2 - down / lift, pier, down ? 5.4 : 8.4);
      if (metres < 1.3 && col % Math.round(14 / metres) < Math.max(1, 1.2 / metres)) for (let down = thick; down < (deckY - waterY) * lift + 1; down++) sheet.put(col, foot + down, deckY - 1 - down / lift, pier, 4.4);
    }
  }
  fill([points], sheet.width, sheet.height, (row, from, to) => {
    for (let col = from; col < to; col++) {
      const [px, pz] = sheet.plan(col, row, deckY), grain = dot(px, pz), shade = sheet.shadedAt(px, pz, deckY + .3) ? -3.2 : 0;
      const kind = sheet.deckAt(px, pz), edge = widthM > 9 && Math.min(...rails.map(ends => gap(ends, (px + .5) * metres, (pz + .5) * metres)));
      sheet.put(col, row, deckY + .1, deckInk(edge && edge < 2.6 ? land.walk : kind), (edge && edge < 2.6 && edge > 2.6 - metres ? 9.2 : 8) + stain(px, pz) * .6 + (grain < 12 ? -1.2 : 0) + shade);
      sheet.floor(col, row, deckY);
    }
  });
  const rim = Math.max(1, Math.round(1 * lift));
  for (const [a, b] of rails) trace([a, b].map(([x, z]) => sheet.project(x, z, deckY)), (col, row, run) => {
    for (let up = 0; up <= rim; up++) if (up === rim || Math.floor(run) % 3 === 0) sheet.put(col, row - up, deckY + 1 + up / lift, rail, up === rim ? 10.5 : 6.5);
  });
}
