// 정본: [FPS 표시](../../../design/BATTLE-CANON.md#fps-표시)
// `renderer.info` 를 지우는 쪽이 지우기 전의 수를 여기에 더한다. FPS 표시가 한 장을 다 그린 뒤 함께 센다.
export const aside = { calls: 0, triangles: 0 };
/** `info.reset()` 을 부르려는 쪽(측정 화면)이 지우기 전에 부른다. */
export function keepCounts(info) {
  if (!info.autoReset) { aside.calls += info.render.calls; aside.triangles += info.render.triangles; }
}
/** `before` 는 그리기 전의 값이다. 모으는 중이면 그 뒤에 그린 만큼을 따로 적고 `info` 를 그리기 전으로 되돌린다. */
export function restoreCounts(info, calls, triangles, points, lines) {
  const { render } = info;
  if (!info.autoReset) { aside.calls += render.calls - calls; aside.triangles += render.triangles - triangles; }
  render.calls = calls; render.triangles = triangles; render.points = points; render.lines = lines;
}
