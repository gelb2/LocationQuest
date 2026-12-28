import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Vector3 } from 'three';

test('폭발과 포연의 방향·색·수명이 버퍼가 한 바퀴 돈 뒤에도 원본과 같다', async t => {
  const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  globalThis.location = { search: '?battle&seed=17' };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.location; delete globalThis.document; });
  const { field } = await import('../../game-mode/src/field/hook.js');
  const { makeDust } = await import('./battle/dust.js');
  const { makeFlames } = await import('./battle/flames.js');
  field.height = field.land = () => 0;
  let state = 17, calls = 0;
  const random = Math.random;
  t.after(() => { Math.random = random; });
  Math.random = () => { calls++; return (state = state * 16807 % 2147483647) / 2147483647; };
  const dust = makeDust(new Uint8Array(4)), flames = makeFlames(dust.shared, null);
  const meshes = [flames.mesh, dust.mesh, dust.grit], stores = [flames.rows, dust.puffs, dust.chips].map(rows => rows.data);
  const p = new Vector3(1, 2, 3), up = new Vector3(0, 1, 0), dir = new Vector3(0, 0, 1), side = new Vector3(1, 0, 0);
  const hash = createHash('sha256');
  function update(now) {
    field.clock = now;
    dust.update(now);
    dust.look(); flames.look();
    for (const data of stores) hash.update(data);
  }

  // 준비 중 생성된 UUID의 난수는 제외하고 효과가 쓰는 난수만 비교한다.
  state = 17; calls = 0;
  const clone = t.mock.method(Vector3.prototype, 'clone');
  const copies = stores.map(data => t.mock.method(data, 'set'));
  field.strike('땅');
  field.blast(p, 1);
  const allocations = [clone.mock.callCount(), copies.reduce((sum, copy) => sum + copy.mock.callCount(), 0)];
  for (const method of [clone, ...copies]) method.mock.restore();
  update(.1);
  // 카메라를 정하기 전에는 태어난 줄을 모두 보낸다. 새로 적은 줄만 올린다. 늦게 피는 연기 여섯은 제 시각에 보낸다.
  const sent = () => meshes.map(mesh => mesh.geometry.instanceCount), births = Array.from({ length: 22 }, (_, i) => stores[1][i * 16 + 3]).filter(birth => birth > .1);
  assert.equal(births.length, 6);
  assert.deepEqual(sent(), [24, 16, 26]);
  assert.deepEqual(meshes.map(mesh => mesh.geometry.attributes.from.data.updateRanges.map(range => range.count / 16)), [[24], [16], [26]]);
  dust.update(Math.max(...births)); dust.look();
  assert.deepEqual(sent(), [24, 22, 26]);
  dust.update(.1);
  field.strike('건물', side, { hue: [.3, .4, .6] });
  field.blast(p, .4);
  field.strike('차량');
  field.blast(p, 2);
  field.muzzle(p, dir, side, up);
  field.spit(p, dir, .75);
  field.grain(0, 2, 0, 1, 2, 3, 2, 3, [.25, .5, .75], true);
  update(.2);
  for (let i = 0; i < 55; i++) {
    field.strike('땅');
    field.blast(p, 1);
    if (i % 5 === 4) update(.3 + i / 10);
  }
  update(20);
  assert.ok(meshes.every(mesh => !mesh.visible));
  // 7ca58cc4f에서 같은 순서로 생성한 세 버퍼의 원본 값.
  assert.equal(calls, 42128);
  assert.equal(hash.digest('hex'), 'cbe1bf45a982d39e847619ff8c68f1ffd96a2378301079b25047e5261ac9543c');
  assert.deepEqual(allocations, [0, 0], '지면 폭발 때 복제한 방향 벡터와 복사한 행 배열 수');
});
