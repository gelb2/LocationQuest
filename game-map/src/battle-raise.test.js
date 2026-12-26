// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleStage } from './battle/on-page/stage.js';

globalThis.window ??= Object.assign(new EventTarget(), { sessionStorage: undefined });
const store = { getItem() {}, setItem() {}, removeItem() {} };

for (const apart of [true, false]) test('투입할 때 지을 것이 남았으면 누른 순간부터 막을 덮는다: ' + (apart ? '휴대폰' : '데스크톱'), async () => {
  const log = [], cover = () => { log.push('막'); return { close: () => log.push('걷음') }; };
  const field = battleStage({ store, apart, cover });
  const mode = ready => ({ battleReady: true, startReady: () => ready, async stageBattle() { log.push('세움'); } });
  const order = { at: {}, progress() {}, operation: {}, address: () => '' };
  await field.raise(mode(false), order);
  assert.deepEqual(log.splice(0), ['막', '세움', '걷음']);
  await field.raise(mode(true), order);
  assert.deepEqual(log.splice(0), ['세움'], '다 지어 두었으면 덮지 않는다');
  await assert.rejects(field.raise({ ...mode(false), stageBattle: async () => { throw new Error('멈춤'); } }, order), /멈춤/);
  assert.deepEqual(log, ['막', '걷음'], '실패해도 걷는다');
});
