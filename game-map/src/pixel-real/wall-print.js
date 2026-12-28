// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 3D 마감 24종 원본을 선형광 평균해 구운 2D 벽 무늬(wall-inks.json)를 읽고, 선형광 보간과 sRGB 변환을 표 조회로 처리한다.
// 화소마다 배열·객체 생성과 Math.pow를 피한다. 표는 읽기 전용이라 동시 작업과 중단 후 재개에 안전하다.
import wallInks from './wall-inks.json' with { type: 'json' };

const LINEAR_LUT_SIZE = 4096;

/** sRGB 8비트(0..255) -> 선형광(0..1) 표. 모듈 적재 시 한 번만 계산한다. */
const srgbToLinearTable = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  srgbToLinearTable[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
}

/** 선형광(0..1) -> sRGB(0..1) 표. 모듈 적재 시 한 번만 계산한다. */
const linearToSrgbTable = new Float32Array(LINEAR_LUT_SIZE + 1);
for (let i = 0; i <= LINEAR_LUT_SIZE; i++) {
  const v = i / LINEAR_LUT_SIZE;
  linearToSrgbTable[i] = v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
}

/** sRGB 1바이트(0..255)를 선형광(0..1)으로 바꾼다. */
export function srgbByteToLinear(byte) {
  return srgbToLinearTable[byte & 255];
}

/** 선형광(0..1)을 sRGB(0..1)로 바꾼다. 화소마다 pow를 부르지 않는다. */
export function linearToSrgb(value) {
  if (!(value > 0)) return 0;
  if (value <= .0031308) return value * 12.92;
  if (value >= 1) return 1;
  const scaled = value * LINEAR_LUT_SIZE;
  const index = scaled | 0;
  return linearToSrgbTable[index] + (linearToSrgbTable[index + 1] - linearToSrgbTable[index]) * (scaled - index);
}

/** 0xRRGGBB(sRGB) 정수 배열 한 장을 선형광 RGB Float32Array(size * size * 3)로 푼다. */
function decodeLayer(packed, size) {
  const count = size * size;
  if (!Array.isArray(packed) || packed.length !== count) return undefined;
  const out = new Float32Array(count * 3);
  for (let i = 0, dst = 0; i < count; i++, dst += 3) {
    const hex = packed[i] | 0;
    out[dst] = srgbToLinearTable[(hex >> 16) & 255];
    out[dst + 1] = srgbToLinearTable[(hex >> 8) & 255];
    out[dst + 2] = srgbToLinearTable[hex & 255];
  }
  return out;
}

/**
 * 마감 id 목록 순서대로 wall-inks 규격({ size, repeatM, colors })의 선형광 무늬 표를 만든다.
 * 기본값은 미리 구운 `wall-inks.json` 이다.
 */
export function wallPrints(ids, data = wallInks) {
  const size = Number.isInteger(data?.size) && data.size > 0 ? data.size : 0;
  const repeatM = Number.isFinite(data?.repeatM) && data.repeatM > 0 ? data.repeatM : 4;
  const colors = data?.colors;
  const layers = size && colors ? ids.map(id => decodeLayer(colors[id], size)) : ids.map(() => undefined);
  return {
    size,
    repeatM,
    layers,
    /** 3D의 slot.x 층 번호에 해당하는 선형광 무늬 배열. 범위 밖이거나 없으면 undefined. */
    layer(index) {
      if (!Number.isFinite(index)) return undefined;
      const at = Math.round(index);
      return at >= 0 && at < layers.length ? layers[at] : undefined;
    },
  };
}

/**
 * 무늬 배열에서 (u, v) 위치의 선형 RGB를 쌍선형 보간해 `out[0..2]` 에 적는다.
 * uv(0, 0)이 원본의 왼쪽 위(flipY = false)이고, [0, 1) 주기로 반복한다.
 */
export function sampleWallLinear(texels, size, u, v, out) {
  const fx = u * size - .5;
  const fy = v * size - .5;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const x0 = ((ix % size) + size) % size;
  const y0 = ((iy % size) + size) % size;
  const x1 = x0 + 1 === size ? 0 : x0 + 1;
  const y1 = y0 + 1 === size ? 0 : y0 + 1;
  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;
  const row0 = y0 * size;
  const row1 = y1 * size;
  const i00 = (row0 + x0) * 3;
  const i10 = (row0 + x1) * 3;
  const i01 = (row1 + x0) * 3;
  const i11 = (row1 + x1) * 3;
  out[0] = texels[i00] * w00 + texels[i10] * w10 + texels[i01] * w01 + texels[i11] * w11;
  out[1] = texels[i00 + 1] * w00 + texels[i10 + 1] * w10 + texels[i01 + 1] * w01 + texels[i11 + 1] * w11;
  out[2] = texels[i00 + 2] * w00 + texels[i10 + 2] * w10 + texels[i01 + 2] * w01 + texels[i11 + 2] * w11;
  return out;
}
