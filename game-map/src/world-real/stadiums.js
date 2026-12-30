// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { Parts } from './parts.js';
import { crowd } from './scenery.js';

export const stadiumKind = '경기장';

const concrete = '#a9a599', paving = '#8b887f', pale = '#c9c5b8', steel = '#535a5e', membrane = '#e4e1d6', glazing = '#8fa0a6';
const metal = { rough: .43, metal: .42 }, stone = { rough: .9 }, cloth = { rough: .7 };

/** 경기장마다 그 자리의 기록(첫째가 관중석 윤곽), 지붕의 윤곽, 관중석과 지붕의 모양. 높이의 근거는 정본에 있다. */
const specs = {
  월드컵경기장: { own: ['gis_buildings/11440000010270', 'osm/relation/9176866'], model: worldCup },
  '목동 주경기장': { own: ['osm/relation/9093921', 'gis_buildings/11470000030470', 'gis_buildings/11470000224580'], cover: 'gis_buildings/11470000030470', model: bowl, base: 3, rake: .38, dip: -.1, seats: '#2f4c86', covered: '#b0382f', roof: 19, lamps: [45, 135, 225, 315] },
  목동야구장: { own: ['osm/way/1154016635', 'gis_buildings/11470000117770', 'gis_buildings/11470000224570', 'ngii/B0010000000R908I2'], cover: 'gis_buildings/11470000117770', model: bowl, base: 2.5, rake: .3, dip: 0, seats: '#8b9196', covered: '#3f6f93', roof: 18, lamps: [20, 100, 180, 215] },
  효창운동장: { own: ['osm/relation/4147859'], model: bowl, base: 3, rake: .24, dip: 0, seats: '#2f86ad', covered: '#d9713a', shade: [303, 327, 11], lamps: [0, 90, 180, 270] },
  잠실야구장: { own: ['ngii/B0010000000RQOKTU'], model: bowl, base: 4, rake: .85, dip: -.9, seats: '#2c4e8e', covered: '#2c4e8e', rim: true, lamps: [15, 75, 135, 195, 255, 315] },
};

/** 첫 기록이 이 조각에 있어야 선다. 이웃 조각의 겹친 기록은 그 조각의 줄이 지운다. */
export function stadiumPlan(plan, buildings) {
  const spec = specs[plan.thing], shells = spec.own.map(id => buildings.find(item => item.sourceId === id)).filter(Boolean), [main] = shells;
  if (main?.sourceId !== spec.own[0]) return undefined;
  const around = main.holes?.[0] ?? main.ring, xs = around.map(p => p[0]), zs = around.map(p => p[1]);
  return { ...plan, shells, point: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2], floor: main.baseY };
}

/** 가운데에서 한 방향으로 나가며 윤곽을 만나는 가장 가까운 거리와 먼 거리. */
function reach(rings, [x, z], angle) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let near = Infinity, far = 0;
  for (const ring of rings) for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], ex = ring[i][0] - ax, ez = ring[i][1] - az, cross = dx * ez - dz * ex;
    if (Math.abs(cross) < 1e-8) continue;
    const away = ((ax - x) * ez - (az - z) * ex) / cross, along = ((ax - x) * dz - (az - z) * dx) / cross;
    if (away > 0 && along >= 0 && along <= 1) { near = Math.min(near, away); far = Math.max(far, away); }
  }
  return far ? [near, far] : undefined;
}

/** 각도마다 {dx, dz, inner, outer}. 윤곽이 없는 방향에서 끊어 이어진 구간으로 나눈다. */
function runs(rings, point, count) {
  const slices = Array.from({ length: count }, (_, i) => {
    const angle = i * 2 * Math.PI / count, met = reach(rings, point, angle);
    return met && { angle, dx: Math.cos(angle), dz: Math.sin(angle), inner: met[0], outer: met[1] };
  });
  const gap = slices.findIndex(slice => !slice);
  if (gap < 0) return [[...slices, slices[0]]];
  const out = [[]];
  for (let i = 1; i <= count; i++) { const slice = slices[(gap + i) % count]; if (slice) out.at(-1).push(slice); else if (out.at(-1).length) out.push([]); }
  return out.filter(run => run.length > 2);
}

/** `rows`는 (조각 하나) => [가운데에서의 거리, 높이]의 줄. 안쪽 줄부터 바깥 줄로 간다. */
const sweep = (parts, run, rows, color, finish) => parts.skin(rows.map(row => run.map(slice => { const [r, y] = row(slice); return [slice.dx * r, y, slice.dz * r]; })), color, finish);
/** 바깥벽의 층마다 도는 열린 복도와 유리 띠. 벽보다 조금 나와 벽과 겹쳐 깜박이지 않는다. */
const band = (parts, run, r, low, high, color, finish) => sweep(parts, run, [s => [r(s) + .12, low(s)], s => [r(s) + .12, high(s)]], color, finish);
const spot = ({ dx, dz }, r, y) => [dx * r, y, dz * r];

