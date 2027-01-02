// 정본: [길과 건물 1층](../../../design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층)
// 바닥 차선과 경계석이 꺾인 자리에서 두 변이 함께 쓸 꼭짓점을 정한다.

/** 이보다 급하면(96.4°) 마이터의 길이가 폭의 1.5배를 넘는다. */
const sharpest = 2 / 1.5 ** 2 - 1;

/** 두 변의 단위 법선 n, m 이 함께 쓸 벡터 (n+m)/(1+n·m) 를 `into` 에 적는다.
 * `reach` 는 가장 먼 오프셋, `room` 은 두 변 가운데 짧은 길이다. 안쪽 물림이 그 절반을 넘으면 사각형이 뒤집힌다. 베벨이어야 하면 아무것도 적지 않고 false. */
export function mitre(into, nx, nz, mx, mz, reach, room) {
  const dot = nx * mx + nz * mz;
  if (dot < sharpest || reach * Math.sqrt(Math.max(0, 1 - dot) / (1 + dot)) > room / 2) return false;
  into[0] = (nx + mx) / (1 + dot);
  into[1] = (nz + mz) / (1 + dot);
  return true;
}
