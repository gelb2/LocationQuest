import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { build, loadConfigFromFile } from 'vite';
import { checkAppBundles } from '../../game-map/tools/app-bundles.mjs';
import { outputs, tainted } from '../../verification/cheat/cheat-free.mjs';
import { standaloneBundle } from '../../verification/standalone-bundle.mjs';
import { appEdition } from '../scripts/edition.mjs';
import { cityStorage } from '../../game-map/src/shared/storage.js';
import { integrityFile, recordModeIntegrity } from '../scripts/files.mjs';
import { appFiles } from '../web/files.js';
import { appTransport, visitTransport } from '../web/visits.js';
import * as offline from '../web/offline.js';
const { byAddress, lateLink, youtubeItems } = offline;

test('the app Vite configuration emits the home and standalone dependency graphs with the offline replacements', async t => {
  const root = fileURLToPath(new URL('../../game-map/', import.meta.url));
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'lq-app-manifests-')));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const map = join(folder, 'game-map');
  const configFile = fileURLToPath(new URL('../scripts/site.config.mjs', import.meta.url));
  const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, configFile, root, 'error', undefined, 'runner');
  const plugins = config.plugins.filter(plugin => plugin && plugin.name !== 'packed-layers');
  await build({ ...config, plugins, configFile: false, root, base: '/game-map/', logLevel: 'error', build: { ...config.build, outDir: map, emptyOutDir: true } });
  checkAppBundles(map);
  assert.deepEqual(tainted(outputs(map)), []);
  recordModeIntegrity(folder);
  const integrity = JSON.parse(readFileSync(join(folder, integrityFile)));
  const home = JSON.parse(readFileSync(join(map, 'home-files.json')));
  assert.match(readFileSync(join(map, 'home.html'), 'utf8'), /<section id="boot"[^>]*data-loading/u);
  for (const [mode, kind] of [['explore', 'tourism'], ['battle', 'battle']]) {
    const paths = JSON.parse(readFileSync(join(map, kind + '-files.json')));
    const files = ['game-map/home.html', `game-map/${mode}.html`,
      ...[...new Set(['home-files.json', kind + '-files.json', ...home, ...paths])].map(name => 'game-map/' + name)];
    standaloneBundle(mode, files);
    assert.deepEqual(Object.keys(integrity[mode].files).sort(), files.sort());
  }
});

function fixture(t, debug) {
  const root = mkdtempSync(join(tmpdir(), 'lq-edition-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = appEdition(root, debug);
  const map = join(root, 'game-map/src'), ui = join(root, 'game-mode/src/ui');
  const plan = join(map, 'battle/operation.js'), tracks = join(ui, 'music-tracks.json');
  const sources = [join(map, 'shared/visit-transport.js'), join(ui, 'youtube-link.mjs'), join(map, 'shared/opening-words.js'),
    ...debug ? [] : [join(map, 'shared/storage.js'), join(map, 'battle/armory-storage.js'),
      join(map, 'battle/argos-run.js'), join(map, 'battle/operation-plan.js')], tracks];
  for (const path of [...sources, plan]) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, path === tracks ? '[{"audio":"local.m4a"}]' : '');
  }
  const use = path => path === tracks ? app.load(path) : app.resolveId('./' + relative(dirname(plan), path), plan);
  return { app, sources, plan, use };
}

test('앱이 대신 읽을 원본과 작전 지도의 파일 이름이 바뀌면 빌드 시작 때 빠진 이름을 알린다', t => {
  const { app, sources, plan } = fixture(t, false);
  for (const path of [...sources, plan]) {
    renameSync(path, path + '.moved');
    assert.throws(() => app.buildStart(), error => error.message.includes(path));
    renameSync(path + '.moved', path);
  }
});

for (const debug of [false, true]) test((debug ? '치트' : '정식') + ' 앱의 이번 빌드에 쓰이지 않은 대상을 하나씩 찾는다', t => {
  const { app, sources, use } = fixture(t, debug);
  app.buildStart();
  sources.forEach(use);
  app.buildEnd();
  for (const skipped of sources) {
    app.buildStart();
    sources.filter(name => name !== skipped).forEach(use);
    assert.throws(() => app.buildEnd(), error => error.message.includes(skipped));
  }
  app.buildStart();
  app.buildEnd(new Error('먼저 발생한 다른 빌드 오류'));
});

test('앱에 들어가는 곡은 기기에서 읽는 음원뿐이고 치트판은 웹 저장을 쓴다', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const ui = join(root, 'game-mode/src/ui'), map = join(root, 'game-map/src');
  const app = appEdition(root, false), cheat = appEdition(root, true);
  const tracks = JSON.parse(app.load(join(ui, 'music-tracks.json')));
  assert.ok(tracks.length && tracks.every(item => item.audio && !item.videoId));
  const battle = join(map, 'battle/index.js');
  assert.match(app.resolveId('../shared/storage.js', battle), /records\.js$/);
  assert.match(app.resolveId('./armory-storage.js', battle), /armory\.js$/);
  assert.equal(cheat.resolveId('../shared/storage.js', battle), undefined);
  const plan = join(map, 'battle/operation.js');
  assert.match(app.resolveId('./argos-run.js', plan), /route\.js$/);
  assert.match(app.resolveId('./operation-plan.js', plan), /route\.js$/);
  assert.equal(app.resolveId('./argos-run.js', battle), undefined);
  assert.equal(cheat.resolveId('./operation-plan.js', plan), undefined);
  assert.match(app.resolveId('../youtube-link.mjs', join(ui, 'music-player/adding.js')), /offline\.js$/);
  assert.equal(app.resolveId('./scene.js', battle), undefined);
  assert.equal(byAddress, false);
  assert.deepEqual(youtubeItems(), []);
  // 광고를 여는 조건과 첫 화면 도시 선택은 웹의 것을 그대로 쓴다.
  for (const each of [app, cheat]) {
    assert.equal(each.resolveId('../../ads/enabled.js', join(map, 'world-real/map/billboards.js')), undefined);
    assert.equal(each.resolveId('./boot-city.js', join(map, 'boot.js')), undefined);
  }
});

