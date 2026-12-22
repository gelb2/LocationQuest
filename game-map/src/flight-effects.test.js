// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import test from 'node:test';
import assert from 'node:assert/strict';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

function setup(t, request, ctx) {
  const saved = new Map();
  for (const [key, value] of Object.entries({
    location: { origin: 'https://example.invalid' },
    document: { createElement: () => ({ canPlayType: () => 'probably' }) },
    fetch: request,
  })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    globalThis[key] = value;
  }
  t.after(() => {
    for (const [key, before] of saved) {
      if (before) Object.defineProperty(globalThis, key, before);
      else delete globalThis[key];
    }
  });
  return new SoundLibrary({ ctx });
}

const manifest = () => Response.json({ sounds: {
  WaterEnter: { files: ['a.ogg', 'b.ogg'] }, LoFiBGM: { files: ['bgm.ogg'] },
} });
// 해독기에는 파일 이름을 그대로 넘긴다.
const sound = name => new Response(name);
const named = data => new TextDecoder().decode(data);

test('효과음은 진행 중인 목록과 변주 해독을 기다리고 한 번만 요청한다', async t => {
  const requests = [], decoded = [];
  const pending = Promise.withResolvers(), first = Promise.withResolvers(), second = Promise.withResolvers();
  const lib = setup(t, async url => {
    const name = url.split('/').at(-1);
    requests.push(name);
    if (name === 'sounds.json') return pending.promise;
    return sound(name);
  }, {
    async decodeAudioData(data) {
      const name = named(data);
      decoded.push(name);
      return name === 'a.ogg' ? first.promise : second.promise;
    },
  });
  const listing = lib.loadManifest();
  let done = false;
  const progress = [];
  const ready = lib.prepareEffects(count => progress.push(count)).then(() => { done = true; });
  assert.deepEqual(requests, ['sounds.json']);
  pending.resolve(manifest());
  await listing;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false);
  first.resolve('first');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false);
  second.resolve('second');
  await ready;
  await lib.prepareEffects();
  assert.equal(done, true);
  assert.deepEqual(progress, [0, 1, 2].map(done => ({ done, total: 2 })));
  assert.deepEqual(requests, ['sounds.json', 'a.ogg', 'b.ogg']);
  assert.deepEqual(decoded, requests.slice(1));
  assert.deepEqual(lib.buffers.get('WaterEnter'), ['first', 'second']);
  assert.equal(lib.voices.size, 0);
});

test('일부 변주가 풀리지 않으면 첫 화면 준비를 완료하지 않는다', async t => {
  const lib = setup(t, async url => url.endsWith('.json') ? manifest() :
    sound(url), {
    async decodeAudioData(data) {
      const url = named(data);
      if (url.endsWith('b.ogg')) throw new Error('깨진 파일');
      return url;
    },
  });
  await assert.rejects(lib.prepareEffects(), /WaterEnter/);
  assert.equal(lib.buffers.get('WaterEnter').length, 1);
  assert.equal(lib.voices.size, 0);
});

test('목록 요청이 실패하면 준비 완료로 알리지 않는다', async t => {
  const lib = setup(t, async () => new Response('', { status: 404 }), {});
  await assert.rejects(lib.prepareEffects(), /목록/);
});

test('첫 변주 뒤에 이미 받기 시작한 나머지 파일도 기다리고 다시 요청하지 않는다', async t => {
  const last = Promise.withResolvers(), requests = [], progress = [];
  const lib = setup(t, async url => {
    const name = url.split('/').at(-1);
    requests.push(name);
    if (name === 'sounds.json') return manifest();
    return sound(name);
  }, { decodeAudioData: data => named(data) === 'b.ogg' ? last.promise : named(data) });
  await lib.loadManifest();
  await new Promise(resolve => setImmediate(resolve));
  const started = lib.ensureAll();
  let complete = false;
  const pending = lib.prepareEffects(count => progress.push(count)).then(() => { complete = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(complete, false);
  assert.deepEqual(progress, [{ done: 1, total: 2 }]);
  last.resolve('b.ogg');
  await Promise.all([started, pending]);
  assert.deepEqual(progress.at(-1), { done: 2, total: 2 });
  assert.deepEqual(requests, ['sounds.json', 'a.ogg', 'b.ogg']);
});
