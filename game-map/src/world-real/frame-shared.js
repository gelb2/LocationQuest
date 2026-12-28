// 정본: [공용 값 묶음](../../../design/RENDERING-STRATEGY-CANON.md#공용-값-묶음)
// 셰이더에 더할 글만 준다. three.js 의 셰이더를 고치는 frame-values.js 를 부르지 않고도 쓸 수 있다.

/** 묶음이 있으면 그 값을 읽고 없으면 따로 받는 선언. `#include <common>` 뒤에 둔다. */
export const orShared = declarations => `#include <common>\n#ifndef FRAME_SHARED\n${declarations}\n#endif\n`;
