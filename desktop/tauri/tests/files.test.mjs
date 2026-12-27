import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { service, title } from '../../../scripts/app-name.mjs';
import { answers, chosen, differences, place, sources, unnamed } from '../scripts/files.mjs';
import { nameSite } from '../scripts/site.mjs';

function project(t) {
  const root = mkdtempSync(join(tmpdir(), 'lq-app-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const cheat of [false, true]) for (const [name, path] of sources(root, cheat)) {
    const file = /\.\w+$/.test(name) ? path : join(path, 'one.json');
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, (cheat ? 'cheat ' : '') + name);
  }
  return root;
}
const texts = answers({ copy: '{"a":1}', edits: { v: 1 } });

test('광주 자료는 고르지 않고 치트판은 치트 빌드에서 읽는다', t => {
  const root = project(t);
  mkdirSync(join(root, '.local-data/tauri/site/game-map/tiles'), { recursive: true });
  writeFileSync(join(root, '.local-data/tauri/site/game-map/tiles/a.json'), 'gwangju');
  for (const folder of ['site', 'site-validation']) {
    const ads = join(root, '.local-data/tauri', folder, 'game-map/ads');
    mkdirSync(ads, { recursive: true });
    writeFileSync(join(ads, 'ad.png'), '광고');
  }
  const files = chosen(root, false);
  for (const cheat of [true, false]) assert.ok(![...chosen(root, cheat).keys()].some(name => name.includes('ads/')));
  assert.ok(files.has('game-map/cities/seoul/one.json') && files.has('game-mode/audio/one.json'));
  assert.ok(![...files.keys()].some(name => name.startsWith('game-map/tiles') || name.includes('cheat')));
  assert.match(chosen(root, true).get('game-map/index.html'), /site-validation/);
});

test('빌드에 없는 파일과 링크를 받지 않는다', t => {
  const root = project(t);
  symlinkSync('/etc/hosts', join(root, '.local-data/tauri/site/game-map/assets/link'));
  assert.throws(() => chosen(root, false), /링크/);
  rmSync(join(root, '.local-data/tauri/site/game-map/assets'), { recursive: true });
  assert.throws(() => chosen(root, false), /웹 빌드에 없는 파일: \.local-data\/tauri\/site\/game-map\/assets/);
});

test('앱의 파일이 바뀌거나 빠지거나 더 있으면 찾는다', t => {
  const root = project(t), out = join(root, 'app'), files = chosen(root, false);
  place(files, texts, out);
  assert.deepEqual(JSON.parse(texts.get('seoul-events/map.json')), { events: [], places: [] });
  const before = differences(files, texts, out);
  assert.deepEqual(before.wrong, []);
  assert.match(before.digest, /^[a-f0-9]{64}$/);
  assert.equal(differences(new Map([...files].reverse()), texts, out).digest, before.digest);
  const updated = new Map(texts).set('api/visitor.json', '{"places":["서울"]}');
  place(files, updated, out);
  const after = differences(files, updated, out);
  assert.notEqual(before.digest, after.digest);
  assert.equal(after.bytes - before.bytes, Buffer.byteLength('"서울"'));
  writeFileSync(join(out, 'game-map/index.html'), 'edited');
  rmSync(join(out, 'icon.svg'));
  writeFileSync(join(out, 'extra.js'), 'x');
  writeFileSync(join(out, 'api/visitor.json'), 'x');
  assert.deepEqual(differences(files, texts, out).wrong.sort(), ['다름 api/visitor.json', '다름 game-map/index.html', '더 있음 extra.js', '빠짐 icon.svg']);
});

test('선택한 폴더 자체가 링크여도 앱에 넣지 않는다', t => {
  const root = project(t);
  const assets = join(root, '.local-data/tauri/site/game-map/assets');
  rmSync(assets, { recursive: true });
  symlinkSync(join(root, '.local-data/tauri/site/game-map/entry'), assets, 'dir');
  assert.throws(() => chosen(root, false), /링크/);
});

test('앱용 빌드의 화면과 이름표에만 앱의 이름을 적고, 웹의 원본은 그대로 둔다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-name-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'site'), map = join(folder, 'game-map'), read = path => readFileSync(join(root, path), 'utf8');
  mkdirSync(join(map, 'assets'), { recursive: true });
  mkdirSync(join(root, 'public'));
  const page = `<title>${service} · 서울 탐색과 ARGOS</title><a class="brand">${service}</a><meta name="${service.toLowerCase()}-prd">`;
  writeFileSync(join(map, 'home.html'), page);
  writeFileSync(join(map, 'assets/boot-1a2b.js'), `document.title=say("${service} · 서울 탐색과 ARGOS")`);
  writeFileSync(join(map, 'assets/other.js'), 'let a=1');
  writeFileSync(join(root, 'public/manifest.webmanifest'), JSON.stringify({ name: service, lang: 'ko' }));
  assert.deepEqual(unnamed(folder).sort(), ['game-map/assets/boot-1a2b.js', 'game-map/home.html']);
  nameSite(root, folder);
  assert.deepEqual(unnamed(folder), []);
  assert.equal(read('site/game-map/home.html'), page.replaceAll(service, title));
  assert.equal(read('site/game-map/assets/boot-1a2b.js'), `document.title=say("${title} · 서울 탐색과 ARGOS")`);
  assert.equal(read('site/game-map/assets/other.js'), 'let a=1');
  assert.deepEqual(JSON.parse(read('site/manifest.webmanifest')), { name: title, lang: 'ko' });
  assert.equal(JSON.parse(read('public/manifest.webmanifest')).name, service);
  // 서버 대신 답하는 글에 남아도 찾고, 지도 자료는 보지 않는다.
  mkdirSync(join(folder, 'api')); mkdirSync(join(map, 'cities'));
  writeFileSync(join(folder, 'api/argos-copy.json'), JSON.stringify([service]));
  writeFileSync(join(map, 'cities/a.json'), JSON.stringify([service]));
  assert.deepEqual(unnamed(folder), ['api/argos-copy.json']);
});
