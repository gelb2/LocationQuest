// 그림 자리: 건널목 가운데 건물 수, 길 폭, 용도 구성이 기준 조각과 가장 가까운 곳.
import { loadTileScene, worldPoint } from './data.mjs';

const isShop = b => (b.shops?.length ?? 0) > 0 || ['retail', 'commercial'].includes(b.role);
const isHome = b => ['house', 'apartments'].includes(b.role);

/** 한 조각의 건널목마다 둘레 60m의 모습: 건물 수, 건널목 길이(길 폭), 상가·주거·고층 비율. */
export function crossingProfiles(c, tileId, data = loadTileScene(c, tileId)) {
  const buildings = data.structures.buildings;
  return (data.street.crosswalks ?? []).map(cw => {
    const [x, z] = cw.center ?? cw.point, near = buildings.filter(b => Math.hypot(b.point[0] - x, b.point[1] - z) < 60), n = near.length || 1;
    return { tile: tileId, at: [x, z], buildings: near.length, width: cw.lengthM ?? 0, shop: near.filter(isShop).length / n, home: near.filter(isHome).length / n, tall: near.filter(b => b.heightM > 24).length / n, world: worldPoint(c, tileId, [x, z]) };
  });
}

const keys = ['buildings', 'width', 'shop', 'home', 'tall'];
export const distance = (a, b) => keys.reduce((s, k) => s + Math.abs(a[k] - b[k]) / (Math.abs(b[k]) + (k === 'buildings' ? 10 : k === 'width' ? 3 : .1)), 0);

/** 기준 조각의 자리: 건물 수 × (1 + 상가 비율)이 가장 큰 건널목. */
export function busiestCrossing(c, tileId) {
  return crossingProfiles(c, tileId).filter(p => p.buildings >= 5).sort((a, b) => b.buildings * (1 + b.shop) - a.buildings * (1 + a.shop) || a.at[0] - b.at[0])[0];
}

/** 구역의 모든 조각에서 기준 모습과 가까운 건널목 여섯 곳(서로 150m 이상 떨어진 곳). */
export function closestCrossings(c, tileIds, reference, count = 6) {
  const all = tileIds.flatMap(id => crossingProfiles(c, id)).filter(p => p.buildings >= 5).map(p => ({ ...p, score: distance(p, reference) })).sort((a, b) => a.score - b.score);
  const picked = [];
  for (const p of all) if (picked.every(q => Math.hypot(q.world[0] - p.world[0], q.world[1] - p.world[1]) > 150)) { picked.push(p); if (picked.length === count) break; }
  return picked;
}

export const meanProfile = list => Object.fromEntries(keys.map(k => [k, +(list.reduce((s, p) => s + p[k], 0) / list.length).toFixed(3)]));
