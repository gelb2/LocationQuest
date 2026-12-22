// 정본: [멈춤과 음량](../../design/BATTLE-CANON.md#멈춤과-음량)
import assert from 'node:assert/strict';
import test from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value),
} });
const { setVolume, setMute, soundLevel } = await import('../../game-mode/src/audio/mix.js');

test('음악과 효과음은 따로 바뀌고 저장한 값이 남는다', () => {
  const stored = () => JSON.parse(saved.get('lq-game-mode-sound'));
  setVolume('music', .3);
  assert.equal(soundLevel('music'), .3);
  assert.equal(soundLevel('sfx'), 1);
  assert.equal(stored().music, .3);
  setVolume('sfx', .5);
  assert.equal(soundLevel('music'), .3);
  assert.deepEqual([stored().music, stored().sfx], [.3, .5]);
  setMute('sfx', true);
  assert.deepEqual([soundLevel('sfx'), soundLevel('music')], [0, .3]);
  setMute('sfx', false);
  assert.equal(soundLevel('sfx'), .5);
});