function lampTower(parts, [x, z], height, close) {
  const facing = Math.atan2(-x, -z);
  for (const side of close ? [-1.3, 1.3] : [0]) parts.bar([x + Math.cos(facing) * side, 0, z - Math.sin(facing) * side], [x + Math.cos(facing) * side, height, z - Math.sin(facing) * side], close ? .32 : .6, '#b9bcbb', { sides: close ? 6 : 4, ...metal });
  parts.box([10, 6, .8], [x, height + 2, z], '#d7dad8', { turn: [0, facing, 0], ...metal });
}

/** 한 단 관중석과 바깥벽. 관중석이 깊은 쪽일수록 높다. */
function bowl(parts, { point, shells, thing }, close) {
  const spec = specs[thing], [main] = shells, count = close ? 120 : 60, cover = spec.cover && shells.find(item => item.sourceId === spec.cover);
  const top = slice => spec.base + spec.rake * (slice.outer - slice.inner), foot = slice => slice.inner + spec.dip * (slice.outer - slice.inner);
  const roofed = ({ angle }) => { const degrees = angle * 180 / Math.PI; return spec.shade ? degrees >= spec.shade[0] && degrees <= spec.shade[1] : Boolean(cover && reach([cover.ring], point, angle)); };
  for (const run of runs([main.ring, ...main.holes ?? []], point, count)) {
    sweep(parts, run, [s => [s.outer, -5], s => [s.outer, top(s) + 1.2]], concrete, stone);
    // 한 층 4m. 벽이 그보다 낮은 쪽에서는 띠가 닫힌다.
    for (let storey = 0; storey < 5; storey++) band(parts, run, s => s.outer, s => Math.min(top(s), storey * 4 + .9), s => Math.min(top(s), storey * 4 + 3.1), storey % 2 ? glazing : '#3c4245', storey % 2 ? metal : stone);
    sweep(parts, run, [s => [s.outer, top(s) + 1.2], s => [s.outer - .5, top(s) + 1.2], s => [s.outer - .5, top(s)]], pale, stone);
    sweep(parts, run, [s => [foot(s), -5], s => [foot(s), 1.6], s => [foot(s) + .4, 1.6]], pale, stone);
    // 지붕 밑 본부석과 나머지 관중석은 의자 색이 다르다.
    for (const under of [false, true]) {
      let from = -1;
      for (let i = 0; i <= run.length; i++) {
        const mine = i < run.length && roofed(run[i]) === under;
        if (mine && from < 0) from = i;
        if (!mine && from >= 0) {
          const part = run.slice(from, Math.min(run.length, i + 1));
          if (part.length > 1) sweep(parts, part, [s => [foot(s) + .4, 1.6], s => [s.outer - 1.6, top(s)], s => [s.outer - .5, top(s)]], under ? spec.covered : spec.seats, stone);
          from = -1;
        }
      }
    }
    if (close) for (const step of [.25, .5, .75]) sweep(parts, run, [s => { const r = foot(s) + (s.outer - 1.6 - foot(s)) * step; return [r, 1.75 + (top(s) - 1.6) * step]; }, s => { const r = foot(s) + (s.outer - 1.6 - foot(s)) * step; return [r + .9, 1.95 + (top(s) - 1.6) * step]; }], pale, stone);
    // 계단 통로와 바깥벽 기둥.
    run.forEach((slice, i) => {
      if (i % (close ? 4 : 6)) return;
      parts.bar(spot(slice, slice.outer + .3, -1), spot(slice, slice.outer + .3, top(slice) + 1), .55, pale, { sides: 4, ...stone });
      if (close) parts.bar(spot(slice, foot(slice) + .6, 1.75), spot(slice, slice.outer - 1.6, top(slice) + .1), .5, pale, { sides: 4, ...stone });
    });
    // 끝이 트인 관중석(목동야구장)은 옆을 막는다.
    if (run[0] !== run.at(-1)) for (const slice of [run[0], run.at(-1)]) parts.flat([spot(slice, foot(slice), -1), spot(slice, slice.outer, -1), spot(slice, slice.outer, top(slice)), spot(slice, foot(slice), -1), spot(slice, slice.outer, top(slice)), spot(slice, foot(slice), 1.6)].flat(), concrete, stone);
    // 깊은 관중석 위에만 도는 흰 띠 지붕(잠실야구장).
    if (spec.rim) {
      const deep = run.filter(slice => slice.outer - slice.inner > 9), first = deep.findIndex((slice, i) => i && slice.angle - deep[i - 1].angle > .5), ordered = first > 0 ? [...deep.slice(first), ...deep.slice(0, first)] : deep;
      sweep(parts, ordered, [s => [s.outer - 7, top(s) + 3.4], s => [s.outer + .8, top(s) + 2.6], s => [s.outer + .8, top(s) + 1.9], s => [s.outer - 7, top(s) + 2.9]], '#dcdcd5', metal);
    }
  }
  const lids = runs([cover?.ring ?? main.ring], point, count).map(run => run.filter(roofed)).filter(run => run.length > 1);
  for (const run of spec.roof || spec.shade ? lids : []) {
    const y = spec.roof ?? spec.shade[2], front = s => cover ? s.inner - 4 : s.outer - 11;
    sweep(parts, run, [s => [front(s), y + 1.6], s => [s.outer + .5, y], s => [s.outer + .5, y - .8], s => [front(s), y + .9], s => [front(s), y + 1.6]], '#a7adb0', metal);
    run.forEach((slice, i) => { if (i % (close ? 2 : 3) === 0) parts.bar(spot(slice, slice.outer - 1, 0), spot(slice, slice.outer - 1, y), .4, steel, { sides: 4, ...metal }).bar(spot(slice, slice.outer - 1, y + 2.6), spot(slice, front(slice) + 1, y + 1.6), .2, steel, { sides: 4, ...metal }); });
  }
  for (const degrees of spec.lamps) {
    const met = reach([main.ring], point, degrees * Math.PI / 180);
    if (met) lampTower(parts, [Math.cos(degrees * Math.PI / 180) * (met[1] + 3), Math.sin(degrees * Math.PI / 180) * (met[1] + 3)], 34, close);
  }
}

