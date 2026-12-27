// 정본: [해의 길](../../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
import { mix, seenSun } from '../lighting.js';

/** 첫 화면에서 내려오는 동안의 빛. 0이면 위에서 본 지도의 빛, 1이면 내려앉은 탐색이나 전투의 빛이다. 물에 비치는 하늘은 카메라를 넘겨줄 때까지 떠날 때의 것을 쓴다. */
export function landingLight(above, landed, part) {
  return { ...mix(above, { ...landed, sun: { ...landed.sun, seen: seenSun(landed) } }, part), key: above.key };
}
