// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleStage } from './battle/on-page/stage.js';

globalThis.window ??= Object.assign(new EventTarget(), { sessionStorage: undefined });
const store = { getItem() {}, setItem() {}, removeItem() {} };

for (const apart of [true, false]) test('투입은 누른 순간부터 전투로 바뀔 때까지 막을 덮고 준비한다: ' + (apart ? '휴대폰' : '데스크톱'), async () => {
  const log = [], cover = () => { log.push('막'); return { close: () => log.push('걷음') }; };
  const field = battleStage({ store, apart, cover });
  const mode = { battleReady: true, async stageBattle() { log.push('세움'); } };
  const order = { at: {}, progress() {}, operation: {}, address: () => '' };
  await field.raise(mode, order);
  assert.deepEqual(log.splice(0), ['막', '세움', '걷음']);
  await assert.rejects(field.raise({ ...mode, stageBattle: async () => { throw new Error('멈춤'); } }, order), /멈춤/);
  assert.deepEqual(log, ['막', '걷음'], '실패해도 걷는다');
});
