// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const manifest = JSON.parse(readFileSync(new URL('./world-real/factory/finishes.json', import.meta.url), 'utf8'));

test('휴대폰이 받아 두는 마감 묶음의 이름은 지도가 부르는 이름과 같다', async context => {
  const { matchMedia, fetch } = globalThis, asked = [];
  context.after(() => Object.assign(globalThis, { matchMedia, fetch }));
  globalThis.matchMedia = () => ({ matches: true });
  const own = { file: 'finishes-phone-ab.bin', size: 1, bytes: 1 };
  globalThis.fetch = async url => {
    asked.push(String(url));
    return String(url).endsWith('.json') ? Response.json({ size: 1, finishes: manifest.map(({ id }) => ({ id, mean: [0, 0, 0] })), packed: Object.fromEntries(['plain', 'phone', 'tablet'].map(name => [name, own])) }) : new Response(new Uint8Array(3));
  };
  const { finishFiles, loadFinishLibrary } = await import('./world-real/factory/finish-library.js');
  const files = await finishFiles('/facades/');
  assert.equal(files.length, 1);
  asked.length = 0;
  await loadFinishLibrary('/facades/').catch(() => {});
  assert.deepEqual(asked, ['/facades/finishes.json', ...files]);
});

const artifact = (name, source) => [name, { type: 'asset', fileName: name, source }];
const chunk = (name, more = {}) => [name, {
  type: 'chunk', fileName: name, code: '', imports: [], dynamicImports: [], modules: {}, ...more,
}];
const entry = (name, script) => artifact(name + '.html', `<script type="module" src="/game-map/${script}"></script>`);

async function reach(extra = [], workerModules = {}) {
  const { appBundles } = await import('../tools/app-bundles.mjs');
  const { plugin, worker } = appBundles(), lists = new Map();
  plugin.configResolved({ root: '/repo/game-map', base: '/game-map/' });
  worker().generateBundle({}, Object.fromEntries([
    chunk('assets/tile-worker-ab.js', { modules: { '/repo/game-map/src/pixel-real/tile-worker.js': {}, ...workerModules.tile } }),
    chunk('assets/unit-worker-ab.js', { modules: { '/repo/game-map/src/battle/unit-worker.js': {}, ...workerModules.unit } }),
  ]));
  plugin.generateBundle.call({ emitFile({ fileName, source }) { lists.set(fileName, JSON.parse(source)); } }, {}, Object.fromEntries([
    entry('home', 'assets/home-ab.js'), entry('explore', 'assets/walk-ab.js'), entry('battle', 'assets/fight-ab.js'),
    chunk('assets/home-ab.js', { isEntry: true, imports: ['assets/map-ab.js'] }),
    chunk('assets/walk-ab.js', { isEntry: true, code: 'assets/tile-worker-ab.js', imports: ['assets/map-ab.js'] }),
    chunk('assets/fight-ab.js', { isEntry: true, code: 'assets/unit-worker-ab.js', dynamicImports: ['assets/hud-ab.js'], imports: ['assets/map-ab.js'] }),
    chunk('assets/map-ab.js'),
    chunk('assets/hud-ab.js', { viteMetadata: { importedCss: new Set(['assets/hud-ab.css']) } }),
    artifact('assets/tile-worker-ab.js', '/* emitted worker */'),
    artifact('assets/unit-worker-ab.js', '/* emitted worker */'),
    artifact('assets/hud-ab.css', 'body {}'),
    artifact('assets/film-ab.css', 'body {}'),
    ...extra,
  ]));
  return lists;
}

test('두 문서는 도달한 3D 공용 청크를 쓰고 서로 다른 워커만 받는다', async () => {
  const lists = await reach();
  assert.deepEqual(lists.get('home-files.json'), ['assets/home-ab.js', 'assets/map-ab.js']);
  assert.deepEqual(lists.get('tourism-files.json'), ['assets/map-ab.js', 'assets/tile-worker-ab.js', 'assets/walk-ab.js']);
  assert.deepEqual(lists.get('battle-prefetch.json'), [
    'assets/fight-ab.js', 'assets/hud-ab.css', 'assets/hud-ab.js', 'assets/map-ab.js', 'assets/unit-worker-ab.js',
  ]);
});

test('이름을 공유하는 청크 안에 섞인 앱 모듈도 검출한다', async () => {
  await assert.rejects(reach([chunk('assets/map-ab.js', {
    modules: { '/repo/game-map/src/battle/on-page/music.js': {} },
  })]), /tourism 번들[\s\S]*map-ab.js → game-map\/src\/battle/);
});

test('워커가 같은 이름의 에셋으로 출력돼도 워커 청크 안의 다른 앱 모듈을 검출한다', async () => {
  await assert.rejects(reach([], { tile: { '/repo/game-map/src/battle/on-page/music.js': {} } }),
    /tourism 번들[\s\S]*tile-worker-ab.js → game-map\/src\/battle/);
  await assert.rejects(reach([], { unit: { '/repo/game-map/src/explore/page.js': {} } }),
    /battle 번들[\s\S]*unit-worker-ab.js → game-map\/src\/explore/);
});
