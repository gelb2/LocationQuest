// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 명소의 부품을 적어 두고 나눠 지어도 한 번에 지은 것과 배열이 같고, 한 걸음에 짓는 양이 묶여 있어야 한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { normalSteps } from './world-real/geometry.js';
import { Parts, PartsDraft, joinSection, laidSoFar, soot } from './world-real/parts.js';
import { chiseled } from './world-real/mesh-utils.js';

const names = ['position', 'normal', 'color', 'finish'];
const spin = angle => new THREE.Matrix4().makeRotationY(angle).setPosition(3, 1, -2);

/** 벽돌, 창살, 유리, 따로 지은 별관과 바닥의 그늘이 든 건물 하나. */
function draw(parts, section) {
  const start = laidSoFar(parts);
  for (let i = 0; i < 700; i++) parts.box([.4, .2, .3], [i % 40, Math.floor(i / 40) * .3, 0], i % 2 ? '#8a7566' : '#cfc6b5', { rough: .8, turn: i % 3 ? undefined : [0, .3, 0] });
  for (let i = 0; i < 120; i++) parts.bar([i, 0, 1], [i, 3, 1.2], .04, '#3d4144', { metal: .5, end: i % 4 ? .04 : .02 });
  parts.flat([0, 0, 0, 4, 0, 0, 4, 3, 0], '#35494b', { glow: .3 }).ball([.4, .5, .4], [1, 4, 1], '#ffffff').skin([[[0, 0, 5], [4, 0, 5]], [[0, 2, 6], [4, 2, 6]]], '#aab1b8');
  parts.add(() => chiseled(2, .4, 1, 7), spin(.4), '#8c8980', { rough: .86 });
  soot(parts, start, 0, 5, .58);
  const annex = section();
  for (let i = 0; i < 300; i++) annex.box([.2, .2, .2], [i % 20, i / 100, 0], '#9b664b', { rough: .3, metal: .1, glow: .02 });
  joinSection(parts, annex, spin(1.1));
  return parts;
}
const plainly = () => { const parts = new Parts(); for (const _ of draw(new PartsDraft(parts), () => new PartsDraft(new Parts())).steps()); return parts; };

test('적어 두고 나눠 지은 부품은 바로 지은 것과 같다', () => {
  const direct = new Parts(), drafted = plainly();
  draw(direct, () => new PartsDraft(new Parts()));
  for (const name of [...names, 'index']) assert.deepEqual(drafted[name], direct[name], name);
  const one = direct.build(), other = drafted.build();
  for (const name of names) assert.deepEqual(other.attributes[name].array, one.attributes[name].array, name);
});

test('한 걸음에 꼭짓점 육천 개를 넘게 짓지 않는다', () => {
  const parts = new Parts(), draft = draw(new PartsDraft(parts), () => new PartsDraft(new Parts()));
  let laid = 0, most = 0, turns = 0;
  for (const _ of draft.steps()) { most = Math.max(most, parts.position.length / 3 - laid); laid = parts.position.length / 3; turns++; }
  assert.ok(laid > 20000, `꼭짓점 ${laid}`);
  assert.ok(turns >= 6);
  assert.ok(most <= 6000, `한 걸음에 ${most}`);
});

test('흘려 담은 부품도 같은 배열이 되고, 칸의 끝에 걸친 값이 끊기지 않는다', () => {
  const streamed = Parts.streamed(), plain = new Parts();
  for (const parts of [streamed, plain]) for (let i = 0; i < 1500; i++) parts.box([.4, .2, .3], [i % 40, i * .01, 0], '#8a7566');
  const a = streamed.build(), b = plain.build();
  for (const name of names) assert.deepEqual(a.attributes[name].array, b.attributes[name].array, name);
  assert.deepEqual(Array.from(a.index.array), Array.from(b.index.array));
});

test('나눠 구한 꼭짓점 방향은 three 가 구한 것과 같다', () => {
  const geometry = new THREE.TorusKnotGeometry(4, 1.3, 400, 40), other = geometry.clone();
  geometry.computeVertexNormals();
  let turns = 0;
  for (const _ of normalSteps(other)) turns++;
  assert.deepEqual(other.attributes.normal.array, geometry.attributes.normal.array);
  assert.ok(turns > 3);
});
