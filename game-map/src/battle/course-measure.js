// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 도로망의 답(navigation-worker.js 의 `plans`)을 코스의 구간마다로 나눈다. 게임의 작전 지도가 받는 답과 같다.
import { isOwn, limits } from '../../../src/shared/argos-course/own.mjs';

/** `stops` 는 떠나는 장소부터다. 길이 끊기면 이어지지 않는 두 곳(`cut`), 길이 새 장소의 반경에 들지 못하면 그 장소(`off`)를 준다. */
export function measured(stops, snapped, { paths }) {
  const legs = [];
  let at = snapped;
  for (const [i, stop] of stops.slice(1).entries()) {
    if (!paths[i]) return { cut: [stops[i].id, stop.id] };
    let metres = 0;
    for (const point of paths[i]) {
      metres += Math.hypot(point[0] - at[0], point[1] - at[1]);
      at = point;
    }
    legs.push(Math.round(metres));
    // 멈춰 스캔하는 장소는 길 끝에서 조금 비켜 서도 반경 안이어야 한다.
    if (isOwn(stop.id) && Math.hypot(at[0] - stop.at[0], at[1] - stop.at[1]) > stop.radiusM - (stop.tier === 'CORE' ? limits.roadGap : 0)) return { off: stop.id };
  }
  return { legs, metres: legs.reduce((sum, metres) => sum + metres, 0) };
}
