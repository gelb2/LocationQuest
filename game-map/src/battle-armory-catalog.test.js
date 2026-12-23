// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LOADOUT, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';

const fields = ['id', 'mountType', 'defaultOwned', 'cost', 'damage', 'dps', 'blastRadiusM', 'minRangeM', 'maxRangeM', 'muzzleSpeed', 'fireIntervalS', 'rpm', 'slewDeg', 'defaultRoe', 'tags'];

test('기본 무장 7종이 한 문씩 값 없이 있다', () => {
  assert.deepEqual(Object.keys(WEAPON_CATALOG), ['main', 'pod', 'hmg', 'agl', 'cram', 'kashtan', 'flamer']);
  for (const [id, weapon] of Object.entries(WEAPON_CATALOG)) {
    for (const field of fields) assert.ok(Object.hasOwn(weapon, field), id + '.' + field);
    assert.deepEqual([weapon.id, weapon.defaultOwned, weapon.cost], [id, 1, 0]);
    assert.ok(Number.isFinite(weapon.dps) && Number.isFinite(weapon.rpm), id);
  }
  assert.deepEqual(SECONDARY_IDS, ['hmg', 'agl', 'cram', 'kashtan', 'flamer']);
  assert.deepEqual(Object.keys(DEFAULT_LOADOUT), SLOT_IDS);
});

// 옮기기 전 enemies/assets.js 의 FCS_SPECS 와 guns.js 의 값이다.
test('화력관제 값이 옮기기 전과 같다', () => {
  const fcs = Object.fromEntries(Object.values(WEAPON_CATALOG).filter(w => w.mountType !== 'pod')
    .map(w => [w.id, [w.minRangeM, w.maxRangeM, w.slewDeg, w.muzzleSpeed, w.prefer, w.color]]));
  assert.deepEqual(fcs, {
    main: [14, 148, 28, 78, { heavy: 2.4, light: 1.1, air: 0.45 }, 0xff7b2e],
    hmg: [8, 84, 135, 96, { light: 2.3, heavy: 1.2, air: 1.35 }, 0x4cc9f0],
    agl: [8, 68, 115, 34, { light: 2.2, heavy: 1.6, air: 0.12 }, 0xffd166],
    cram: [8, 185, 265, 162, { air: 3.8, light: 1.1, heavy: 0.55 }, 0x6df2ae],
    kashtan: [10, 205, 215, 142, { air: 3.4, heavy: 1.4, light: 1.25 }, 0xc77dff],
    flamer: [4, 34, 155, 34, { light: 3.1, heavy: 2.0, air: 0.05 }, 0xff5a1f],
  });
  assert.deepEqual(['agl', 'hmg', 'cram', 'kashtan', 'flamer'].map(id => WEAPON_CATALOG[id].fireIntervalS), [.55, .16, .058, .11, .052]);
  assert.deepEqual([WEAPON_CATALOG.pod.minRangeM, WEAPON_CATALOG.pod.maxRangeM, WEAPON_CATALOG.pod.muzzleSpeed], [8, 165, 62]);
});

test('화면의 공격력·연사력은 있는 값에서 계산한다', () => {
  const { main, pod, hmg, kashtan } = WEAPON_CATALOG;
  assert.deepEqual([main.fireIntervalS, main.rpm, main.dps], [.916, 197, 311.1]);
  assert.deepEqual([pod.fireIntervalS, pod.rpm, pod.dps], [2.778, 22, 24.5]);
  assert.deepEqual([hmg.rpm, hmg.dps], [375, 9.4]);
  assert.deepEqual([kashtan.rpm, kashtan.dps], [1091, 34.8]);
});
