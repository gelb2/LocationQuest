// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 길 평면도의 줄인 그림을 그리는 스레드에서 함께 만든다. 그래픽 칩에 맡기면 칩이 밀려 있을 때 한 장이 45ms 까지 멈춘다.
import { mapBuffers } from '../mapped/buffer-pool.js';
import { paper } from './picture-size.js';

const rowsAtOnce = 128, evens = 0x00ff00ff, half = 0x00020002, solid = 0xff000000;
// 8비트를 5비트와 6비트의 가장 가까운 값으로 옮긴다.
const five = Uint16Array.from({ length: 256 }, (_, value) => Math.round(value * 31 / 255)), six = Uint16Array.from({ length: 256 }, (_, value) => Math.round(value * 63 / 255));

function pack(from, count, into, at) {
  if (into instanceof Uint32Array) { into.set(count === from.length ? from : from.subarray(0, count), at); return; }
  for (let i = 0; i < count; i++) {
    const texel = from[i];
    into[at + i] = five[texel & 255] << 11 | six[texel >>> 8 & 255] << 5 | five[texel >>> 16 & 255];
  }
}

/** 이웃한 네 텍셀의 평균. `from` 과 `into` 가 같은 배열이어도 된다: 쓰는 자리는 늘 읽은 자리보다 앞이다. */
function halve(from, width, rows, into, at) {
  for (let y = 0; y < rows; y += 2) {
    for (let x = 0, i = y * width, below = i + width; x < width; x += 2, i += 2, below += 2) {
      const a = from[i], b = from[i + 1], c = from[below], d = from[below + 1];
      const sides = (a & evens) + (b & evens) + (c & evens) + (d & evens) + half >>> 2 & evens;
      const middle = (a >>> 8 & 255) + (b >>> 8 & 255) + (c >>> 8 & 255) + (d >>> 8 & 255) + 2 >>> 2;
      into[at++] = (solid | sides | middle << 8) >>> 0;
    }
  }
}

/** 다 그린 정사각 캔버스(한 변이 2의 거듭제곱)의 픽셀과 줄인 그림 모두를 배열 하나에 이어 담고 캔버스를 비운다.
 * `small` 은 텍셀 2바이트(RGB565)이고, 아니면 RGBA 4바이트다. */
export function planLevels(canvas, small) {
  const { width } = canvas, context = paper(canvas), texels = (4 * width * width - 1) / 3;
  const data = small ? mapBuffers.array(Uint16Array, texels) : mapBuffers.array(Uint8Array, texels * 4);
  const into = small ? data : new Uint32Array(data.buffer, 0, texels);
  const next = mapBuffers.array(Uint32Array, Math.max(1, width * width / 4));
  // 큰 그림을 통째로 꺼내면 같은 크기의 배열이 하나 더 선다. 띠로 꺼내며 바로 줄인다.
  for (let y = 0; y < width; y += rowsAtOnce) {
    const rows = Math.min(rowsAtOnce, width - y), band = new Uint32Array(context.getImageData(0, y, width, rows).data.buffer);
    pack(band, width * rows, into, y * width);
    if (width > 1) halve(band, width, rows, next, y * width / 4);
  }
  for (let size = width / 2, at = width * width; size >= 1; at += size * size, size /= 2) {
    pack(next, size * size, into, at);
    if (size > 1) halve(next, size, size, next, 0);
  }
  mapBuffers.give(next.buffer);
  canvas.width = canvas.height = 0;
  return { data, width };
}

/** `planLevels` 의 배열을 단계마다 나눈 것. three 의 `mipmaps` 모양이다. */
export function levelsOf({ data, width }) {
  const stride = data instanceof Uint16Array ? 1 : 4, levels = [];
  for (let size = width, at = 0; size >= 1; at += size * size * stride, size /= 2) levels.push({ data: data.subarray(at, at + size * size * stride), width: size, height: size });
  return levels;
}
