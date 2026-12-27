import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { desktopEdition } from '../scripts/edition.mjs';
import { desktopFiles } from '../web/files.js';
import { turnCity, skyAdsEnabled, youtubeItems, youtubePanel } from '../web/offline.js';

function fixture(t, debug) {
  const root = mkdtempSync(join(tmpdir(), 'lq-edition-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = desktopEdition(root, debug);
  const map = join(root, 'game-map/src'), ui = join(root, 'game-mode/src/ui');
  const plan = join(map, 'battle/operation.js'), tracks = join(ui, 'music-tracks.json');
  const sources = [join(map, 'ads/enabled.js'), join(map, 'boot-city.js'),
    ...['youtube-panel.js', 'youtube-link.mjs', 'youtube-account.mjs'].map(name => join(ui, name)),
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
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const ui = join(root, 'game-mode/src/ui'), map = join(root, 'game-map/src');
  const desktop = desktopEdition(root, false), cheat = desktopEdition(root, true);
  const tracks = JSON.parse(desktop.load(join(ui, 'music-tracks.json')));
  assert.ok(tracks.length && tracks.every(item => item.audio && !item.videoId));
  const battle = join(map, 'battle/index.js');
  assert.match(desktop.resolveId('../shared/storage.js', battle), /records\.js$/);
  assert.equal(cheat.resolveId('../shared/storage.js', battle), undefined);
  const plan = join(map, 'battle/operation.js');
  assert.match(desktop.resolveId('./argos-run.js', plan), /route\.js$/);
  assert.match(desktop.resolveId('./operation-plan.js', plan), /route\.js$/);
  assert.equal(desktop.resolveId('./argos-run.js', battle), undefined);
  assert.equal(cheat.resolveId('./operation-plan.js', plan), undefined);
  assert.match(desktop.resolveId('./youtube-account.mjs', join(ui, 'music-player.js')), /offline\.js$/);
  assert.equal(desktop.resolveId('./scene.js', battle), undefined);
  assert.deepEqual(youtubeItems(), []);
  assert.equal(skyAdsEnabled({ id: 'seoul', ads: true }, new URLSearchParams('ads=1')), false);
});

test('광주 선택과 영상 주소만 빼고 서울, 전투와 기기 파일 선택을 남긴다', () => {
  const removed = [], nodes = [], description = {
    childNodes: nodes, removeAttribute() {}, replaceChildren() { nodes.length = 0; },
    ownerDocument: { createElement: () => ({ dataset: {} }) }, append: node => nodes.push(node),
  };
  const choices = {
    closest: () => ({ querySelector: () => description }),
    querySelector: name => ({ remove: () => removed.push(name) }),
    querySelectorAll: () => [{ textContent: '서울 탐색', dataset: { say: '서울 탐색' } }, { textContent: 'ARGOS 투입', dataset: { say: 'ARGOS 투입' } }],
  };
  turnCity(choices);
  youtubePanel({ adding: choices });
  assert.deepEqual(removed, ['.boot-turn', 'a[href*="city=gwangju"]', '.music-add-video', '.music-address']);
  assert.equal(nodes.map(node => node.textContent ?? node).join(''), '서울 탐색 · ARGOS 투입');
  assert.deepEqual(nodes.filter(node => node.dataset).map(node => node.dataset.say), ['서울 탐색', 'ARGOS 투입']);
});

test('진행과 무장고를 설정에서 나눠 저장하며 쓰기 실패를 저장 완료로 처리하지 않는다', () => {
  const sent = [], settings = new Map(), storage = new Map([['argos', '{"count":2}']]);
  const local = { getItem: key => settings.get(key), setItem: (key, value) => settings.set(key, value) };
  const files = desktopFiles(local, (method, file, body) => {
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
  const files = desktopFiles(undefined, (_, file) => sent.push(file));
  for (const key of ['lq-battle-argos', 'lq:argos-operation', 'lq:argos', 'lq:argos-journal', 'lq:breach', 'lq.armory']) {
    files.setItem(key, '{}');
  }
  assert.deepEqual(sent, ['argos', 'operation', 'story', 'journal', 'gauge', 'armory']);
});

test('첫 준비에서 여섯 파일을 읽고, 실패한 읽기만 다음에 다시 시도한다', () => {
  const read = [];
  const files = desktopFiles(undefined, (method, file) => {
    assert.equal(method, 'GET');
    read.push(file);
    if (read.length === 1) throw new Error('기기 기록 일시 중단');
    return file === 'argos' ? '{"visits":23}' : null;
  });
  files.prepare();
  assert.equal(read.length, 6);
  assert.equal(files.getItem('lq.armory'), null);
  assert.equal(files.getItem('lq-battle-argos'), '{"visits":23}');
  files.prepare();
  assert.equal(read.length, 7);
  assert.equal(read.at(-1), 'argos');
});
