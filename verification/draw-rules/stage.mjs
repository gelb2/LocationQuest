// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
/** 측정용 치트빌드도 멈추는가. `frustum` 은 화면 밖 컬링, `rules` 는 종류마다의 조건표다. 빠진 자리를 채우는 동안에는 기기에서 재야 해서 목록만 찍고 이어 간다.
 * 다 채워지면 `true` 로 바꾼다. 빠진 자리가 없는데 `false` 로 남아 있으면 검사가 실패하므로 잊고 넘어갈 수 없다. 한 번 `true` 가 되면 되돌리지 않는다. */
export const cheatStops = { frustum: false, rules: false };

/** 바꿀 때가 지났으면 알리는 글을 준다. */
export const overdue = (name, missing, stops = cheatStops) => missing === 0 && !stops[name]
  ? `빠진 자리가 없습니다. verification/draw-rules/stage.mjs 의 ${name} 을 true 로 바꿉니다. 그 뒤로는 측정용 치트빌드도 똑같이 멈춥니다.` : undefined;
