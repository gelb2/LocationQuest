// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 길바닥 글자를 놓을 자리와 크기. 기록된 자리에서 화살표와 다른 글자를 피해 길을 따라 앞뒤로 옮기고, 차도 폭에 맞춰 줄인다. 들어갈 자리가 없으면 그리지 않는다.
import { areaIndex, boxIndex, boxOf } from './area-index.js';
import { roadIsFootpath } from './road-roles.js';

/** 글자 한 줄의 길이(m), 앞뒤와 옆의 빈틈, 옮길 수 있는 거리, 읽을 수 있는 가장 좁은 글자 간격. */
const long = 2.6, gap = .25, beside = .1, reach = 12, narrow = .5, radius = 2.4;

/** 글자 네모(가운데 x·z, 가는 방향, 길이와 폭의 절반)가 볼록 도형과 겹치는지. */
export function covers(x, z, fx, fz, along, half, ring) {
  let f0 = Infinity, f1 = -Infinity, s0 = Infinity, s1 = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const dx = ring[i][0] - x, dz = ring[i][1] - z, f = dx * fx + dz * fz, s = dz * fx - dx * fz;
    if (f < f0) f0 = f; if (f > f1) f1 = f; if (s < s0) s0 = s; if (s > s1) s1 = s;
  }
  if (f0 >= along || f1 <= -along || s0 >= half || s1 <= -half) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], nx = a[1] - b[1], nz = b[0] - a[0];
    let low = Infinity, high = -Infinity;
    for (let k = 0; k < ring.length; k++) { const at = (ring[k][0] - x) * nx + (ring[k][1] - z) * nz; if (at < low) low = at; if (at > high) high = at; }
    const spread = Math.abs(fx * nx + fz * nz) * along + Math.abs(fx * nz - fz * nx) * half;
    if (low >= spread || high <= -spread) return false;
  }
  return true;
}

/** 차가 다니는 바닥인지. 보도는 차도 도형이 겹친 자리만 차도로 본다. */
function roadway({ mobility, street }) {
  const surfaces = street?.roadSurfaces ?? [], paved = areaIndex([...surfaces.filter(({ role }) => role !== 'sidewalk'), ...street?.crosswalks ?? []]), footway = areaIndex(surfaces.filter(({ role }) => role === 'sidewalk'));
  const ways = areaIndex(mobility.roads.filter(road => road.ring?.length > 3 && !roadIsFootpath(road)));
  return (x, z) => Boolean(paved(x, z)) || !footway(x, z) && Boolean(ways(x, z));
}

/** 자리 `at`에서 차도 끝까지 재어 `word.fit`(간격)과 `word.shift`(옆으로 옮길 거리)를 정한다. 읽을 폭이 없으면 false다. */
function fits(word, at, on) {
  const { fx, fz, count } = word, whole = count * word.step / 2 + .1, far = whole + .9;
  // 원래 크기로 들어가는 자리가 대부분이다. 성긴 간격으로 먼저 보고, 걸리는 곳이 있을 때만 차도 끝까지 잰다.
  let clear = true;
  for (let row = -1; row < 2 && clear; row++) for (let i = 0; i < 9 && clear; i++) {
    const f = at + row * long / 2, s = (i / 4 - 1) * whole;
    clear = on(word.x + fx * f - fz * s, word.z + fz * f + fx * s);
  }
  if (clear) { word.fit = word.step; word.shift = 0; return true; }
  let low = -far, high = far;
  for (let row = -1; row < 2; row++) {
    const cx = word.x + fx * (at + row * long / 2), cz = word.z + fz * (at + row * long / 2);
    // 기록이 차도 끝에 걸리면 1m 안의 차도에서 시작한다.
    let start = 0;
    while (start <= 1 && !on(cx - fz * start, cz + fx * start)) start = start > 0 ? -start : .5 - start;
    if (start > 1) return false;
    let left = start, right = start;
    while (left > low && on(cx - fz * (left - .25), cz + fx * (left - .25))) left -= .25;
    while (right < high && on(cx - fz * (right + .25), cz + fx * (right + .25))) right += .25;
    low = Math.max(low, left); high = Math.min(high, right);
  }
  low += .1; high -= .1;
  word.fit = Math.min(word.step, (high - low) / count);
  if (word.fit < Math.min(narrow, word.step)) return false;
  const half = word.fit * count / 2;
  word.shift = Math.max(low + half, Math.min(high - half, 0));
  return true;
}

