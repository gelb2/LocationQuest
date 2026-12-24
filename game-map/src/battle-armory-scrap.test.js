// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 잔해를 벌고, 부포를 사고, 같은 부포를 여러 문 끼운 저장값이 다시 열어도 남는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createArmoryState } from './battle/armory-state.js';
import { earnScrap, SCRAP, scrapFor } from './battle/scrap.js';
import { COSTS, OWN_LIMIT, SLOT_IDS } from '../../game-mode/src/weapons/catalog.js';

function memory() {
  let saved;
  const storage = { load: async () => structuredClone(saved), save: async record => { saved = structuredClone(record); return true; } };
  return { open: async () => { const state = createArmoryState({ storage, legacy: () => undefined }); await state.load(); return state; } };
}

test('잔해는 원문의 값이다', () => {
  assert.deepEqual(SCRAP, { light: 100, heavy: 250, air: 300, jet: 500, crush: 50, scan: 400 });
  assert.deepEqual([{ kind: 'light' }, { kind: 'heavy' }, { kind: 'air' }, { kind: 'air', isJet: true }].map(e => scrapFor(e, false)), [100, 250, 300, 500]);
  // 압사는 처치 값에 50 을 더한다.
  assert.equal(scrapFor({ kind: 'light' }, true), 150);
});

test('번 잔해는 이번 전투의 scrapEarned 와 보유 잔해에 함께 쌓인다', async () => {
  const state = await memory().open(), stats = {};
  earnScrap(250, stats, state);
  earnScrap(400, stats, state);
  assert.deepEqual([stats.scrapEarned, state.record.scrap], [650, 650]);
});

test('신규 부포는 1문째부터, 기본 부포는 2문째부터 잔해로 사고 다섯 문까지다', async () => {
  const disk = memory(), state = await disk.open();
  assert.equal(state.equip(SLOT_IDS[0], 'losat'), false);
  assert.equal(state.buy('losat'), false);
  state.addScrap(COSTS.losat + OWN_LIMIT * COSTS.hmg);
  assert.equal(state.buy('losat'), true);
  assert.equal(state.equip(SLOT_IDS[0], 'losat'), true);
  for (let n = 1; n < OWN_LIMIT; n++) assert.equal(state.buy('hmg'), true);
  assert.equal(state.buy('hmg'), false);
  assert.equal(state.record.scrap, COSTS.hmg);
  assert.equal(state.buy('main'), false);
  for (const slot of SLOT_IDS) assert.equal(state.equip(slot, 'hmg'), true);
  await state.flush();
  const again = await disk.open();
  assert.deepEqual([again.record.owned.hmg, again.record.owned.losat, again.record.scrap], [5, 1, COSTS.hmg]);
  assert.deepEqual(Object.values(again.record.loadout), Array(5).fill('hmg'));
});
