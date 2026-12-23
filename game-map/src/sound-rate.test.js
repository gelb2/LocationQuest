// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const manifest = JSON.parse(readFileSync(new URL('../../game-mode/public/audio/sounds.json', import.meta.url)));

async function library(t, coarse) {
  const made = [];
  class Offline {
    constructor(channels, length, rate) { this.rate = rate; made.push(rate); }
    async decodeAudioData() { if (this.fails) throw new Error('decode'); return { sampleRate: this.rate }; }
  }
  const globals = {
    location: { origin: 'https://example.invalid' }, matchMedia: () => ({ matches: coarse }), OfflineAudioContext: Offline,
    document: { createElement: () => ({ canPlayType: () => '' }) },
    fetch: async url => new Response(url.endsWith('.json') ? JSON.stringify(manifest) : new Uint8Array(4)),
  };
  const before = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => { for (const [key, value] of Object.entries(before)) value ? Object.defineProperty(globalThis, key, value) : delete globalThis[key]; });
  const { SoundLibrary } = await import('../../game-mode/src/audio/library.js?' + coarse);
  const sounds = new SoundLibrary({ ctx: null, master: null });
  await sounds.loadManifest();
  sounds.owner.ctx = { decodeAudioData: async () => ({ sampleRate: 48000 }) };
  return { sounds, made };
}

test('a touch device decodes the sounds without high bands at their own rate', async t => {
  const { sounds, made } = await library(t, true);
  await sounds.ensureAll();
  const low = Object.entries(manifest.sounds).filter(([, entry]) => entry.touchRate);
  assert.ok(low.length);
  for (const [name, entry] of Object.entries(manifest.sounds)) {
    if (name === 'LoFiBGM') continue;
    assert.equal(sounds.buffers.get(name)?.[0].sampleRate, entry.touchRate ?? 48000, name);
  }
  // One context a rate.
  assert.deepEqual(made.toSorted(), [...new Set(low.map(([, entry]) => entry.touchRate))].toSorted());
});

test('a desktop decodes every sound at the rate of its device', async t => {
  const { sounds, made } = await library(t, false);
  await sounds.ensureAll();
  assert.ok([...sounds.buffers.values()].every(list => list.every(buffer => buffer.sampleRate === 48000)));
  assert.deepEqual(made, []);
});