/** 놓을 글자 `{ text, x, z, fx, fz, step, along }`: 가운데, 운전자가 가는 방향, 글자 간격, 길을 따라 잰 길이. */
export function roadWords(data) {
  const words = [], arrows = [];
  for (const road of data.mobility.roads) for (const { type, text, points } of road.markings ?? []) {
    if (type === 'fill' && points?.length > 2) arrows.push([...boxOf({ ring: points }, radius), points]);
    if (type !== 'text' || !text || points?.length !== 2) continue;
    const [[ax, az], [bx, bz]] = points, length = Math.hypot(bx - ax, bz - az), count = [...text].length;
    if (length >= .5) words.push({ text, count, x: (ax + bx) / 2, z: (az + bz) / 2, fx: (bx - ax) / length, fz: (bz - az) / length, step: Math.min(1.05, 3 / count), fit: 0, shift: 0, put: undefined });
  }
  if (!words.length) return words;
  const on = roadway(data), arrowsAt = boxIndex(arrows), wordsAt = boxIndex(words.map(word => [word.x - reach * 2, word.z - reach * 2, word.x + reach * 2, word.z + reach * 2, word]));
  const blocked = (x, z, { fx, fz }, along, half, others) => {
    for (const box of arrowsAt(x, z)) if (x > box[0] && x < box[2] && z > box[1] && z < box[3] && covers(x, z, fx, fz, along, half, box[4])) return true;
    for (const { put } of others) if ((put.x - x) ** 2 + (put.z - z) ** 2 < 25 && covers(x, z, fx, fz, along, half, put.ring)) return true;
    return false;
  };
  /** 고른 자리를 촘촘히 다시 잰다. 한 점이라도 차도 밖이면 false다. */
  const paved = (x, z, { fx, fz }, along, half) => {
    for (let row = -2; row < 3; row++) for (let i = 0, n = Math.ceil(half * 8); i <= n; i++) {
      const f = row * along / 2, s = (i / n * 2 - 1) * half;
      if (!on(x + fx * f - fz * s, z + fz * f + fx * s)) return false;
    }
    return true;
  };
  /** 기록된 자리에서 가까운 곳부터 찾아 놓는다. 온전히 차도 안인 자리가 없으면 끝이 조금 걸치는 가장 가까운 자리에 둔다. */
  const settle = (word, others, [least, most]) => {
    const { x, z, fx, fz, count } = word, slim = Math.min(narrow, word.step) * count / 2 - 1;
    let edge;
    // 앞뒤 글자 사이가 좁으면 길이를 줄여 다시 찾는다.
    for (let squeeze = 1; squeeze > .5 && !edge; squeeze -= .2) for (let i = 0; i <= reach * 4; i++) {
      const at = (i % 2 ? -1 : 1) * Math.ceil(i / 2) / 2;
      if (at < least || at > most) continue;
      const cx = x + fx * at, cz = z + fz * at;
      // 옆으로 1m까지 옮겨도 겹치는 자리는 차도 폭을 재지 않는다.
      if (slim > 0 && blocked(cx, cz, word, long * squeeze / 2, slim, others) || !fits(word, at, on)) continue;
      const along = long * Math.min(squeeze, Math.max(.7, word.fit / word.step)) / 2, half = word.fit * count / 2, px = cx - fz * word.shift, pz = cz + fx * word.shift;
      if (blocked(px, pz, word, along + gap, half + beside, others)) continue;
      const inside = paved(px, pz, word, along, half);
      if (!inside && edge) continue;
      const corner = (f, s) => [px + fx * f * along - fz * s * half, pz + fz * f * along + fx * s * half];
      edge = { x: px, z: pz, along: along * 2, step: word.fit, ring: [corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)] };
      if (inside) break;
    }
    word.put = edge;
  };
  /** 앞뒤로 갈 수 있는 끝. 같은 차로에 앞뒤로 적힌 글자의 순서를 지킨다. 두 번 측량한 같은 글자는 하나만 놓으므로 undefined다. */
  const span = (word, others) => {
    const { x, z, fx, fz } = word;
    let least = -reach, most = reach;
    for (const other of others) {
      const dx = other.x - x, dz = other.z - z, first = dx * fx + dz * fz;
      if (fx * other.fx + fz * other.fz < .9 || Math.abs(dz * fx - dx * fz) > 2 || Math.abs(first) > reach) continue;
      if (other.text === word.text && Math.abs(first) < 1.5) return undefined;
      const now = (other.put.x - x) * fx + (other.put.z - z) * fz;
      if (first > 0) most = Math.min(most, now); else least = Math.max(least, now);
    }
    return [least, most];
  };
  const around = word => wordsAt(word.x, word.z).map(([, , , , other]) => other).filter(({ put }) => put);
  /** 같은 차로에서 바로 앞과 바로 뒤에 놓인 글자. */
  const neighbours = (word, others) => [1, -1].flatMap(way => {
    let best, least = reach;
    for (const other of others) {
      const dx = other.x - word.x, dz = other.z - word.z, first = (dx * word.fx + dz * word.fz) * way;
      if (first > 0 && first < least && word.fx * other.fx + word.fz * other.fz > .9 && Math.abs(dz * word.fx - dx * word.fz) < 2) { best = other; least = first; }
    }
    return best ? [best] : [];
  });
  const lost = [];
  for (const word of words) {
    const others = around(word), ends = span(word, others);
    if (!ends) continue;
    settle(word, others, ends);
    if (!word.put) lost.push(word);
  }
  // 빽빽한 세 줄의 가운데 글자는 앞뒤 글자를 밀어내고 셋을 함께 다시 놓는다. 하나라도 자리가 없으면 되돌린다.
  for (const word of lost) {
    const pair = neighbours(word, around(word)), was = pair.map(({ put }) => put);
    if (!pair.length) continue;
    for (const other of pair) other.put = undefined;
    for (const each of [word, ...pair]) {
      const others = around(each), ends = span(each, others);
      if (ends) settle(each, others, ends);
    }
    if (word.put && pair.every(({ put }) => put)) continue;
    word.put = undefined;
    pair.forEach((other, i) => { other.put = was[i]; });
  }
  return words.filter(({ put }) => put).map(({ text, fx, fz, put: { x, z, step, along } }) => ({ text, x, z, fx, fz, step, along }));
}
