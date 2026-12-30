// 정본: [건물 제작기의 모형](../../design/RENDERING-STRATEGY-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from 'three';
import { Parts } from './world-real/parts.js';
import { seoulBuildingSteps } from './world-real/seoul-landmarks.js';
import { compactParts, smallParts } from './world-real/small-attributes.js';
import { drain } from './world-real/steps.js';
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

test('Parts.build({ compact: true })는 normal/color/finish/Uint16 색인을 줄여 짓고 cut.soup 값이 같다', () => {
  const mk = (hex, compact) => new Parts().add(new BoxGeometry(2, 3, 4).rotateY(.4), [1, 2, 3], hex, { rough: .7, metal: .2, glow: -.5 }).build(compact ? { compact: true } : undefined);
  const whole = mk('#4a3728', false), compact = mk('#4a3728', true), bright = mk('#ffffff', true), material = new MeshStandardMaterial();
  bright.attributes.color = mk({ isColor: true, r: 2.5, g: 1.5, b: .5 }, true).attributes.color;
  assert.ok(compact.attributes.normal.array instanceof Int8Array && compact.attributes.normal.normalized);
  assert.ok(compact.attributes.color.array instanceof Uint8Array && compact.attributes.color.normalized);
  assert.ok(compact.attributes.finish.isFloat16BufferAttribute && compact.attributes.finish.itemSize === 4);
  assert.ok(compact.index.array instanceof Uint16Array);
  assert.ok(bright.attributes.color.isFloat16BufferAttribute && bright.attributes.color.itemSize === 4);
  const a = soup(new Mesh(whole, material)), b = soup(new Mesh(compact, material));
  assert.equal(b.count, a.count);
  for (const [name, off] of [['position', 0], ['finish', .002], ['normal', .008], ['color', .002]]) {
    a[name].forEach((value, i) => assert.ok(Math.abs(value - b[name][i]) <= off + 1e-6, `${name} ${value} ${b[name][i]}`));
  }
});

test('compactParts는 finish를 8바이트(4 half-float, w=1.0)로 채우고 seoulBuildingSteps는 앞선 자식을 건드리지 않는다', () => {
  const mk = () => new Parts().add(new BoxGeometry(2, 3, 4), [1, 2, 3], '#4a3728', { rough: .7, metal: .2, glow: -.5 }).build();
  const whole = mk(), compacted = compactParts(mk()), material = new MeshStandardMaterial();
  assert.ok(compacted.attributes.finish.isFloat16BufferAttribute && compacted.attributes.finish.itemSize === 4);
  assert.equal(compacted.attributes.finish.array[3], 0x3c00);
  const a = soup(new Mesh(whole, material)), b = soup(new Mesh(compacted, material));
  for (const [name, off] of [['position', 0], ['finish', .002], ['normal', .008], ['color', .002]]) {
    a[name].forEach((value, i) => assert.ok(Math.abs(value - b[name][i]) <= off + 1e-6, `${name} ${value} ${b[name][i]}`));
  }
  const group = new Group(), existing = new Mesh(whole, material);
  group.add(existing);
  drain(seoulBuildingSteps(group, [], { anchor: [0, 0] }, () => 0, material));
  assert.ok(whole.attributes.normal.array instanceof Float32Array && whole.attributes.finish.array instanceof Float32Array);
});
