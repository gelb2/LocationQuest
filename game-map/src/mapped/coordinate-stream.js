// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// LQ version 1. A UTF-8 JSON template has a NUL in place of each decimal pair.
// Three byte planes store the low, middle and high bytes of zigzag centimetre deltas.
import { mapBuffers } from './buffer-pool.js';

export function restoreCoordinates(bytes, size) {
  const invalid = () => { throw new Error('지도 좌표 자료의 형식이 다릅니다.'); };
  if (bytes.length < 8 || bytes[0] !== 76 || bytes[1] !== 81 || bytes[2] !== 1 || bytes[3]) invalid();
  const count = new DataView(bytes.buffer, bytes.byteOffset, 8).getUint32(4, true);
  const end = bytes.length - count * 3;
  if (end < 8 || count % 2 || size < end - 8 || size > 3_000_000) invalid();
  const result = mapBuffers.array(Uint8Array, size);
  let pos = 0, at = end, x = 0, y = 0;
  function delta() {
    if (at >= end + count) invalid();
    const code = bytes[at] | bytes[at + count] << 8 | bytes[at + 2 * count] << 16;
    at++;
    return (code >>> 1) ^ -(code & 1);
  }
  // Write decimals directly so that integral metres keep the source's trailing .0.
  function decimal(cm) {
    if (cm < 0) { result[pos++] = 45; cm = -cm; }
    if (cm > 999999) invalid();
    const m = Math.floor(cm / 100);
    if (m >= 1000) result[pos++] = 48 + Math.floor(m / 1000);
    if (m >= 100) result[pos++] = 48 + Math.floor(m / 100) % 10;
    if (m >= 10) result[pos++] = 48 + Math.floor(m / 10) % 10;
    result[pos++] = 48 + m % 10;
    result[pos++] = 46;
    result[pos++] = 48 + Math.floor(cm / 10) % 10;
    if (cm % 10) result[pos++] = 48 + cm % 10;
  }
  for (let i = 8; i < end; i++) {
    if (bytes[i]) result[pos++] = bytes[i];
    else {
      result[pos++] = 91;
      decimal(x += delta());
      result[pos++] = 44;
      decimal(y += delta());
      result[pos++] = 93;
    }
  }
  if (pos !== size || at !== end + count) invalid();
  return result;
}
