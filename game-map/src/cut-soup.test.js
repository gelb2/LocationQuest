import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { soup, soupOf } from './battle/cut.js';
import { busStopModels } from './world-real/bus-stops.js';
import { parkModel } from './world-real/grounds.js';

/** 배열을 바로 읽는 길을 막아 꼭짓점마다 함수를 부르는 길로 보낸다. */
function slow(geometry) {
  const copy = geometry.clone(), { position } = copy.attributes;
  const mixed = new T.InterleavedBuffer(position.array, 3);
  copy.setAttribute('position', new T.InterleavedBufferAttribute(mixed, 3, 0));
  return copy;
}
test('모형을 배열째 읽어도 꼭짓점마다 읽은 것과 같은 삼각형이 나온다', () => {
  const material = new T.MeshBasicMaterial(), geometry = new T.SphereGeometry(3, 12, 8), count = geometry.attributes.position.count;
  geometry.setAttribute('color', new T.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => i % 7 / 7), 4));
  geometry.setAttribute('skin', new T.Uint8BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => i * 37 % 256), 4, true));
  const { normal } = geometry.attributes, packed = new Int8Array(count * 4);
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) packed[i * 4 + c] = Math.round(normal.array[i * 3 + c] * 127);
  packed[0] = -128;
  geometry.setAttribute('normal', new T.BufferAttribute(packed, 4, true));
  const shift = [1.25, -7.5, 300.125], other = slow(geometry);
  assert.deepEqual(soup({ geometry, material }, shift), soup({ geometry: other, material }, shift));
  const faces = [0, 1, 2, 30, 31, 32];
  assert.deepEqual(soup({ geometry, material }, shift, faces), soup({ geometry: other, material }, shift, faces));
  const flat = geometry.toNonIndexed();
  const part = soupOf({ geometry: flat }, 9, 12, shift);
  assert.equal(part.count, 12);
  assert.deepEqual(part, soup({ geometry: { attributes: slow(flat).attributes } }, shift, Array.from({ length: 12 }, (_, i) => i + 9)));
});

test('정류장과 공원 입구 모형은 한 번만 빚고 조각마다 배열을 베껴 준다', () => {
  for (const model of [...busStopModels, parkModel]) {
    model.prepare();
    const a = model(), b = model();
    assert.notEqual(a, b);
    assert.notEqual(a.attributes.position.array, b.attributes.position.array);
    assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  }
  const bytes = busStopModels.reduce((sum, model) => sum + Object.values(model().attributes).reduce((n, { array }) => n + array.byteLength, 0), 0);
  assert.ok(bytes < 6e6, `정류장 모형 원본 ${bytes}바이트`);
});
