// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 차 한 대의 값: 머리 방향, 난수로 뽑은 값, 상태 바꾸기.

const { cos, sin } = Math;

// 차의 머리 방향은 지도의 차 모형처럼 +x 쪽이 앞이고, 앞은 (cos yaw, -sin yaw) 다.
export const headX = c => cos(c.yaw), headZ = c => -sin(c.yaw);
/** 이 차의 난수로 두 값 사이를 뽑는다. */
export const between = (c, [low, high]) => low + c.random() * (high - low);
export function go(c, state, timer = 0) { c.state = state; c.timer = timer; c.jam = 0; c.think = 0; }
