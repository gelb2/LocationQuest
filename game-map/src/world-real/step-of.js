// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import { fadeSeconds, nearer } from '../shared/draw-rules.js';

/** 조건표의 한 줄 `rule` 로 단계를 고른다. `rule.gone` 은 그리지 않음이다. 긴 것은 끝(m)을 넘어서도 화소가 커서, 끝을 먼저 본다. `before` 는 지금 단계이고 처음에는 비운다. `away` 는 끝을 재는 거리다. */
export function stepOf(rule, before, metres, scale, size, away = metres) {
  const last = rule.gone - 1;
  if (!nearer(rule.edges[last], before === undefined ? undefined : before <= last, away, scale, size)) return rule.gone;
  let step = 0;
  while (step < last && !nearer(rule.edges[step], before === undefined ? undefined : before <= step, metres, scale, size)) step++;
  return step;
}
/** `since` 초에 바뀐 단계가 나타난 몫(0~1). */
export const shareOf = (since, seconds) => Math.min(1, Math.max(0, seconds - since) / fadeSeconds);
