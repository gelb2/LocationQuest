import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Vector3 } from 'three';

test('폭발과 포연의 방향·색·수명과 버퍼가 한 바퀴 돈 뒤의 갱신 구간을 유지한다', async t => {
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
  const meshes = [flames.mesh, dust.mesh, dust.grit];
  const buffers = meshes.map(mesh => mesh.geometry.attributes.from.data);
  const p = new Vector3(1, 2, 3), up = new Vector3(0, 1, 0), dir = new Vector3(0, 0, 1), side = new Vector3(1, 0, 0);
  const hash = createHash('sha256');
  function update(now) {
    field.clock = now;
    dust.update(now);
    flames.update(now);
    for (const mesh of meshes) {
      const buffer = mesh.geometry.attributes.from.data;
      hash.update(JSON.stringify([mesh.visible, buffer.version, buffer.updateRanges]));
      hash.update(buffer.array);
    }
  }

  // 준비 중 생성된 UUID의 난수는 제외하고 효과가 쓰는 난수만 비교한다.
  state = 17; calls = 0;
  const clone = t.mock.method(Vector3.prototype, 'clone');
  const copies = buffers.map(buffer => t.mock.method(buffer.array, 'set'));
  field.strike('땅');
  field.blast(p, 1);
  const allocations = [clone.mock.callCount(), copies.reduce((sum, copy) => sum + copy.mock.callCount(), 0)];
  for (const method of [clone, ...copies]) method.mock.restore();
  update(.1);
  assert.deepEqual(buffers.map(buffer => buffer.updateRanges[0].count / 16), [24, 22, 26]);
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
  // 70e8d9db에서 같은 순서로 생성한 세 버퍼의 원본 값.
  assert.equal(calls, 42128);
  assert.equal(hash.digest('hex'), '750885d01cfda01647d8fbad8bd9446e841e0e776a3741f76b4884e8c25fdfcc');
  assert.deepEqual(allocations, [0, 0], '지면 폭발 때 복제한 방향 벡터와 복사한 행 배열 수');
});
