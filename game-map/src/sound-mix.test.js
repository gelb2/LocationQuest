import assert from 'node:assert/strict';
import test from 'node:test';

test('음악과 효과음은 크기와 끄기를 각각 저장하고 다시 열면 같은 값으로 시작한다', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let saved = '{';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { return saved; }, setItem(key, value) { saved = value; },
  } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  const sound = await import('../../game-mode/src/audio/mix.js?first');
  let changes = 0;
  sound.mixChanges.addEventListener('change', () => { changes++; });
  assert.equal(sound.soundLevel('music'), .8);
  sound.setVolume('music', .35);
  sound.setMute('music', true);
  sound.setVolume('sfx', .61);
  sound.setVolume('sfx', .61);
  assert.equal(changes, 3);
  const restored = await import('../../game-mode/src/audio/mix.js?again');
  assert.equal(restored.soundLevel('sfx'), .61);
  assert.equal(restored.soundLevel('music'), 0);
  restored.setMute('music', false);
  assert.equal(restored.soundLevel('music'), .35);
  restored.setMute('sfx', true);
  assert.equal(restored.soundLevel('sfx'), 0);
  assert.equal(restored.soundLevel('music'), .35);
  globalThis.localStorage.setItem = () => { throw new Error('저장소 없음'); };
  restored.setVolume('music', 1.2);
  assert.equal(restored.soundLevel('music'), 1);
});
