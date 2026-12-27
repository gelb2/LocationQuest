// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 지붕이 눈과 목표 사이를 가리는지 본다.

const roofClearance = 3.6;
/** 이 거리 안에서 보는 것은 바로 곁에서 보는 것이다. */
export const besideReach = 34;

/** `roofAt` 은 그 자리 지붕의 높이. 돌려받은 함수는 `sight` 를 보는 눈이 가렸는지 답한다. `eyeOnly` 이면 눈이 지붕에 묻혔는지만 본다. */
export function roofSight(roofAt) {
  return function hidden(position, sight, eyeOnly = false) {
    const { x: ownX, y: ownY, z: ownZ } = position, beside = position.distanceTo(sight) < besideReach, room = beside ? .7 : 2;
    if ([[room, room], [room, -room], [-room, room], [-room, -room]].some(([dx, dz]) => ownY < roofAt(ownX + dx, ownZ + dz) + (beside ? .5 : roofClearance))) return true;
    if (beside || eyeOnly) return false;
    let outside = false;
    for (let part = .1; part <= 1; part += .02) {
      const [x, y, z] = ['x', 'y', 'z'].map(key => sight[key] + (position[key] - sight[key]) * part);
      const below = y < roofAt(x, z) + (part > .6 ? roofClearance : 2.4);
      if (below && outside) return true;
      outside ||= !below;
    }
    return false;
  };
}