/** 좁게 튀어나온 자리(계단 탑, 출입구)를 깎은 바깥 거리. 지붕과 관중석은 둥근 바탕만 따른다. */
function smoothed(run, half) {
  const ring = run.slice(0, -1), n = ring.length, over = (from, pick) => from.map((_, i) => pick(...Array.from({ length: half * 2 + 1 }, (_, k) => from[(i + k - half + n) % n])));
  const round = over(over(ring.map(slice => slice.outer), Math.min), Math.max);
  return run.map((slice, i) => ({ ...slice, edge: round[i % n] }));
}

/** 서울월드컵경기장: 두 단 관중석, 기단, 가운데가 트인 방패연 모양 막 지붕. 최고 높이 49.4m(서울시설공단). */
function worldCup(parts, { point, shells: [shell, pitch] }, close) {
  const count = close ? 128 : 64, [found] = runs([shell.ring, ...shell.holes], point, count), run = smoothed(found, count / 16);
  const field = pitch?.holes?.[0];
  for (const slice of run) {
    slice.turf = (field && reach([field], point, slice.angle)?.[1] || slice.inner * .7) + 6;
    slice.wide = slice.edge - slice.inner;
  }
  const at = step => slice => slice.inner + slice.wide * step;
  // 지붕 안쪽 테: 긴 두 변은 아치로 솟고 양 끝은 낮다.
  const [longX, longZ] = run.reduce((best, slice) => slice.inner > best[2] ? [slice.dx, slice.dz, slice.inner] : best, [1, 0, 0]), reachLong = Math.max(...run.map(slice => slice.inner));
  const crest = slice => { const along = slice.inner * Math.abs(slice.dx * longX + slice.dz * longZ) / (reachLong * .82); return 32 + 16 * Math.max(0, 1 - along * along); };
  const puff = slice => close ? 1.1 * Math.sin(Math.PI * (Math.round(slice.angle * count / 2 / Math.PI) % 4) / 4) : 0;
  sweep(parts, run, [s => [s.outer, -5], s => [s.outer, 9]], concrete, stone);
  // 기단에는 상가의 유리 띠 둘, 관중석 바깥벽에는 복도 층의 유리 띠 셋이 돈다.
  for (const [low, high] of [[.6, 3.8], [5, 7.6]]) band(parts, run, s => s.outer, () => low, () => high, glazing, metal);
  for (const low of [10.2, 14.2, 18.2]) band(parts, run, at(.54), () => low, () => low + 2.7, low === 10.2 ? '#3c4245' : glazing, metal);
  sweep(parts, run, [s => [s.outer, 9], s => [s.outer - .6, 10], s => [s.outer - 1, 9], s => [at(.54)(s), 9]], paving, stone);
  sweep(parts, run, [s => [at(.54)(s), 9], s => [at(.54)(s), 22], s => [at(.56)(s), 29]], '#b7b3a7', stone);
  sweep(parts, run, [s => [s.turf, -5], s => [s.turf, 1.4]], pale, stone);
  sweep(parts, run, [s => [s.turf, 1.4], s => [at(.13)(s), 11.5]], '#85888a', stone);
  sweep(parts, run, [s => [at(.13)(s), 11.5], s => [at(.14)(s), 14.5]], '#2f8f8c', stone);
  sweep(parts, run, [s => [at(.14)(s), 14.5], s => [at(.52)(s), 28.5], s => [at(.56)(s), 29]], '#a5352c', stone);
  for (const step of close ? [.2, .4, .6, .8] : [.35, .7]) sweep(parts, run, [s => [s.turf + (at(.13)(s) - s.turf) * step, 1.6 + 10.1 * step], s => [s.turf + (at(.13)(s) - s.turf) * step + 1, 1.8 + 10.1 * step]], pale, stone);
  if (close) for (const step of [.25, .5, .75]) sweep(parts, run, [s => { const a = at(.14)(s), b = at(.52)(s); return [a + (b - a) * step, 14.7 + 14 * step]; }, s => { const a = at(.14)(s), b = at(.52)(s); return [a + (b - a) * step + 1, 14.9 + 14 * step]; }], pale, stone);
  sweep(parts, run, [s => [s.inner, crest(s)], s => [at(.2)(s), crest(s) * .72 + 9.6]], glazing, metal);
  sweep(parts, run, [s => [at(.2)(s), crest(s) * .72 + 9.6], s => [at(.45)(s), crest(s) * .4 + 19.8 + puff(s)], s => [at(.7)(s), crest(s) * .15 + 26 + puff(s)], s => [at(.93)(s), 27]], membrane, cloth);
  sweep(parts, run, [s => [s.inner, crest(s) + .4], s => [s.inner, crest(s) - 2.4]], steel, metal);
  run.slice(0, -1).forEach((slice, i) => {
    if (i % 4) return;
    // 기단과 관중석 바깥벽의 기둥, 관중석의 계단 통로.
    parts.bar(spot(slice, slice.outer + .2, -1), spot(slice, slice.outer + .2, 9.6), .5, pale, { sides: 4, ...stone }).bar(spot(slice, at(.54)(slice) + .2, 9), spot(slice, at(.54)(slice) + .2, 22), .6, pale, { sides: 4, ...stone });
    if (close) parts.bar(spot(slice, slice.turf + .4, 1.5), spot(slice, at(.13)(slice), 11.6), .5, pale, { sides: 4, ...stone }).bar(spot(slice, at(.14)(slice), 14.6), spot(slice, at(.52)(slice), 28.6), .5, pale, { sides: 4, ...stone });
    const y = crest(slice), line = [[slice.inner, y], [at(.2)(slice), y * .72 + 9.6], [at(.45)(slice), y * .4 + 19.8], [at(.7)(slice), y * .15 + 26], [at(.93)(slice), 27]];
    if (close || i % 8 === 0) for (let k = 1; k < line.length; k++) parts.bar(spot(slice, line[k - 1][0], line[k - 1][1] + .3), spot(slice, line[k][0], line[k][1] + .3), .45, steel, { sides: 4, ...metal });
    parts.bar(spot(slice, at(.58)(slice), 9), spot(slice, at(.58)(slice), y * .28 + 22.6), .7, '#d9d8d1', { sides: close ? 8 : 4, ...metal });
    // 지붕 밖으로 솟은 돛대와 당김줄. 16개.
    if (i % (count / 16) === 0) {
      const head = spot(slice, at(.86)(slice), 49.4);
      parts.bar(spot(slice, at(.8)(slice), 9), head, .55, '#e6e5de', { sides: close ? 8 : 4, end: .3, ...metal });
      if (close) parts.bar(head, spot(slice, at(.45)(slice), y * .4 + 20.2), .12, steel, { sides: 4, ...metal }).bar(head, spot(slice, slice.edge - 1, 9), .12, steel, { sides: 4, ...metal });
    }
  });
}

export function assembleStadium(group, plan, material) {
  const [x, z] = plan.point, matrix = new THREE.Matrix4().makeTranslation(x, plan.floor, z), { landmark } = drawRules();
  for (const [range, close] of [[[0, landmark.plain.wide], true], [[landmark.plain.wide, landmark.end.m], false]]) {
    crowd(group, () => {
      const parts = new Parts();
      specs[plan.thing].model(parts, plan, close);
      return parts.build({ compact: true });
    }, material, [matrix], { range });
  }
}
