// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { Vector3 } from 'three';

let field, flak, made, clock, rows;
before(async () => {
  globalThis.location = { search: '?battle&seed=17' };
  ({ field } = await import('../../game-mode/src/field/hook.js'));
  flak = await import('./battle/flak.js');
  const value = v => ({ value: v });
  clock = value(0);
  made = flak.makeFlak({ clock, day: value(1), sun: value(new Vector3(0, 1, 0)), cloud: value(null) });
  rows = made.mesh.geometry.attributes.from.data.array;
});
after(() => { made.mesh.geometry.dispose(); made.mesh.material.dispose(); delete globalThis.location; });

test('한 발에 검은 폭발이 두 번이고 둘째는 0.05~0.2초 뒤 4~8m 떨어진 곳에서 조금 작다', () => {
  const at = new Vector3(3, 40, -7), { lumps, sparks, second } = flak.flak;
  for (let shot = 0; shot < 40; shot++) {
    clock.value = shot;
    field.flak(at);
    const base = shot * flak.perShot * 16, row = i => rows.subarray(base + i * 16, base + i * 16 + 16);
    const first = row(0), next = row(lumps + sparks);
    assert.deepEqual([...first.subarray(0, 4)], [3, 40, -7, shot]);
    const wait = next[3] - shot, off = Math.hypot(next[0] - 3, next[1] - 40, next[2] + 7);
    assert.ok(wait > second.soon - 1e-3 && wait < second.late + 1e-3, String(wait));
    assert.ok(off > second.near - 1e-3 && off < second.far + 1e-3, String(off));
    assert.ok(next[8] < first[8] && next[8] > first[8] * .7);
  }
  made.update(0);
  assert.ok(made.mesh.visible);
  clock.value = 100; made.update(100);
  assert.ok(!made.mesh.visible, '다 사라지면 그리지 않는다');
});

test('다섯 문이 쉬지 않고 쏴도 먼저 나온 폭발을 덮어쓰지 않는다', async () => {
  const { OWN_LIMIT, WEAPON_CATALOG } = await import('../../game-mode/src/weapons/catalog.js');
  const data = made.mesh.geometry.attributes.from.data, before = new Float32Array(data.array.length), at = new Vector3();
  const step = WEAPON_CATALOG.flak20.fireIntervalS;
  for (let i = 0; i < 200; i++) {
    clock.value = 200 + i * step;
    before.set(data.array);
    for (let gun = 0; gun < OWN_LIMIT; gun++) field.flak(at);
    for (let row = 0; row < flak.most; row++) {
      const k = row * 16;
      if (before[k + 3] === data.array[k + 3]) continue;
      assert.ok(before[k + 3] + before[k + 7] <= clock.value + 1e-3, `아직 보이는 폭발을 덮어씀 ${i}발`);
    }
  }
});

test('다섯 문이 한곳을 쏴도 겹치는 덩이가 쌓이지 않고 폭발마다 한 번은 온 크기로 번쩍인다', async () => {
  const { OWN_LIMIT, WEAPON_CATALOG } = await import('../../game-mode/src/weapons/catalog.js');
  const data = made.mesh.geometry.attributes.from.data.array, at = new Vector3(500, 40, 500), step = WEAPON_CATALOG.flak20.fireIntervalS;
  for (let i = 0; i < 40; i++) { clock.value = 400 + i * step; for (let gun = 0; gun < OWN_LIMIT; gun++) field.flak(at.set(500 + Math.random() * 3, 40, 500)); }
  let smoke = 0, bright = 0, lasting = 0;
  for (let k = 0; k < data.length; k += 16) {
    if (data[k + 3] < 400 || data[k + 15] === 1) continue;
    if (data[k + 11] === 1 || data[k + 7] < .5) bright++;
    if (data[k + 3] <= clock.value && data[k + 3] + data[k + 7] > clock.value) { smoke++; if (data[k + 7] > 1) lasting++; }
  }
  assert.equal(bright, 40 * OWN_LIMIT * 2, '한 발에 두 번');
  assert.ok(smoke < 200, `한꺼번에 보이는 덩이 ${smoke}`);
  assert.ok(lasting >= 12, `짙은 연기로 남는 덩이 ${lasting}`);
});
