// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)

/** 비행하는 카메라가 탐색으로 내려갈 때 보는 곳. 땅 조각이 없는 곳이면 비행의 목표로 간다. */
export function landingFocus({ camera, target }, frame, index) {
  const focus = camera.position.clone().lerp(target, .72);
  if (!index.tiles[frame.at(focus.x, focus.z)]) focus.copy(target);
  return focus;
}

/** 내려앉을 자리. 조각 넷이 만나는 모서리에서는 탐색이 여는 `reach` 안이 그 넷뿐이다. 넷이 모두 `ids` 에 있는 모서리만 고른다. */
export function landingSpots(frame, ids, reach) {
  const have = new Set(ids), spots = new Map();
  for (const id of have) {
    const [mx, mz] = frame.middle(id);
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const x = mx + a * frame.half, z = mz + b * frame.half, key = Math.round(x) + ',' + Math.round(z);
      if (spots.has(key)) continue;
      const four = frame.around(x, z, reach).map(tile => tile.id);
      if (four.length === 4 && four.every(each => have.has(each))) spots.set(key, { x, z, ids: four });
    }
  }
  return [...spots.values()];
}

/** 비행하는 동안 내려앉을 자리 하나를 늘 다 지어 둔다. 더 가까운 자리가 생기면 그곳의 네 조각이 다 준비된 뒤에 옮긴다. */
export function landingKeeper(spots, ready) {
  let spot, next;
  const away = (each, { x, z }) => Math.hypot(each.x - x, each.z - z);
  return {
    get spot() { return spot; },
    /** 비우지 않을 조각. 지금 자리가 먼저다. */
    get ids() { return [...new Set([...spot?.ids ?? [], ...next?.ids ?? []])]; },
    aim(point) {
      if (!spots.length) return;
      const nearest = spots.reduce((best, each) => away(each, point) < away(best, point) ? each : best);
      spot ??= nearest;
      // 짓기 시작한 자리가 지금 자리보다 가까운 동안에는 끝까지 짓는다.
      if (!next || away(next, point) >= away(spot, point)) next = nearest === spot ? undefined : nearest;
      if (next?.ids.every(ready)) { spot = next; next = undefined; }
      return spot;
    },
    clear() { spot = next = undefined; },
  };
}
