// 정본: [지도 전투](../../../design/BATTLE-CANON.md#옥상-물건과-무너진-뼈대)
// 무너진 자리에 서 있는 콘크리트 골조의 자리와, 한 자리에 놓는 잔해의 수.
import { containsPoint } from '../mapped/polygon-coverage.js';

/** 한 자리의 벽 조각·콘크리트·뼈대와 철근의 상한, 바닥 콘크리트(`rubbleMat`)의 상한. 잔해 묶음이 128자리분을 미리 잡는 수다. */
export const siteChunks = 110, ruinBars = 40, looseChunks = 55;
export const ruinChunks = (area, frame) => Math.min(siteChunks - frame, Math.round(Math.max(12, Math.min(siteChunks, area / 9))));

/** 기둥은 `[x, z, 바닥 높이, 높이]`, 보는 이웃한 두 기둥이다. 기둥 12개와 보 7개 이하. */
export function ruinFrame(b, floor, random, turned, land) {
  const bay = Math.max(5.4, Math.sqrt(b.w * b.d / 90)), inset = .6;
  const wide = Math.max(0, b.w - inset * 2), deep = Math.max(0, b.d - inset * 2);
  const across = Math.max(1, Math.round(wide / bay)), along = Math.max(1, Math.round(deep / bay)), found = [];
  for (let i = 0; i <= across; i++) for (let k = 0; k <= along; k++) {
    const [x, z] = turned(b, wide * (i / across - .5), deep * (k / along - .5));
    if (containsPoint(b, [x, z])) found.push({ i, k, x, z });
  }
  // 큰 건물은 한곳에 모인 12개만 남겨 골조로 읽히게 한다.
  const seed = found[Math.floor(random() * found.length)];
  if (found.length > 12) found.sort((p, q) => (p.i - seed.i) ** 2 + (p.k - seed.k) ** 2 - (q.i - seed.i) ** 2 - (q.k - seed.k) ** 2);
  const kept = found.slice(0, 12), columns = kept.map(({ x, z }) => [x, z, land(x, z), floor * (1 + random())]);
  const beams = [];
  for (let p = 0; p < kept.length && beams.length < 7; p++) for (let q = p + 1; q < kept.length && beams.length < 7; q++) {
    if (Math.abs(kept[p].i - kept[q].i) + Math.abs(kept[p].k - kept[q].k) === 1) beams.push([columns[p], columns[q]]);
  }
  return { columns, beams };
}
