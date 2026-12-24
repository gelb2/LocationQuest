// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 새 자리로 내려가는 동안 눈과 목표 사이에 선 기둥을 비운다.

export function clearSightline() {
  let sight;
  /** Whether a post stands between the eye and what it looks at. */
  function blocks(x, z, radius = 0) {
    const [ex, ez, ax, az, length] = sight, ahead = (x - ex) * ax + (z - ez) * az;
    return ahead > -2 && ahead < length + radius && Math.abs((x - ex) * az - (z - ez) * ax) < 1 + Math.max(0, ahead) * .5;
  }
  return {
    blocks,
    /** 눈이 선 자리와 보는 자리. 없으면 다시 다 세운다. */
    between(from, to) {
      const length = from && Math.hypot(to.x - from.x, to.z - from.z);
      sight = from && [from.x, from.z, (to.x - from.x) / length, (to.z - from.z) / length, length];
    },
    get on() { return Boolean(sight); },
  };
}
