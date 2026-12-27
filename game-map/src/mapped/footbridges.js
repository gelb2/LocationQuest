// 정본: [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
// 그림과 전투가 같은 중심선, 이음매, 기둥, 계단을 쓴다. 좌표는 조각 안의 m다.
import { roadIsFootpath } from './road-roles.js';

export const footWidth = 3, footDepth = .8, stairWidth = 2.4, tread = .3, landingDepth = 2.4, pierRadius = .3;
const maxStairTreads = 400;
// battle/strip-shape.js의 고가 칸과 같은 길이로 나눈다.
export const footSpanCount = length => Math.max(1, Math.round(length / 32));

// 서울 연속수치지도 A0070000의 보도교(BRK002). 지도 조각에는 용도가 빠져 원자료 행 번호로 대조한다.
// `viaducts.py`가 이미 foot으로 표시한 고가와 별개로 교량 면으로 남은 항목이다.
const footOutlines = [
  31, 56, 57, 61, 73, 93, 95, 126, 129, 147, 236, 240, 258, 259, 264, 265, 342, 367, 373, 386, 389, 478, 483, 487, 508,
  511, 514, 515, 523, 552, 599, 612, 613, 614, 689, 690, 698, 834, 869, 875, 879, 888, 905, 910, 913, 935, 941, 954,
  967, 968, 969, 970, 971, 977, 978, 1005, 1038, 1039, 1045, 1049, 1067, 1068, 1069, 1070, 1080, 1134, 1135, 1229,
  1230, 1237, 1238, 1240, 1243, 1246, 1280, 1300, 1444, 1448, 1480, 1490, 1493, 1496, 1500, 1509, 1510, 1511, 1512,
  1517, 1518, 1519, 1522, 1523,
];
// 같은 보도교와 겹치는 서울시 OA-11674 상판. 도시 사이에 행 번호가 겹치므로 조각도 대조한다.
// 광주시 교량대장 133은 차로가 없고 총 폭 4m가 모두 보도다.
const footSites = [
  '-20_-2|498', '-12_-2|294', '-8_-2|662', '-7_8|562', '-5_5|202', '-5_5|203', '-2_5|577', '-2_5|578', '-2_5|579',
  '-2_5|580', '-2_5|581', '-1_4|14', '0_4|197', '0_4|198', '-7_0|235', '-7_0|237', '-22_-2|518', '-21_-1|530',
  '-21_-1|531', '1_4|190', '-8_-9|61', '-8_-8|64', '-7_-14|126', '-19_-5|170', '-28_-3|341', '-23_0|334', '10_21|133',
];

export function walksOver(item, tile) {
  if (item.foot || roadIsFootpath(item) || item.role === 'footbridge') return true;
  if (item.middles?.length || item.rail) return false;
  if (/보행|인도교|보도교|보도육교|도보교|구름다리|서울로 7017/.test(item.name)) return true;
  if (item.role !== 'official_deck_outline') return false;
  const id = String(item.sourceId ?? item.id).split(':')[0];
  if (id.startsWith('bridges/ngii-bridge_area/A0070000-')) return footOutlines.includes(Number(id.split('-').at(-1)));
  return footSites.includes(tile + '|' + id.split('/')[1]);
}

export function stairPlan(deckY, groundAtDistance) {
  if (groundAtDistance(0) >= deckY) return { count: 0, rise: 0, landing: 0, run: 0 };
  for (let count = 2; count <= maxStairTreads; count++) {
    const run = count * tread + landingDepth;
    const rise = Math.max(0, deckY - groundAtDistance(run)) / count;
    if (rise <= .15 || count === maxStairTreads) return { count, rise, landing: Math.floor(count / 2), run };
  }
}

