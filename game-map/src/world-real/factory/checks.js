// 서울 건물 제작기 · 검사(설계 7.4 T1~T5, T7의 지오메트리 쪽). 지오메트리만 읽으므로 Node에서도 돈다.
//   T1 부위 · T2 마감 수 · T3 무늬의 밀도 · T4 늘어남 · T5 이음매 · T7 민무늬 벽(설비 개수 쪽). T6은 render.mjs --t6, T8은 견본 시트.
/* global process */
import { KINDS, REPEAT, SIZE } from './texture-synth.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/**
 * UV 밀도: 삼각형마다 uv 한 단위가 실제로 몇 미터인지(Tu, Tv)를 구한다. 1 m의 화소 수 = SIZE / (미터 / 한 장 크기 4 m)이므로
 * 128화소/m에서 벗어난 비율이 화소 밀도 편차다(T3). 가로와 세로 배율의 비가 늘어남이다(T4). 면적으로 가중한다.
 * tileOf(layer) = [tw, th]. slot이 없는 지오메트리(광주 건물 등)는 layer를 fixedLayer로 본다.
 */
export function uvDensity(geometry, tileOf, { density = .05, ratio = [.95, 1.05], fixedLayer = 0 } = {}) {
  const { position, uv, slot } = geometry.attributes, index = geometry.index?.array ?? [...Array(position.count).keys()];
  let total = 0, badDensity = 0, badRatio = 0, worst = 0, worstRatio = 1;
  const p = i => [position.getX(i), position.getY(i), position.getZ(i)];
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]], a = p(i), b = p(j), c = p(k), e1 = sub(b, a), e2 = sub(c, a);
    const area = len(cross(e1, e2)) / 2;
    if (area < 1e-8) continue;
    const du1 = uv.getX(j) - uv.getX(i), dv1 = uv.getY(j) - uv.getY(i), du2 = uv.getX(k) - uv.getX(i), dv2 = uv.getY(k) - uv.getY(i), det = du1 * dv2 - du2 * dv1;
    const layer = slot ? Math.round(slot.getX(i)) : fixedLayer, [tw, th] = tileOf(layer);
    total += area;
    if (Math.abs(det) < 1e-12) { badDensity += area; badRatio += area; worst = 9; continue; }
    const tu = scale(add(scale(e1, dv2), scale(e2, -dv1)), 1 / det), tv = scale(add(scale(e2, du1), scale(e1, -du2)), 1 / det);
    const su = len(tu) / tw, sv = len(tv) / th, r = su / sv;
    if (Math.max(Math.abs(su - 1), Math.abs(sv - 1)) > density) badDensity += area;
    if (r < ratio[0] || r > ratio[1]) badRatio += area;
    worst = Math.max(worst, Math.abs(su - 1), Math.abs(sv - 1));
    if (Math.abs(r - 1) > Math.abs(worstRatio - 1)) worstRatio = r;
  }
  return { area: total, densityShare: total ? badDensity / total : 0, ratioShare: total ? badRatio / total : 0, worstDeviation: worst, worstRatio, pixelsPerMetre: SIZE / REPEAT };
}

