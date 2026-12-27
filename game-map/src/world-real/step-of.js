// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import { fadeSeconds, nearer } from '../shared/draw-rules.js';

/** 조건표의 한 줄 `rule` 로 단계를 고른다. 긴 것은 끝(m)을 넘어서도 화소가 커서, 끝을 먼저 본다. `before` 는 지금 단계이고 처음에는 비운다. `away` 는 끝을 재는 거리다. */
export function stepOf(rule, before, metres, scale, size, away = metres) {
  const { edges, gone } = rule;
  if (!nearer(edges[gone - 1], before === undefined ? undefined : before < gone, away)) return gone;
  let step = 0;
  while (step < gone - 1 && !nearer(edges[step], before === undefined ? undefined : before <= step, metres, scale, size)) step++;
  return step;
}
/** `since` 초에 바뀐 단계가 나타난 몫(0~1). */
export const shareOf = (since, seconds) => Math.min(1, Math.max(0, seconds - since) / fadeSeconds);
