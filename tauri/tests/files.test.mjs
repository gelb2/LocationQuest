import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { sheetFiles } from '../../game-map/src/ads/art.js';
import { sheetAdvertisers } from '../../game-map/src/ads/catalog.js';
import { packFarPicture, packHanCover } from '../../game-map/tools/pack-pictures.mjs';
import { service, title } from '../../scripts/app-name.mjs';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { adFiles, answers, chosen, chosenForMode, differences, gwangjuDirs, place, recordModeIntegrity, sources, standaloneSiteDirectory, unnamed } from '../scripts/files.mjs';
import { nameSite, siteMode } from '../scripts/site.mjs';
import { brandMode, modeAnswers, stageMode } from '../scripts/stage.mjs';

function project(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'lq-app-')));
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
  assert.equal(new Set(adFiles).size, 4 + sheetAdvertisers.length * 3);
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
    for (const lost of ['sass-phone.webp', 'argos-ci.webp', 'dusk-desktop.webp', 'sky-models.bin']) {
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
  assert.equal(texts.has('seoul-events/map.json'), false, '방문자 응답이 공개 지도 파일을 덮지 않는다');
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
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'lq-name-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'site'), map = join(folder, 'game-map'), read = path => readFileSync(join(root, path), 'utf8');
  mkdirSync(join(map, 'assets'), { recursive: true });
  mkdirSync(join(root, 'public'));
  const page = `<title>${service} · 서울 탐색과 ARGOS</title><a class="brand">${service}</a><meta name="${service.toLowerCase()}-prd">`;
  writeFileSync(join(map, 'home.html'), page);
  writeFileSync(join(map, 'assets/boot-1a2b.js'), `document.title=say("${service} · 서울 탐색과 ARGOS")`);
  writeFileSync(join(map, 'assets/reader.mjs'), `export const name = "${service}";`);
  writeFileSync(join(map, 'assets/other.js'), 'let a=1');
  writeFileSync(join(root, 'public/manifest.webmanifest'), JSON.stringify({ name: service, lang: 'ko' }));
  assert.deepEqual(unnamed(folder).sort(), ['game-map/assets/boot-1a2b.js', 'game-map/assets/reader.mjs', 'game-map/home.html']);
  nameSite(root, folder);
  assert.deepEqual(unnamed(folder), []);
  assert.equal(read('site/game-map/home.html'), page.replaceAll(service, title));
  assert.equal(read('site/game-map/assets/boot-1a2b.js'), `document.title=say("${title} · 서울 탐색과 ARGOS")`);
  assert.equal(read('site/game-map/assets/reader.mjs'), `export const name = "${title}";`);
  assert.equal(read('site/game-map/assets/other.js'), 'let a=1');
  assert.deepEqual(JSON.parse(read('site/manifest.webmanifest')), { name: title, lang: 'ko' });
  assert.equal(JSON.parse(read('public/manifest.webmanifest')).name, service);
  // 서버 대신 답하는 글에 남아도 찾고, 지도 자료는 보지 않는다.
  mkdirSync(join(folder, 'api')); mkdirSync(join(map, 'cities'));
  mkdirSync(join(folder, 'seoul-events'));
  writeFileSync(join(folder, 'api/argos-copy.json'), JSON.stringify([service]));
  writeFileSync(join(folder, 'seoul-events/map.json'), JSON.stringify([service]));
  writeFileSync(join(map, 'cities/a.json'), JSON.stringify([service]));
  assert.deepEqual(unnamed(folder).sort(), ['api/argos-copy.json', 'seoul-events/map.json']);
});