test('첫 화면은 공통 도시 선택과 설명을 그대로 쓰고, 늦을 때의 링크만 앱 글로 바꾼다', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  assert.equal('turnCity' in offline, false);
  const raw = readFileSync(join(root, 'game-map/src/boot.inc'), 'utf8');
  const markup = appEdition(root, false).api.bootMarkup(raw);
  assert.ok(markup.includes(lateLink));
  assert.deepEqual([...markup.matchAll(/data-entry="([^"]+)"/g)].map(([, name]) => name), ['explore', 'battle']);
  assert.ok(markup.includes('class="boot-turn"'));
  assert.ok(markup.includes('data-name="seoul"') && markup.includes('data-name="gwangju"'));
  assert.match(markup, /class="boot-description"[^>]*>[^<]*서울[^<]*경기도 광주시/);
});

test('진행과 무장고를 설정에서 나눠 저장하며 쓰기 실패를 저장 완료로 처리하지 않는다', () => {
  const sent = [], settings = new Map(), storage = new Map([['argos', '{"count":2}']]);
  const local = { getItem: key => settings.get(key), setItem: (key, value) => settings.set(key, value) };
  const files = appFiles(local, (method, file, body) => {
    sent.push([method, file]);
    if (method === 'GET') return storage.get(file) ?? null;
    if (body === '잘못된 기록') throw new Error('저장 실패');
    storage.set(file, body);
  });
  const key = 'lq-battle-argos';
  assert.equal(files.getItem(key), '{"count":2}');
  files.setItem('lq-language', 'en');
  files.setItem('lq.armory', '{"revision":3}');
  files.setItem(key, '{"count":2}');
  assert.throws(() => files.setItem(key, '잘못된 기록'), /실패/);
  assert.equal(files.getItem(key), '{"count":2}');
  files.removeItem(key);
  assert.equal(files.getItem(key), null);
  assert.deepEqual([...settings], [['lq-language', 'en']]);
  assert.deepEqual(sent, [['GET', 'argos'], ['POST', 'armory'], ['POST', 'argos'], ['DELETE', 'argos']]);
});

test('방문, 경로, 이야기, 기록, 게이지와 무장고를 서로 다른 파일로 보낸다', () => {
  const sent = [];
  const files = appFiles(undefined, (_, file) => sent.push(file));
  for (const key of ['lq-battle-argos', 'lq:argos-operation', 'lq:argos', 'lq:argos-journal', 'lq:breach', 'lq.armory']) {
    files.setItem(key, '{}');
  }
  const gwangju = cityStorage(files, 'gwangju');
  for (const key of ['lq-battle-argos', 'lq:argos', 'lq:argos-journal', 'lq:breach']) gwangju.setItem(key, '{}');
  assert.deepEqual(sent, ['argos', 'operation', 'story', 'journal', 'gauge', 'armory', 'argos-gwangju', 'story-gwangju', 'journal-gwangju', 'gauge-gwangju']);
});

test('첫 준비에서 열 파일을 읽고, 실패한 읽기만 다음에 다시 시도한다', () => {
  const read = [];
  const files = appFiles(undefined, (method, file) => {
    assert.equal(method, 'GET');
    read.push(file);
    if (read.length === 1) throw new Error('기기 기록 일시 중단');
    return file === 'argos' ? '{"visits":23}' : null;
  });
  files.prepare();
  assert.equal(read.length, 10);
  assert.equal(files.getItem('lq.armory'), null);
  assert.equal(files.getItem('lq-battle-argos'), '{"visits":23}');
  files.prepare();
  assert.equal(read.length, 11);
  assert.equal(read.at(-1), 'argos');
});

test('정식과 치트 앱은 웹 수집을 쓰지 않는다. 허용한 정식 주소와 수집 설정이 모두 있어야 한다', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url)), calls = [];
  for (const debug of [true, false]) {
    const app = appEdition(root, debug);
    assert.match(app.resolveId('./shared/visit-transport.js', join(root, 'game-map/src/visits.js')), /web\/visits\.js$/);
  }
  assert.equal(visitTransport(), undefined);
  const destination = 'https://stats.example/visits';
  const config = { destination, approved: destination, release: true, enabled: true, post: (...args) => calls.push(args) };
  for (const change of [{ enabled: false }, { release: false }, { approved: '' }, { destination: 'https://untrusted.example' },
    { destination: 'http://stats.example/', approved: 'http://stats.example/' }]) assert.equal(appTransport({ ...config, ...change }), undefined);
  assert.equal(calls.length, 0);
  appTransport(config)({ step: 'open' });
  assert.deepEqual(calls, [[destination, { step: 'open' }]]);
});
