// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 주포를 쏜 전차가 뒤로 흔들리는 식. 우리 전차(frame.js, steering.js)와 호위전차(escort/squad.js)가 함께 쓴다.

/** 들림(라디안)이 1초에 8%로 줄어든다. */
export const settleRock = (rock, dt) => rock * Math.pow(0.08, dt);
/** 들림을 포탑이 보는 방향의 뒤쪽으로 눕힌다. `yaw` 는 차체에서 본 포탑의 방위다. */
export const rockPitch = (rock, yaw) => -rock * Math.cos(yaw);
export const rockRoll = (rock, yaw) => rock * Math.sin(yaw);
/** 좌우로 기운 차체가 `goal` 로 돌아오는 힘. */
export const rollPull = (goal, angle, speed) => (goal - angle) * 24.0 - speed * 6.0;