function standaloneProject(t) {
  const root = project(t), built = standaloneSiteDirectory(root);
  const write = (name, text = name) => {
    const path = join(built, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
  };
  const manifest = (mode, files) => write(`game-map/${mode}-files.json`, JSON.stringify(files));
  const shared = ['assets/common.js', 'assets/common.css'];
  const home = [...shared, 'assets/home-main.js', 'assets/flyover.js'];
  const explore = [...shared, 'assets/explore-main.js', 'assets/dynamic.js', 'assets/atlas-worker.js', 'assets/reader.mjs'];
  const battle = [...shared, 'assets/battle-main.js', 'assets/breach-late.js', 'assets/battle-style.css', 'battle-prefetch.json'];
  for (const name of new Set([...home, ...explore, ...battle])) {
    write('game-map/' + name, /common\.js$|\.mjs$/.test(name) ? `const title = '${service}';` : name);
  }
  for (const mode of ['home', 'explore', 'battle']) {
    write(`game-map/${mode}.html`, `<title>${service}</title><script type="module" src="/game-map/assets/${mode}-main.js"></script><link rel="stylesheet" href="/game-map/assets/common.css">`);
  }
  manifest('home', home);
  manifest('tourism', explore);
  manifest('battle', battle);
  write('game-map/battle-prefetch.json', '["assets/battle-main.js","assets/battle-style.css"]');
  write('manifest.webmanifest', JSON.stringify({ name: service }));
  writeFileSync(join(root, 'public/source-reader/reader.css'), 'dialog {}');
  for (const dir of [...gwangjuDirs, 'cities/seoul', 'assets/surfaces', 'assets/facades']) write(`game-map/${dir}/index.json`);
  for (const name of [...adFiles, 'assets/footbridge.glb', 'index.html', 'entry/seoul.webp', 'entry/seoul-mobile.webp', 'entry/seoul-phone.webp', 'assets/unlisted.js', 'cheat-wall.js']) write(`game-map/${name}`);
  write('game-mode/audio/ost/track.m4a');
  recordModeIntegrity(built);
  return { root, built, write, manifest, home, explore, battle };
}

test('standalone staging uses the selected graph and produces byte-exact, independently branded outputs', t => {
  const { root, built } = standaloneProject(t);
  for (const [mode, appTitle, other] of [['explore', 'Seoul Atlas', 'battle'], ['battle', 'Seoul Breach Dev', 'explore'], ['explore', 'Seoul Atlas Dev', 'battle']]) {
    const out = join(root, appTitle), files = chosenForMode(root, mode);
    assert.deepEqual([...files.keys()].filter(name => name.endsWith('.html')), ['game-map/home.html', `game-map/${mode}.html`]);
    for (const absent of [`game-map/assets/${other}-main.js`, 'game-map/index.html', 'game-map/assets/unlisted.js', 'game-map/cheat-wall.js']) assert.equal(files.has(absent), false);
    for (const name of ['seoul', 'seoul-mobile', 'seoul-phone']) assert.ok(files.has(`game-map/entry/${name}.webp`));
    assert.ok(files.has('game-map/home-files.json') && files.has('game-map/assets/flyover.js'));
    assert.equal(files.has('game-map/assets/dynamic.js'), mode === 'explore');
    assert.equal(files.has('game-map/assets/atlas-worker.js'), mode === 'explore');
    assert.equal(files.has('source-reader/reader.css'), mode === 'explore');
    assert.equal(files.has('game-map/assets/battle-style.css'), mode === 'battle');
    assert.equal(files.has('game-mode/audio/ost/track.m4a'), mode === 'battle');
    const texts = modeAnswers(mode, { copy: '{}', edits: {}, gwangjuEdits: {} });
    assert.equal(texts.has('api/argos-copy.json'), mode === 'battle');
    assert.ok(texts.has('api/building-edits.json') && texts.has('api/building-edits-gwangju.json') && texts.has('api/visitor.json'));
    brandMode(files, texts, appTitle);
    place(files, texts, out);
    assert.deepEqual(differences(files, texts, out).wrong, []);
    assert.deepEqual(unnamed(out), []);
    assert.equal(JSON.parse(readFileSync(join(out, 'manifest.webmanifest'))).name, appTitle);
    assert.match(readFileSync(join(out, 'game-map/assets/common.js'), 'utf8'), new RegExp(appTitle));
    assert.match(readFileSync(join(out, 'game-map/home.html'), 'utf8'), new RegExp(appTitle));
    if (mode === 'explore') assert.match(readFileSync(join(out, 'game-map/assets/reader.mjs'), 'utf8'), new RegExp(appTitle));
    assert.match(readFileSync(join(built, 'game-map/assets/common.js'), 'utf8'), new RegExp(service));
    writeFileSync(join(out, 'surplus.js'), 'extra');
    assert.deepEqual(differences(files, texts, out).wrong, ['더 있음 surplus.js']);
  }
});

test('standalone selection rejects missing dependencies, path escapes, public scripts and symlinks', t => {
  const { root, built, explore, manifest, write } = standaloneProject(t);
  const select = () => chosenForMode(root, 'explore');
  for (const path of ['../game-mode/entry.js', '/assets/absolute.js', 'assets/../home.html', 'assets/%2e%2e/entry.js', 'assets//a.js', 'assets\\a.js']) {
    manifest('tourism', [...explore, path]);
    assert.throws(() => recordModeIntegrity(built), /Unsafe bundle path/u, path);
  }
  manifest('tourism', explore.filter(name => !name.endsWith('common.css')));
  assert.throws(() => recordModeIntegrity(built), /Entry dependencies/u);
  manifest('tourism', [...explore, 'assets/missing.js']);
  assert.throws(() => recordModeIntegrity(built), /Missing bundle input: .*missing\.js/u);
  manifest('tourism', explore);
  write('game-map/cities/seoul/surplus.css');
  assert.throws(select, /Unexpected public asset/u);
  rmSync(join(built, 'game-map/cities/seoul/surplus.css'));
  const dynamic = join(built, 'game-map/assets/dynamic.js');
  rmSync(dynamic);
  symlinkSync('common.js', dynamic);
  assert.throws(select, /Symlink in bundle input/u);
  rmSync(dynamic);
  write('game-map/assets/dynamic.js', 'assets/dynamic.js');
  const map = join(built, 'game-map');
  rmSync(join(map, 'tiles'), { recursive: true });
  symlinkSync('data', join(map, 'tiles'));
  assert.throws(select, /Symlink in bundle input/u);
});

test('both modes accept the actual packed Han and far-ground artifacts', async t => {
  const { root, built } = standaloneProject(t);
  const seoul = join(built, 'game-map/cities/seoul'), far = join(seoul, 'far');
  const publicFar = new URL('../../game-map/public/cities/seoul/far/', import.meta.url);
  const ground = JSON.parse(readFileSync(new URL('ground.json', publicFar)));
  mkdirSync(far);
  for (const name of ['han.webp', 'ground.json', ground.picture.file]) copyFileSync(new URL(name, publicFar), join(far, name));
  await packHanCover(seoul);
  await packFarPicture(seoul);
  const packed = JSON.parse(readFileSync(join(far, 'ground.json'))).picture;
  for (const mode of ['explore', 'battle']) {
    const files = chosenForMode(root, mode);
    const cover = files.get('game-map/cities/seoul/far/han.r11.gz');
    assert.equal(cover, join(far, 'han.r11.gz'));
    assert.ok(gunzipSync(readFileSync(cover)).length > 8);
    for (const name of [packed.phone, packed.tablet]) assert.equal(files.get('game-map/cities/seoul/far/' + name), join(far, name));
  }
});

test('cached graphs reject cross-mode manifest entries and changed bytes while allowing shared chunks', t => {
  const { root, built, write, manifest, home, explore, battle } = standaloneProject(t);
  const selected = mode => chosenForMode(root, mode);
  assert.equal(selected('explore').get('game-map/assets/common.js'), selected('battle').get('game-map/assets/common.js'));
  for (const part of ['battle', 'explore']) {
    manifest('home', [...home, `assets/${part}-main.js`]);
    for (const mode of ['explore', 'battle']) assert.throws(() => selected(mode), /Bundle manifest SHA-256 mismatch: .*home-files\.json/u);
    assert.throws(() => recordModeIntegrity(built), /Forbidden bundle dependencies in .*home-files\.json/u);
  }
  manifest('home', home);
  manifest('tourism', [...explore, 'assets/breach-late.js']);
  assert.throws(() => selected('explore'), /Bundle manifest SHA-256 mismatch: .*tourism-files\.json/u);
  selected('battle');
  manifest('tourism', explore);
  manifest('battle', [...battle, 'assets/atlas-worker.js']);
  assert.throws(() => selected('battle'), /Bundle manifest SHA-256 mismatch: .*battle-files\.json/u);
  manifest('battle', battle);
  copyFileSync(join(built, 'game-map/assets/breach-late.js'), join(built, 'game-map/assets/dynamic.js'));
  assert.throws(() => selected('explore'), /Bundle file SHA-256 mismatch: game-map\/assets\/dynamic\.js/u);
  write('game-map/battle.html', '<script type="module" src="/game-map/assets/battle-main.js"></script>');
  assert.throws(() => selected('battle'), /Bundle file SHA-256 mismatch: game-map\/battle\.html/u);
  write('game-map/assets/flyover.js', 'changed');
  for (const mode of ['explore', 'battle']) assert.throws(() => selected(mode), /Bundle file SHA-256 mismatch: game-map\/assets\/flyover\.js/u);
});

test('staging rejects cache overlap and output aliases before removing or creating files', t => {
  const { root, built } = standaloneProject(t);
  const cacheFile = join(built, 'game-map/assets/common.js'), original = readFileSync(cacheFile);
  const alias = join(root, 'alias');
  symlinkSync(dirname(built), alias, 'dir');
  for (const destination of [built, dirname(built), join(built, 'future')]) {
    assert.throws(() => place(new Map(), new Map(), destination, [built]), /overlaps the shared web cache/u);
  }
  for (const tail of ['site-standalone', 'site-standalone/future']) {
    const destination = join(alias, tail);
    assert.throws(() => place(new Map(), new Map([['extra.txt', 'changed']]), destination, [built]), /Symlink in build path/u);
    assert.throws(() => stageMode({ web: destination, mode: 'explore', appTitle: 'Seoul Atlas' }), /Symlink in build path/u);
  }
  const out = join(root, 'app');
  mkdirSync(out);
  const kept = join(out, 'kept.txt');
  writeFileSync(kept, 'keep');
  const source = join(alias, 'site-standalone/game-map/assets/common.js');
  assert.throws(() => place(new Map([['common.js', source]]), new Map(), out), /Symlink in build path/u);
  assert.equal(readFileSync(kept, 'utf8'), 'keep');
  assert.deepEqual(readFileSync(cacheFile), original);
  assert.equal(existsSync(join(built, 'future')), false);
});

test('a linked cache parent or Vite output directory stops before cache invalidation and build', t => {
  const { root, built, write } = standaloneProject(t);
  const build = () => siteMode(root, join(root, 'tauri'), false, () => assert.fail('started a build step'));
  write('inputs.json', 'keep');
  const map = join(built, 'game-map'), savedMap = join(built, 'saved-map');
  renameSync(map, savedMap);
  symlinkSync(savedMap, map, 'dir');
  assert.throws(build, /Symlink in build path: .*game-map/u);
  assert.equal(readFileSync(join(built, 'inputs.json'), 'utf8'), 'keep');
  rmSync(map);
  renameSync(savedMap, map);
  const parent = dirname(built), savedParent = join(root, 'saved-cache');
  renameSync(parent, savedParent);
  symlinkSync(savedParent, parent, 'dir');
  assert.throws(build, /Symlink in build path: .*tauri/u);
  assert.throws(() => chosenForMode(root, 'explore'), /Symlink in build path: .*tauri/u);
  assert.equal(readFileSync(join(built, 'inputs.json'), 'utf8'), 'keep');
});
