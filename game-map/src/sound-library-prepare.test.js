// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

/** 효과음 넷 가운데 `lost` 에 든 이름의 파일만 404 로 답한다. */
function library(t, lost) {
  const kept = { location: globalThis.location, document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, kept));
  globalThis.location = { origin: 'https://example.invalid' };
  globalThis.document = { createElement: () => ({ canPlayType: () => 'maybe' }) };
  const asked = [], sounds = Object.fromEntries(['Cannon', 'Impact', 'Hatch', 'Water'].map(name => [name, { files: [{ ogg: name + '.ogg' }] }]));
  globalThis.fetch = async url => {
    if (url.endsWith('sounds.json')) return Response.json({ sounds });
    const name = url.match(/(\w+)\.ogg$/)[1];
    asked.push(name);
    return lost.has(name) ? new Response(null, { status: 404 }) : new Response('소리');
  };
  t.mock.method(console, 'error', () => {});
  const lib = new SoundLibrary({ ctx: { decodeAudioData: async () => ({ duration: 1 }) }, master: {} }), counts = [];
  return { lib, asked, counts, prepare: () => lib.prepareEffects(count => counts.push({ ...count })) };
}

test('효과음 하나를 못 받아도 나머지로 준비를 마치고, 다음 준비에서 그것만 다시 받는다', async t => {
  const lost = new Set(['Hatch']), { lib, asked, counts, prepare } = library(t, lost);
  await prepare();
  assert.deepEqual(counts.at(-1), { done: 3, total: 3 }, '첫 화면은 두 수가 같아야 메뉴를 연다');
  assert.equal(lib.has('Hatch'), false);
  assert.equal(lib.has('Cannon'), true);
  assert.match(console.error.mock.calls[0].arguments.join(' '), /Hatch/);
  lost.clear();
  asked.length = 0;
  await prepare();
  assert.deepEqual(asked, ['Hatch']);
  assert.equal(lib.has('Hatch'), true);
  assert.deepEqual(counts.at(-1), { done: 4, total: 4 });
});

test('파일에 적은 크기는 그 파일을 틀 때만 곱한다', async t => {
  const { lib, prepare } = library(t, new Set()), fetched = globalThis.fetch;
  globalThis.fetch = async url => url.endsWith('sounds.json')
    ? Response.json({ sounds: { Cannon: { files: [{ ogg: 'Cannon.ogg', gain: .5 }, { ogg: 'Impact.ogg' }], gain: .8 } } }) : fetched(url);
  await prepare();
  const node = () => ({ gain: { value: 1 }, playbackRate: { value: 1 }, connect: other => other, disconnect() {}, start() {} }), heard = [];
  Object.assign(lib.owner.ctx, { state: 'running', currentTime: 0, createBufferSource: node, createGain() { const made = node(); heard.push(made.gain); return made; } });
  for (let shot = 0; shot < 4; shot++) lib.play('Cannon');
  assert.deepEqual(heard.map(({ value }) => value).sort(), [.4, .4, .8, .8]);
});

test('효과음을 하나도 못 받으면 준비에 실패한다', async t => {
  const { prepare } = library(t, new Set(['Cannon', 'Impact', 'Hatch', 'Water']));
  await assert.rejects(prepare(), /효과음/);
});
