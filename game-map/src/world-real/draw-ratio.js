// 정본: [해상도](../../../design/RENDERING-STRATEGY-CANON.md#해상도)
import { touch } from './picture-size.js';

/** 그리는 그림의 상한(긴 변, 짧은 변). 가로로 들든 세로로 들든 같고, 플레이하는 동안 바꾸지 않는다. */
export const drawLimit = { touch: [1440, 1040], desktop: [1920, 1080] };

/** 화면 한 점에 그리는 화소 수. */
export function drawRatio(width, height, { sharp = globalThis.devicePixelRatio || 1, limit = touch ? drawLimit.touch : drawLimit.desktop } = {}) {
  return Math.min(sharp, limit[0] / Math.max(width, height), limit[1] / Math.min(width, height));
}
