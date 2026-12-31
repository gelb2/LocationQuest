// 정본: [네 언어](../../design/BATTLE-CANON.md#네-언어)
import assert from 'node:assert/strict';
import test from 'node:test';
import { languagePacks, tongues } from './shared/copy/index.js';

const settle = () => new Promise(setImmediate);

test('언어를 열면 네 언어의 문구를 모두 받아 두고, 바꿀 때 다시 받지 않는다', async () => {
  const asked = [], load = Object.fromEntries(['en', 'ja', 'de'].map(name => [name, async () => { asked.push(name); return { name }; }]));
  const packs = languagePacks(load, async () => {});
  await packs.all();
  assert.deepEqual([...asked].sort(), Object.keys(tongues).filter(name => name !== 'ko').sort());
  for (const name of asked.slice()) assert.equal((await packs.get(name)).name, name);
  assert.equal(asked.length, 3);
});

test('문구 하나를 못 받아도 기다림은 끝나고, 못 받은 언어만 다시 받는다', async () => {
  const asked = [];
  let broken = true;
  const load = { en: async () => { asked.push('en'); return {}; }, ja: async () => { asked.push('ja'); if (broken) throw new TypeError('Load failed'); return { name: 'ja' }; } };
  const packs = languagePacks(load, async () => {}, () => {});
  await packs.all();
  assert.deepEqual(asked, ['en', 'ja', 'ja'], '끊긴 문구는 바로 한 번 더 받는다');
  broken = false;
  assert.equal((await packs.get('ja')).name, 'ja');
  await settle();
  assert.equal(asked.filter(name => name === 'en').length, 1);
});