/** T5: 같은 위치·같은 법선의 꼭짓점이 UV를 다르게 갖는 곳(이음매), 변 끝에서 2 cm 미만으로 잘린 낱장. */
export function seams(geometry, spec, edgesInfo) {
  const { position, normal, uv, slot } = geometry.attributes, map = new Map(), pairs = [];
  let mismatched = 0;
  const wrapped = d => Math.abs(d - Math.round(d));
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 500)).join() + '|' + [normal.getX(i), normal.getY(i), normal.getZ(i)].map(v => Math.round(v * 200)).join() + "|" + Math.round(slot.getX(i));
    const entry = map.get(key);
    if (!entry) { map.set(key, [uv.getX(i), uv.getY(i), i]); continue; }
    if (wrapped(uv.getX(i) - entry[0]) * SIZE > 1 || wrapped(uv.getY(i) - entry[1]) * SIZE > 1) { mismatched++; if (pairs.length < 3) pairs.push([entry[2], i, key]); if (typeof process !== 'undefined' && process.env?.SEAM_DEBUG) console.error('SEAM', spec.id, key, 'uv', uv.getX(i).toFixed(3), uv.getY(i).toFixed(3), 'vs', entry[0].toFixed(3), entry[1].toFixed(3)); }
  }
  const slivers = [], unit = KINDS.find(k => k.id === spec.materials.wall.kind)?.unitM?.[0];
  if (unit) edgesInfo.forEach((e, i) => { const cell = REPEAT / Math.max(1, Math.round(REPEAT / unit)), rest = (e.phase + e.length) % cell; if (rest > 1e-6 && rest < .02 && cell - rest > 1e-6) slivers.push({ edge: i, rest }); });
  return { mismatched, pairs, slivers };
}

/**
 * 건물 하나를 검사한다. built = buildParts(spec, lib)의 결과. 문제는 { code, test, message } 목록이며 비면 통과다.
 */
