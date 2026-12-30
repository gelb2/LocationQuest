// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
export * from './base-rule.js';

const limit = (low, high, value) => Math.min(high, Math.max(low, value));
/** + 와 − 단추 한 번의 비율. 골목에서 동네 전체까지 열네 번이다. */
export const buttonStep = 1.5;
const wheelRate = .0012, pinchRate = .01, line = 33, page = 400, mostPixels = 240;
/** 휠이나 트랙패드가 한 번에 바꾸는 비율. 휠 한 칸(100px)은 13%, 트랙패드에서 벌리는 손가락(`ctrlKey`)은 지도 앱과 같은 빠르기다. */
export function wheelFactor({ deltaY, deltaMode, ctrlKey }) {
  const pixels = limit(-mostPixels, mostPixels, deltaY * (deltaMode === 1 ? line : deltaMode === 2 ? page : 1));
  return Math.exp(-pixels * (ctrlKey ? pinchRate : wheelRate));
}
/** 두 손가락이 벌어진 만큼 확대한다. */
export const pinchFactor = (before, after) => before > 0 && after > 0 ? after / before : 1;

/** 휠과 단추가 바꿀 거리를 이 시간(초)에 셋 중 둘씩 따라간다. 이어받은 화각과 한계는 `settle` ms에 자유모드의 값으로 옮긴다. */
export const pace = { follow: .055, settle: 400 };

/** 가운데 단추를 누르고 끄는 빠르기(OrbitControls 의 zoomSpeed). 100px 에 40%다. */
export const dragSpeed = 9.7;
