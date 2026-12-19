// 기준판과 비교가 같이 쓰는 숫자: 층별 자료량(B1), 건물 항목(B2), 부품 비율(B4), 명소 목록(B5).
import { areaIndex } from '../../../src/mapped/area-index.js';
import { buildingStyle } from '../../../src/mapped/spatial.js';
import { storeys } from '../../../src/mapped/facade-grid.js';
import { city, loadTileScene, readLayer, regionOf, regionTiles } from './data.mjs';
import { countParts } from './parts.mjs';
import { replacedIn } from './replaced.mjs';

/** 구역 둘레 1500m까지의 조각이 한 구역이다(구역마다 25조각). */
import { loadThresholds } from './thresholds.mjs';
const T = loadThresholds();
export const ZONE_MARGIN = T.zoneMarginM;
export const BIG = T.bigTileBuildings;

export const zoneTiles = (c, zoneId) => regionTiles(c, regionOf(c, zoneId), ZONE_MARGIN);
const round = (v, k = 3) => Math.round(v * 10 ** k) / 10 ** k;
const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
const LAYERS = ['structures', 'surface', 'mobility', 'street', 'vegetation'];

/** 조각마다 층 항목 수와 건물 수. 항목 이름은 `층.항목`. `drop`은 시험용으로 항목을 비운다. */
export function tileCounts(c, id, drop = []) {
  const items = {};
  for (const layer of LAYERS) for (const [key, value] of Object.entries(readLayer(c, id, layer).data)) if (Array.isArray(value)) items[`${layer}.${key}`] = drop.includes(`${layer}.${key}`) ? 0 : value.length;
  return { id, buildings: items['structures.buildings'], items };
}

/** 건물 300채 이상 조각의 층별 평균. 반환: { means, tiles }. */
export function layerMeans(c, ids, drop = []) {
  const counts = ids.map(id => tileCounts(c, id, drop)), big = counts.filter(t => t.buildings >= BIG), use = big.length ? big : counts, keys = new Set(use.flatMap(t => Object.keys(t.items)));
  return { means: Object.fromEntries([...keys].sort().map(k => [k, round(mean(use.map(t => t.items[k] ?? 0)), 1)])), tiles: use.map(t => t.id), big: big.length };
}

/** 건물 항목 비율(%): 용도·구조·준공·층수가 있는 건물, 높이가 추정값인 건물. 건물 300채 이상 조각의 건물 전체에서 센다. */
export function buildingItems(c, ids) {
  const sizes = ids.map(id => [id, c.index.tiles[id] && readLayer(c, id, 'structures').data.buildings]), big = sizes.filter(([, b]) => b.length >= BIG), use = (big.length ? big : sizes).flatMap(([, b]) => b), n = use.length || 1;
  const pct = test => round(100 * use.filter(test).length / n, 1);
  return { use: pct(b => b.use), structure: pct(b => b.structure), approved: pct(b => b.year > 0), floors: pct(b => b.floors > 0), estimatedHeight: pct(b => b.heightQuality === 'display_estimate'), buildings: n };
}

const useGroup = b => {
  const text = (b.use ?? '') + ' ' + (b.role ?? '');
  if (/아파트|공동주택|apartments/.test(text)) return '공동주택';
  if (/단독|다가구|다세대|연립|주택|house|residential/.test(text)) return '주택';
  if (/근린|판매|상업|숙박|위락|retail|commercial/.test(text)) return '근린생활';
  if (/업무|사무|office/.test(text)) return '업무';
  if (/교육|학교|school/.test(text)) return '교육';
  if (/공장|창고|industrial/.test(text)) return '공장·창고';
  return '기타';
};
const floorBand = b => { const f = storeys(b).count; return f <= 2 ? '1-2층' : f <= 5 ? '3-5층' : f <= 10 ? '6-10층' : '11층+'; };
export const groupOf = b => `${useGroup(b)}|${floorBand(b)}`;

export const partNames = ['외벽', '1층', '지붕', '창틀', '간판', '옥상 설비'];

/** 조각들의 건물에 붙은 부품 비율을 묶음별로. 전용 모형 건물은 뺀다(B5가 본다). 반환: { 묶음: { n, 부품: 비율 } }. */
export function partRatios(c, ids, only) {
  const groups = {}, cityId = c.id;
  for (const id of ids) {
    const data = loadTileScene(c, id), { ids: replaced } = replacedIn(data, { grid: c.index.grid, seoulCity: cityId === 'seoul' });
    const list = data.structures.buildings.filter(b => !replaced.has(b.id) && b.heightM >= 2.6 && (!only || only(b, id)));
    const table = countParts(data, list, replaced);
    for (const b of list) {
      const row = table.get(b.id), g = groups[groupOf(b)] ??= { n: 0, hits: Object.fromEntries(partNames.map(k => [k, 0])) };
      g.n++;
      const hit = { '외벽': true, '1층': row.shopBay + row.door > 0, '지붕': row.roof > 0, '창틀': row.windowFrame > 0, '간판': row.sign > 0, '옥상 설비': row.roofFixture > 0 };
      for (const k of partNames) if (hit[k]) g.hits[k]++;
    }
  }
  return Object.fromEntries(Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([k, g]) => [k, { n: g.n, ...Object.fromEntries(partNames.map(p => [p, round(g.hits[p] / g.n)])) }]));
}
