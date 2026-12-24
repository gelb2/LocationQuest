// 정본: [소리와 진동](../../design/UI-CANON.md#소리와-진동)
import assert from 'node:assert/strict';
import test from 'node:test';

const saved = new Map([['lq-sound', 'off']]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } });
const { mix, setMute } = await import('../../game-mode/src/audio/mix.js');
const { soundRow } = await import('./mapped/sound-settings.js');

test('소리 창은 탐색에서 다른 화면이 끈 소리를 꺼짐으로 보이고, 켜면 두 설정을 함께 켠다', () => {
  assert.deepEqual([soundRow('sfx', false).muted, soundRow('music', false).muted], [true, false]);
  soundRow('sfx', false).toggle();
  assert.deepEqual([saved.get('lq-sound'), mix.sfxMute, soundRow('sfx', false).muted], ['on', false, false]);
  soundRow('sfx', false).toggle();
  assert.deepEqual([mix.sfxMute, soundRow('sfx', false).muted], [true, true]);
  saved.set('lq-sound', 'off');
  soundRow('sfx', false).toggle();
  assert.deepEqual([saved.get('lq-sound'), mix.sfxMute], ['on', false]);
});

test('전투에서는 소리가 나는 대로 켜짐으로 보인다', () => {
  saved.set('lq-sound', 'off'); setMute('sfx', false);
  assert.equal(soundRow('sfx', true).muted, false);
  soundRow('sfx', true).toggle();
  assert.deepEqual([mix.sfxMute, saved.get('lq-sound')], [true, 'off']);
});
