// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import { astcLevels } from './astc-rgba.js';
import { eacLevels } from './eac.js';

/** 위아래를 뒤집는다. 압축한 그림은 GPU 에 올릴 때 뒤집을 수 없다. */
function turned(pixels, line) {
  const out = new Uint8Array(pixels.length);
  for (let from = 0, to = pixels.length - line; to >= 0; from += line, to -= line) out.set(pixels.subarray(from, from + line), to);
  return out;
}

self.onmessage = ({ data: { id, pixels, width, height, flip, letters, options } }) => {
  try {
    const rows = flip ? turned(pixels, width * (letters ? 1 : 4)) : pixels;
    const { mipmaps } = letters ? eacLevels(rows, width, height) : astcLevels(rows, width, height, options);
    self.postMessage({ id, mipmaps }, mipmaps.map(level => level.data.buffer));
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
