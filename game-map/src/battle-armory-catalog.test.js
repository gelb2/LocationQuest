// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LOADOUT, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';

const fields = ['id', 'mountType', 'defaultOwned', 'cost', 'damage', 'dps', 'blastRadiusM', 'minRangeM', 'maxRangeM', 'muzzleSpeed', 'fireIntervalS', 'rpm', 'slewDeg', 'defaultRoe', 'tags'];

const base = ['main', 'pod', 'hmg', 'agl', 'cram', 'kashtan', 'flamer'], added = ['losat', 'mlrs', 'autocannon30', 'mortar120', 'flak20', 'tomahawk', 'locaas', 'harop'];

test('기본 7종은 한 문씩 거저 있고 신규 8종은 1문째부터 산다', () => {
  assert.deepEqual(Object.keys(WEAPON_CATALOG), [...base, ...added]);
  for (const [id, weapon] of Object.entries(WEAPON_CATALOG)) {
    for (const field of fields) assert.ok(Object.hasOwn(weapon, field), id + '.' + field);
    assert.deepEqual([weapon.id, weapon.defaultOwned], [id, base.includes(id) ? 1 : 0]);
    assert.ok(Number.isFinite(weapon.dps) && Number.isFinite(weapon.rpm), id);
    assert.equal(weapon.cost > 0, id !== 'main' && id !== 'pod', id);
  }
  assert.deepEqual(SECONDARY_IDS, [...base.slice(2), ...added]);
  assert.deepEqual(Object.keys(DEFAULT_LOADOUT), SLOT_IDS);
});

// 옮기기 전 enemies/assets.js 의 FCS_SPECS 와 guns.js 의 값이다.
test('화력관제 값이 옮기기 전과 같다', () => {
  const fcs = Object.fromEntries(Object.values(WEAPON_CATALOG).filter(w => w.mountType !== 'pod' && base.includes(w.id))
    .map(w => [w.id, [w.minRangeM, w.maxRangeM, w.slewDeg, w.muzzleSpeed, w.prefer, w.color]]));
  assert.deepEqual(fcs, {
    main: [14, 148, 28, 78, { heavy: 2.4, light: 1.1, air: 0.45 }, 0xff7b2e],
    hmg: [8, 84, 135, 96, { light: 2.3, heavy: 1.2, air: 1.35 }, 0x4cc9f0],
    agl: [8, 68, 115, 34, { light: 2.2, heavy: 1.6, air: 0.12 }, 0xffd166],
    cram: [8, 185, 265, 162, { air: 3.8, light: 1.1, heavy: 0.55 }, 0x6df2ae],
    kashtan: [10, 205, 215, 142, { air: 3.4, heavy: 1.4, light: 1.25 }, 0xc77dff],
    flamer: [4, 40.8, 155, 99, { light: 3.1, heavy: 2.0, air: 0.05 }, 0xff5a1f],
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

// 원문의 관계: LOSAT 은 단발 최상급·가장 빠른 탄, 박격포는 순항미사일을 뺀 부포 가운데 가장 넓은 살상반경, 30mm 는 hmg 보다 느린 연사, 대공포는 약하지만 고연사.
test('신규 8종의 값이 원문의 관계를 지킨다', () => {
  const w = WEAPON_CATALOG, others = id => Object.values(w).filter(each => each.id !== id);
  assert.ok(others('losat').every(each => w.losat.damage > each.damage && w.losat.muzzleSpeed > each.muzzleSpeed));
  assert.equal(w.losat.muzzleSpeed, 200);
  assert.ok(others('mortar120').filter(each => !each.tags.includes('cruise')).every(each => w.mortar120.blastRadiusM > each.blastRadiusM));
  assert.ok(w.mlrs.blastRadiusM > w.main.blastRadiusM && w.mlrs.damage < w.pod.damage);
  assert.ok(w.autocannon30.fireIntervalS > w.hmg.fireIntervalS && w.autocannon30.damage > w.hmg.damage && w.autocannon30.blastRadiusM > 0);
  assert.ok(w.flak20.damage < w.autocannon30.damage && w.flak20.rpm > w.hmg.rpm);
  assert.deepEqual([w.kashtan.maxRangeM, w.flak20.maxRangeM], [205, 236]); // 카쉬탄보다 15% 길다
  assert.deepEqual(added.map(id => w[id].defaultRoe), ['ground', 'ground', 'both', 'ground', 'both', 'ground', 'ground', 'ground']);
  // 토마호크는 중전차(180)를 한 발에 부수고 반경이 가장 넓다. 자탄 하나의 화력은 토마호크의 약 1/3, HAROP 은 절반이다.
  assert.ok(w.tomahawk.damage >= 180 && others('tomahawk').every(each => w.tomahawk.blastRadiusM > each.blastRadiusM));
  assert.deepEqual([w.tomahawk.blastRadiusM, w.locaas.blastRadiusM, w.harop.blastRadiusM], [15, 6, 8]);
  assert.deepEqual([w.locaas.damage, w.harop.damage], [Math.round(w.tomahawk.damage / 3), w.tomahawk.damage / 2]);
  assert.deepEqual([w.tomahawk.minRangeM, w.tomahawk.maxRangeM], [45, 280]);
});