function stairs([x, z], ux, uz, deckY, ground) {
  const at = (distance, y, side = 0) => [x + ux * distance - uz * side, y, z + uz * distance + ux * side];
  const plan = stairPlan(deckY, d => ground(x + ux * d, z + uz * d));
  if (!plan.rise) return;
  const firstRun = plan.landing * tread, landingY = deckY - plan.rise * plan.landing;
  const [px, , pz] = at(firstRun + landingDepth / 2, 0), base = ground(px, pz) - .08;
  const pier = landingY - .1 > base && [px, base, pz, landingY - .1];
  return { ...plan, at, ux, uz, deckY, firstRun, landingY, pier };
}

/** 상판 양쪽 가장자리를 이은 단면. 굽은 자리에서는 양쪽 단면이 벌어지지 않게 방향을 이등분한다. */
export function footPlan({ path, deckY, wideM = footWidth }, ground, picture = false) {
  const points = path.filter(([x, z], i) => !i || x !== path[i - 1][0] || z !== path[i - 1][1]);
  if (points.length < 2) return;
  let length = 0;
  const legs = points.slice(1).map(([x, z], i) => {
    const dx = x - points[i][0], dz = z - points[i][1], run = Math.hypot(dx, dz), start = length;
    length += run;
    return { ux: dx / run, uz: dz / run, start, run };
  });
  const edges = points.map(([x, z], i) => {
    const a = legs[Math.max(i - 1, 0)], b = legs[Math.min(i, legs.length - 1)];
    const scale = wideM / 2 / Math.max(.5, 1 + a.ux * b.ux + a.uz * b.uz);
    const dx = (-a.uz - b.uz) * scale, dz = (a.ux + b.ux) * scale;
    return { l: [x + dx, z + dz], r: [x - dx, z - dz] };
  });
  // 고가와 같은 32m 기준이다. 칸 한가운데를 미리 나눠 놓아 끊어지는 순간에는 잘라 그릴 필요가 없다.
  const count = footSpanCount(length), half = length / (count * 2);
  const halves = Array.from({ length: count * 2 }, () => ({ rows: [], piers: [] }));
  const part = at => Math.min(halves.length - 1, Math.floor(at / half));
  let pier = (length % 10 || 10) / 2;
  for (const [i, { ux, uz, start, run }] of legs.entries()) {
    const a = edges[i], b = edges[i + 1], end = start + run;
    const leg = legs[i];
    if (picture) Object.assign(leg, { a, b, spans: [], posts: { l: [], r: [] }, columns: [] });
    const mix = (side, t) => a[side].map((value, axis) => value + (b[side][axis] - value) * t);
    let row = a;
    for (let j = Math.floor(start / half); j < halves.length; j++) {
      const until = (j + 1) * half, rows = halves[j].rows;
      if (!rows.length) rows.push(row);
      const last = until >= end || j === halves.length - 1, t = (until - start) / run;
      const next = last ? b : { l: mix('l', t), r: mix('r', t) };
      if (picture) leg.spans.push({ row, next, index: j });
      rows.push(row = next);
      if (last) break;
    }
    // 난간대는 칸을 나누기 전의 한 변을 기준으로 세워 개수와 간격을 유지한다.
    if (picture) for (const side of ['l', 'r']) {
      const n = Math.ceil(Math.hypot(b[side][0] - a[side][0], b[side][1] - a[side][1]) / 2);
      for (let k = i ? 1 : 0; n && k <= n; k++) leg.posts[side].push({ index: part(start + run * k / n), at: mix(side, k / n) });
    }
    for (; pier < end; pier += 10) {
      const x = points[i][0] + ux * (pier - start), z = points[i][1] + uz * (pier - start);
      const base = ground(x, z) - .08;
      if (deckY - footDepth <= base) continue;
      const index = part(pier), at = [x, base, z, deckY - footDepth];
      halves[index].piers.push(at);
      if (picture) leg.columns.push({ index, at });
    }
  }
  halves[0].stairs = stairs(points[0], -legs[0].ux, -legs[0].uz, deckY, ground);
  halves.at(-1).stairs = stairs(points.at(-1), legs.at(-1).ux, legs.at(-1).uz, deckY, ground);
  return { length, count, deckY, width: wideM, halves, legs };
}
