// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
/** 결과 표의 첫 줄. 게임의 FPS 표시가 켜진 채로 돌았는지와, 화면의 숫자와 우리가 잰 숫자를 나란히 적는다. 표시를 보지 않던 앞의 결과는 `기록 없음` 이다. */
export function fpsLine(run) {
  const { screen, ours, pairs, apart } = run.fps ?? {};
  return `FPS 표시: ${run['FPS 표시'] ?? '기록 없음'}` + (pairs ? ` · 화면에 나온 숫자 ${screen} · 같은 때 우리가 잰 숫자 ${ours} (${pairs}번 견줌)${apart ? ' · 두 숫자가 크게 다름' : ''}` : run.fps ? ' · 견준 숫자 없음' : '');
}