export function inspectBuilding(built, spec) {
  const problems = [], parts = built.report.parts, edges = built.report.edges;
  if (typeof process !== 'undefined' && process.env?.DOOR_DEBUG) console.error('DOOR', spec.id, 'fronts', JSON.stringify(spec.fronts), 'point', JSON.stringify(spec.entrance?.point), 'entrance', JSON.stringify(built.report.entrance), 'origin', JSON.stringify(spec.origin), 'lens', built.report.edges.map(e => e.length.toFixed(1)).join(','));
  if (typeof process !== 'undefined' && process.env?.ROOF_DEBUG) console.error('ROOF', spec.id, spec.roof, spec.roofShape, built.report.roofDrawn, 'ring', spec.ring.length - 1, 'holes', spec.holes?.length ?? 0, 'floors', spec.floors, 'h', spec.height);
  const curtain = spec.windows.style === 'curtain', flat = spec.roof === 'flat', noWindows = spec.windows.style === 'none';
  const has = (...names) => names.some(n => (parts[n]?.tris ?? 0) > 0);
  const miss = (part, message) => problems.push({ code: 'missing-part', test: 'T1', part, message });
  const need = [['plinth', '기단'], ['groundFloor', '1층'], ['roof', '지붕']];
  if (spec.floors > 1) need.push(['wall', '벽 몸통']);
  if (!curtain && !noWindows) need.push(['windows', '창틀과 창 깊이']);
  else if (curtain) need.push(['bands', '커튼월 스팬드럴']);
  if (flat && (spec.parapet ?? 1) > 0) need.push(['parapet', '파라펫']);
  if (!flat) need.push(['eave', '처마']);
  for (const [name, label] of need) {
    const ok = name === 'windows' && spec.floors === 1 ? has('windows', 'groundFloor') : has(name);
    if (!ok) miss(name, `${label}(${name}) 부위가 없다.`);
  }
  if (spec.ground.kind === 'shop' && (built.report.counts.shopFronts ?? 0) > 0 && !has('awning', 'signs')) miss('signs', '상가 건물인데 간판·차양이 없다.');
  if (flat && spec.floors >= 3 && !built.props) miss('rooftop', '옥상 설비가 하나도 없다.');
  if (!built.props || built.props.attributes.position.count < 40) miss('services', '배관·실외기·난간 소품이 없다.');
  if (spec.balconies && spec.floors >= 3 && !edges.some(e => e.rails)) miss('rails', '발코니 난간을 두기로 했는데 만들어지지 않았다.');
  // T7(설비 쪽): 4 m 넘는 변에 창·문·배관·실외기·난간·간판이 하나도 없다.
  edges.forEach((e, i) => {
    if (e.length < 4) return;
    const detail = e.openings + e.pipes + e.units + e.rails + e.signs + e.doors + (curtain ? e.bands + e.relief : 0);
    if (detail === 0 && typeof process !== 'undefined' && process.env?.PLAIN_DEBUG) console.error('PLAIN', spec.id, 'floors', spec.floors, 'h', spec.height, 'win', JSON.stringify(spec.windows), 'gh', built.report.ctx.gh, 'edge', i, e.length.toFixed(1), JSON.stringify(e), 'ground', spec.ground.kind, 'fronts', spec.fronts);
    if (detail === 0 && !noWindows) problems.push({ code: 'plain-wall', test: 'T7', edge: i, length: e.length, message: `벽 ${i}번(${e.length.toFixed(1)} m)이 민무늬다: 창·문·설비가 없다.` });
  });
  const tileOf = layer => KINDS[layer].tile;
  const uv = built.facade ? uvDensity(built.facade, tileOf) : { densityShare: 0, ratioShare: 0, worstDeviation: 0 };
  if (uv.densityShare > .01) problems.push({ code: 'pattern-density', test: 'T3', message: `1 m당 화소 수가 128 ±5%를 벗어난 면이 ${(uv.densityShare * 100).toFixed(1)}%(최대 편차 ${(uv.worstDeviation * 100).toFixed(0)}%).` });
  if (uv.ratioShare > .01) problems.push({ code: 'stretched-pattern', test: 'T4', message: `가로·세로 배율의 비가 0.95~1.05를 벗어난 면이 ${(uv.ratioShare * 100).toFixed(1)}%(최대 ${uv.worstRatio.toFixed(2)}).` });
  const seam = built.facade ? seams(built.facade, spec, edges) : { mismatched: 0, slivers: [] };
  if (seam.mismatched) problems.push({ code: 'seam', test: 'T5', message: `같은 위치의 꼭짓점 ${seam.mismatched}개가 UV를 달리 가졌다(1화소 초과).` });
  if (seam.slivers.length) problems.push({ code: 'sliver', test: 'T5', message: `벽 ${seam.slivers.map(s => s.edge).join(', ')}번 끝에서 2 cm 미만으로 잘린 낱장이 생긴다.` });
  const area = {};
  if (built.facade) {
    const { position, slot } = built.facade.attributes, index = built.facade.index.array;
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => [position.getX(index[t + k]), position.getY(index[t + k]), position.getZ(index[t + k])]);
      const layer = Math.round(slot.getX(index[t]));
      area[layer] = (area[layer] ?? 0) + len(cross(sub(b, a), sub(c, a))) / 2;
    }
  }
  const sum = Object.values(area).reduce((s, v) => s + v, 0) || 1, shares = Object.entries(area).map(([l, v]) => [KINDS[l].id, v / sum]).sort((x, y) => y[1] - x[1]);
  const major = shares.filter(([, s]) => s >= .03), allowed = spec.roof === 'hanok' || (spec.floors <= 1 && /창고|공장/.test(spec.use)) ? 2 : 3;
  if (major.length < allowed) problems.push({ code: 'single-material', test: 'T2', message: `마감이 ${major.length}가지뿐이다(${major.map(([n, s]) => n + ' ' + (s * 100).toFixed(0) + '%').join(', ')}). ${allowed}가지 이상이어야 한다.` });
  return { pass: problems.length === 0, problems, metrics: { uv, seam, layers: shares.map(([n, s]) => `${n} ${(s * 100).toFixed(1)}%`), tris: (built.facade?.index.count ?? 0) / 3, glassTris: (built.glass?.index.count ?? 0) / 3, propTris: (built.props?.index.count ?? 0) / 3 } };
}

/** 여러 건물을 돌려 문제 있는 건물만 모은다(제작기의 '틀리면 고쳐서 다시' 루프가 읽는다). */
export function inspectAll(entries) {
  const results = entries.map(({ built, spec }) => ({ id: spec.id, ...inspectBuilding(built, spec) }));
  return { results, failed: results.filter(r => !r.pass) };
}
