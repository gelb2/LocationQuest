// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 노획 잔해. 전투 중에는 메모리의 무장고 기록에만 더하고 저장은 무장고의 저장 시점에 한다.
import { armory } from './armory-state.js';

export const SCRAP = { light: 100, heavy: 250, air: 300, jet: 500, crush: 50, scan: 400 };

/** `stats` 는 이번 전투의 집계(field.stats)다. 결산이 `scrapEarned` 를 읽는다. */
export function earnScrap(amount, stats, state = armory) {
  if (stats) stats.scrapEarned = (stats.scrapEarned ?? 0) + amount;
  state.addScrap(amount);
}
export const scrapFor = (enemy, crushed) => (SCRAP[enemy.isJet ? 'jet' : enemy.kind] ?? 0) + (crushed ? SCRAP.crush : 0);
