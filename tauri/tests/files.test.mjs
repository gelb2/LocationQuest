import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sheetFiles } from '../../game-map/src/ads/art.js';
import { advertisers } from '../../game-map/src/ads/catalog.js';
import { service, title } from '../../scripts/app-name.mjs';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { adFiles, answers, chosen, differences, gwangjuDirs, place, sources, unnamed } from '../scripts/files.mjs';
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
const texts = answers({ copy: '{"a":1}', edits: editsOf('seoul'), gwangjuEdits: editsOf('gwangju') });

test('서울과 경기도 광주시 지도를 모두 고르고, 빠진 묶음은 구체 오류를 내며, 관계없는 자료와 정식앱의 치트는 뺀다', t => {
  const root = project(t);
  for (const [cheat, folder] of [[false, 'site'], [true, 'site-validation']]) {
    const map = join(root, '.local-data/tauri', folder, 'game-map');
    mkdirSync(join(map, 'extra'), { recursive: true });
    writeFileSync(join(map, 'extra/stray.json'), 'stray');
    writeFileSync(join(map, 'test-only.js'), 'test');
    if (!cheat) writeFileSync(join(map, 'cheat-wall.js'), 'cheat');
    const files = chosen(root, cheat);
    for (const dir of [...gwangjuDirs, 'cities/seoul']) assert.ok(files.has(`game-map/${dir}/one.json`), `${folder} ${dir}`);
    assert.ok(files.has('game-mode/audio/one.json'));
    assert.ok(!files.has('game-map/extra/stray.json') && !files.has('game-map/test-only.js'));
    assert.equal(files.has('game-map/cheat-wall.js'), cheat);
    if (cheat) assert.match(files.get('game-map/index.html'), /site-validation/);
    for (const dir of [...gwangjuDirs, 'cities/seoul']) {
      const target = join(map, dir);
      rmSync(target, { recursive: true, force: true });
      assert.throws(() => chosen(root, cheat), error => error.message.includes('game-map/' + dir));
      mkdirSync(target, { recursive: true });
      writeFileSync(join(target, 'one.json'), (cheat ? 'cheat ' : '') + 'game-map/' + dir);
    }
  }
});

test('실제 지도 폴더에 광주 다섯 폴더와 서울이 있고, 거리 칸 수가 광주 556·서울 762다', () => {
  const own = new URL('../../game-map/public/', import.meta.url);
  for (const dir of [...gwangjuDirs, 'cities/seoul']) assert.ok(existsSync(new URL(dir, own)), dir);
  const gwangju = JSON.parse(readFileSync(new URL('tiles/index.json', own), 'utf8'));
  const seoul = JSON.parse(readFileSync(new URL('cities/seoul/tiles/index.json', own), 'utf8'));
  assert.equal(Object.keys(gwangju.tiles).length, 556);
  assert.equal(Object.keys(seoul.tiles).length, 762);
});

test('광고 파일은 코드가 부르는 것만 모두 넣고, 하나라도 없으면 멈춘다', t => {
  const root = project(t), own = new URL('../../game-map/public/', import.meta.url);
  assert.equal(new Set(adFiles).size, 2 + advertisers.length * 3);
  // 저장소의 실제 파일과 이름이 같다. 광고 코드가 부르는 이름도 모두 들어 있다.
  for (const name of adFiles) assert.ok(existsSync(new URL(name, own)), name);
  for (const name of sheetFiles('')) assert.ok(adFiles.includes(name), name);
  for (const source of ['sky.js', 'ground.js']) {
    const asked = [...readFileSync(new URL('../src/ads/' + source, own), 'utf8').matchAll(/base \+ '(ads\/[^']+)'/g)].map(([, name]) => name);
    assert.ok(asked.length && asked.every(name => adFiles.includes(name)), source);
  }
  for (const [cheat, folder] of [[false, 'site'], [true, 'site-validation']]) {
    const ads = join(root, '.local-data/tauri', folder, 'game-map/ads');
    for (const stray of ['ad.png', 'sass-watch.webp']) writeFileSync(join(ads, stray), '섞인 파일');
    const inside = [...chosen(root, cheat).keys()].filter(name => name.startsWith('game-map/ads/'));
    assert.deepEqual(inside.sort(), adFiles.map(name => 'game-map/' + name).sort());
    for (const lost of ['sass-phone.webp', 'argos-tablet.webp', 'dusk-desktop.webp', 'sky-models.bin']) {
      const text = readFileSync(join(ads, lost));
      rmSync(join(ads, lost));
      assert.throws(() => chosen(root, cheat), error => error.message.includes('game-map/ads/' + lost));
      writeFileSync(join(ads, lost), text);
    }
  }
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
  assert.deepEqual(JSON.parse(texts.get('api/building-edits.json')), editsOf('seoul'));
  assert.deepEqual(JSON.parse(texts.get('api/building-edits-gwangju.json')), editsOf('gwangju'));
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
