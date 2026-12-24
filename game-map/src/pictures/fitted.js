// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import { touch } from '../world-real/picture-size.js';

/** 다 그린 캔버스를 가로 `side` 로 줄인다. 세로도 같은 비율로 준다. 원본 크기로 그린 뒤 줄이므로 무늬의 자리와 요철의 기울기가 모든 기기에서 같다. 더 줄일 것이 없으면 받은 캔버스를 그대로 돌려준다. */
export function fitted(canvas, side) {
  if (side >= canvas.width) return canvas;
  const small = document.createElement('canvas');
  small.width = side;
  small.height = Math.round(canvas.height * side / canvas.width);
  const context = small.getContext('2d', { willReadFrequently: touch });
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, small.width, small.height);
  canvas.width = canvas.height = 0;
  return small;
}
