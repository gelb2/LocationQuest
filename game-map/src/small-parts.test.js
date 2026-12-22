// 정본: [건물 제작기의 모형](../../design/RENDERING-STRATEGY-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshStandardMaterial, BoxGeometry } from 'three';
import { Parts } from './world-real/parts.js';
import { smallParts } from './world-real/small-attributes.js';
import { soup } from './battle/cut.js';

test('건물 부품의 방향과 색을 줄여도 자를 때 읽는 값은 그대로다', () => {
  const build = () => new Parts().add(new BoxGeometry(2, 3, 4).rotateY(.4), [1, 2, 3], '#4a3728', { rough: .7, metal: .2, glow: -.5 }).build();
  const whole = build(), small = smallParts(build()), material = new MeshStandardMaterial();
  const bytesOf = ({ attributes }) => Object.values(attributes).reduce((sum, { array }) => sum + array.byteLength, 0) / whole.attributes.position.count;
  assert.equal(bytesOf(whole), 48);
  assert.equal(bytesOf(small), 32);
  const a = soup(new Mesh(whole, material)), b = soup(new Mesh(small, material));
  assert.equal(b.count, a.count);
  for (const [name, off] of [['position', 0], ['finish', 0], ['normal', .008], ['color', .002]]) {
    assert.equal(b[name].length, a[name].length, name);
    a[name].forEach((value, i) => assert.ok(Math.abs(value - b[name][i]) <= off + 1e-6, `${name} ${value} ${b[name][i]}`));
  }
  assert.equal(smallParts(undefined), undefined);
});
