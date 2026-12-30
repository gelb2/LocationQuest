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

test('3D와 2D 지도를 여는 스크립트는 모두 미리 받는 목록에 든다', async () => {
  const page = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8').match(/const mapModules = [\s\S]*?\n};/)[0];
  const opened = [...page.matchAll(/import\('\.\.\/([^']+)'\)/g)].map(([, path]) => path);
  assert.ok(opened.length > 1);
  const independent = ['ads/index.js', 'pixel-real/ads.js', 'world-real/map/explore-tools.js'];
  const bundle = Object.fromEntries([...opened, 'battle/operation.js', 'battle/index.js', ...independent].map(path => [path + '-ab', { type: 'chunk', facadeModuleId: '/repo/game-map/src/' + path, fileName: path + '-ab', imports: [], dynamicImports: [] }]));
  const { default: vite } = await import('../vite.config.js');
  let list;
  vite.plugins.find(plugin => plugin.name === 'battle-prefetch').generateBundle.call({ emitFile({ source }) { list = JSON.parse(source); } }, {}, bundle);
  for (const path of opened) assert.ok(list.includes(path + '-ab'), path);
  // 광고 모듈도 첫 로딩에서 받는다. 투입한 뒤에 새로 받지 않는다.
  assert.ok(opened.includes('world-real/map.js') && list.includes('ads/index.js-ab'));
  for (const path of independent) assert.ok(list.includes(path + '-ab'), path);
});

test('미리 받는 스크립트가 부르는 스타일도 목록에 들고, 그 밖의 스타일은 들지 않는다', async () => {
  const chunk = (fileName, css, more) => ({ type: 'chunk', facadeModuleId: null, fileName, imports: [], dynamicImports: [], viteMetadata: { importedCss: new Set(css) }, ...more });
  const bundle = {
    'assets/battle-ab.js': chunk('assets/battle-ab.js', ['assets/battle-ab.css'], { facadeModuleId: '/repo/game-map/src/battle/index.js', dynamicImports: ['assets/hud-ab.js'] }),
    'assets/hud-ab.js': chunk('assets/hud-ab.js', ['assets/hud-ab.css']), 'assets/film-ab.js': chunk('assets/film-ab.js', ['assets/film-ab.css']),
  };
  const { default: vite } = await import('../vite.config.js');
  let list;
  vite.plugins.find(plugin => plugin.name === 'battle-prefetch').generateBundle.call({ emitFile({ source }) { list = JSON.parse(source); } }, {}, bundle);
  assert.deepEqual(list.sort(), ['assets/battle-ab.css', 'assets/battle-ab.js', 'assets/hud-ab.css', 'assets/hud-ab.js']);
});
