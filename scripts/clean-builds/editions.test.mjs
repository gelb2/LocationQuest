// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 치트, 테스트, 정식을 가르는 시험. 임시 폴더에 실제 빌드와 같은 모양을 만들어 찾고 정하기만 한다. 빌드를 지우는 코드는 부르지 않는다.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { choose } from './choose.mjs';
import { find } from './find.mjs';
import { ownId } from './places.mjs';

const now = Date.now(), own = 'studio.sass.argos.seoulbreach', former = 'com.gelb2.locationquest';
const write = (path, text = 'x') => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const aged = (path, hours) => { const at = new Date(now - hours * 3600e3); utimesSync(path, at, at); };
/** 그레이들이 apk 옆에 적는 파일. */
const card = (path, id = own, name = basename(path)) => write(join(dirname(path), 'output-metadata.json'), JSON.stringify({ applicationId: id, elements: [{ outputFile: name }] }));

function stage(t) {
  const tree = realpathSync(mkdtempSync(join(tmpdir(), 'lq-editions-')));
  t.after(() => rmSync(tree, { recursive: true, force: true }));
  const data = join(tree, '.local-data');
  const web = (at, hours, { cheat = false, entry = 'index.html' } = {}) => {
    const path = join(data, at), page = join(path, 'game-map', entry);
    write(page); write(join(path, 'game-map/assets/main.js'));
    if (cheat) write(join(path, 'game-map/cheat-wall.js'));
    aged(page, hours);
    return path;
  };
  /** pack.mjs 가 만드는 묶음. 치트 표식은 판의 표에만 주소로 적힌다. */
  const fill = (path, cheat) => {
    write(join(path, 'files/0123.js')); write(join(path, 'builds.json'), '["y70"]');
    write(join(path, 'builds/y70.json'), JSON.stringify({ '/game-map/index.html': '0123.js', ...cheat && { '/game-map/cheat-wall.js': '0123.js' } }));
  };
  const pack = (at, hours, { cheat = true } = {}) => { const path = join(data, at); fill(path, cheat); aged(join(path, 'builds.json'), hours); return path; };
  /** `inner` 는 앱에 담긴 것: pack, cheat(치트 웹), plain(정식 웹), none. `signed` 면 서명이 있다. */
  const app = (at, hours, { id = own, program = 'SeoulBreach', platform = 'iPhoneOS', inner = 'plain', entry = 'index.html', at: place = 'assets/web', body = 'x', signed = false } = {}) => {
    const path = join(data, at), mac = platform === 'MacOSX', base = mac ? join(path, 'Contents') : path, files = join(base, mac ? 'Resources/web' : place);
    write(join(base, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>${program}</string>${platform ? `<key>CFBundleSupportedPlatforms</key><array><string>${platform}</string></array>` : ''}</dict></plist>`);
    if (signed) write(join(base, '_CodeSignature/CodeResources'));
    if (inner === 'pack') fill(files, false); else if (inner !== 'none') write(join(files, 'game-map', inner === 'cheat' ? 'cheat-wall.js' : entry));
    if (!program.includes('/')) { const main = join(base, mac ? 'MacOS' : '.', program); write(main, body); aged(main, hours); }
    return path;
  };
  return { tree, data, web, pack, app };
}
function look(tree) {
  const { builds, notes } = find({ trees: [tree] }), verdicts = choose(builds);
  return {
    of: path => builds.find(build => build.path === path),
    said: path => verdicts.find(({ build }) => build.path === path)?.verdict,
    note: path => notes.find(each => each.path === path)?.why,
  };
}

test('standalone editions keep their newest staged, simulator and device artifacts independently', t => {
  const { tree, web, app } = stage(t);
  const newest = [], older = [], broken = [];
  for (const product of ['atlas', 'breach']) for (const channel of ['dev', 'prod']) {
    const path = `ios/variants/${product}/${channel}/`;
    const id = `studio.sass.argos.seoul${product}` + (channel === 'dev' ? '.dev' : '');
    const entry = product === 'atlas' ? 'explore.html' : 'battle.html';
    const program = product === 'atlas' ? 'SeoulAtlas' : 'SeoulBreach';
    assert.equal(ownId(id), id);
    newest.push([web(path + 'assets/web', 3, { entry }), id, 'web']);
    newest.push([app(path + `derived/Build/Products/Release-iphoneos/${program}.app`, 3, { id, entry, program, signed: true }), id, 'iphone']);
    newest.push([app(path + products('simulator') + program + '.app', 3, { id, entry, program, platform: 'iPhoneSimulator' }), id, 'simulator']);
    older.push(app(path + products('device') + program + '.app', 9, { id, entry, program, signed: true }));
    broken.push(app(path + products('unsigned') + 'Wrong.app', 2, { id, program }));
  }
  assert.equal(ownId('studio.sass.argos.seoulatlas.dev.other'), undefined);
  const seen = look(tree);
  for (const [path, id, platform] of newest) assert.deepEqual([seen.said(path), seen.of(path)?.id, seen.of(path)?.platform], ['남김', id, platform], path);
  for (const path of older) assert.equal(seen.said(path), '지움', path);
  for (const path of broken) assert.match(seen.note(path) ?? '', /진입 문서/u);
});
const products = kind => `derived-${kind}/Build/Products/Release-${kind === 'simulator' ? 'iphonesimulator' : 'iphoneos'}/`;

test('시험판의 작업 폴더에서 앱과 묶음만 찾고, 서명한 기기용, 서명 없는 것, 맥에서 켤 것, 시뮬레이터용을 따로 남긴다', t => {
  const { tree, data, pack, app } = stage(t), cheat = { id: own + '.validation', program: 'SBCheat', inner: 'pack' }, signed = { ...cheat, signed: true };
  const device = app('ios/trial/' + products('device') + 'SBCheat.app', 7, signed), unsigned = app('ios/trial/' + products('unsigned') + 'SBCheat.app', 5, cheat);
  const onMac = app('ios/trial/' + products('mac') + 'SBCheat.app', 3, signed), simulator = app('ios/trial/' + products('simulator') + 'SBCheat.app', 9, { ...cheat, platform: 'iPhoneSimulator' });
  // 앞선 것은 서명이 같은 것끼리만 견준다. 폴더의 이름이 unsigned 여도 서명이 있으면 기기용이다.
  const older = app('ios/' + products('unsigned') + 'SBCheat.app', 8, signed);
  // 옮긴 사본은 파일의 시각이 더 새로워도 최신이 아니다.
  const before = app('ios/trial-astra-before/' + products('device') + 'SBCheat.app', 2, signed);
  const latest = pack('ios/trial/assets/web', 4), old = pack('ios/web', 6), moved = pack('ios/web-old1228', 2), earlier = pack('ios/trial-astra-before/assets/web', 2);
  for (const name of ['main.mm', 'rust/iphoneos/libapp.a', 'SBCheat.xcodeproj/project.pbxproj', 'build-device.log']) write(join(data, 'ios/trial', name));
  const seen = look(tree);
  for (const path of [device, unsigned, onMac, simulator, latest]) assert.equal(seen.said(path), '남김', path);
  for (const path of [older, before, old, moved, earlier]) assert.equal(seen.said(path), '지움', path);
  assert.deepEqual([device, unsigned, onMac, simulator].map(path => seen.of(path).platform), ['iphone', 'unsigned', 'ipadOnMac', 'simulator']);
  assert.equal(find({ trees: [tree] }).builds.length, 10);
});

test('맥 회차에 복사해 둔 치트 앱은 원본이 있으면 지우고, 원본이 없으면 최신 하나를 남긴다. 보관용 묶음은 찾지 않는다', t => {
  const { tree, app } = stage(t), cheat = { platform: 'MacOSX', id: own + '.validation', inner: 'cheat' }, name = 'ARGOS Seoul Breach Validation.app';
  const old = app('mac/apps/y70/' + name, 5, cheat), copy = app('mac/apps/h5/' + name, 2, cheat), plain = app('mac/apps/plain/' + name, 1, { ...cheat, inner: 'plain' });
  const archive = app('ios/app/SeoulBreach.xcarchive/Products/Applications/SeoulBreach.app', 9);
  assert.deepEqual([old, copy].map(path => look(tree).said(path)), ['지움', '남김']);
  const built = app('tauri/target/release/bundle/macos/' + name, 3, cheat), seen = look(tree);
  assert.deepEqual([old, copy, built].map(path => seen.said(path)), ['지움', '지움', '남김']);
  assert.equal(seen.of(plain), undefined);
  assert.match(seen.note(plain), /치트 표식이 없음/);
  assert.equal(seen.of(archive) ?? seen.note(archive), undefined);
});

test('옮겨 둔 웹 빌드는 정확한 이름만 찾는다', t => {
  const { tree, web } = stage(t), cheat = { cheat: true };
  const latest = web('cheat-build', 3, cheat), moved = web('cheat-build-old1228', 2, cheat), named = web('cheat-6ecaa3628', 9, cheat);
  const strangers = ['cheat-build-old1229', 'cheat-6ecaa3629', 'cheat-6ecaa3628-notes', 'cheat-originals'].map(name => web(name, 20, cheat)), seen = look(tree);
  assert.deepEqual([latest, moved, named].map(path => seen.said(path)), ['남김', '지움', '지움']);
  for (const path of strangers) assert.equal(seen.of(path) ?? seen.note(path), undefined, path);
});

test('이름을 적은 치트 사본 일곱은 원본이 있으면 새로워도 지우고, 견주는 중인 d11은 찾지 않는다', t => {
  const { tree, web } = stage(t), cheat = { cheat: true }, latest = web('cheat-build', 9, cheat);
  const copies = ['cheat-7e04514ad', 'astra-backup-1228', ...['a0', 'd2', 'd5', 'd8', 'd9'].map(name => 'phone/web-' + name)].map(name => web(name, 2, cheat));
  const strangers = ['phone/web-d11', 'phone/web-d1', 'phone/web-d22', 'astra-backup-1229'].map(name => web(name, 20, cheat)), seen = look(tree);
  assert.equal(seen.said(latest), '남김');
  for (const path of copies) assert.deepEqual([seen.of(path)?.edition, seen.said(path)], ['치트', '지움'], path);
  for (const path of strangers) assert.equal(seen.of(path) ?? seen.note(path), undefined, path);
});

test('표에 적힌 파일이 끊긴 묶음은 더 새로워도 온전한 묶음을 밀어내지 못한다', t => {
  const cuts = {
    '표에 적힌 파일이 없음': path => rmSync(join(path, 'files/0123.js')),
    '파일 폴더가 없음': path => rmSync(join(path, 'files'), { recursive: true }),
    '판의 표가 없음': path => rmSync(join(path, 'builds/y70.json')),
    '첫 화면이 없음': path => writeFileSync(join(path, 'builds/y70.json'), '{}'),
    '묶음 밖을 가리킴': path => writeFileSync(join(path, 'builds/y70.json'), '{"/game-map/index.html":"../builds.json"}'),
    '파일이 링크임': path => { rmSync(join(path, 'files/0123.js')); symlinkSync('../builds.json', join(path, 'files/0123.js')); },
  };
  for (const [name, cut] of Object.entries(cuts)) {
    const { tree, pack } = stage(t), good = pack('ios/web', 9), torn = pack('ios/trial/assets/web', 2);
    cut(torn);
    const seen = look(tree);
    assert.equal(seen.said(good), '남김', name);
    assert.equal(seen.of(torn), undefined, name);
    assert.match(seen.note(torn) ?? '', /묶음/, name);
  }
  // 끊긴 묶음을 담은 앱도 같다.
  const { tree, app } = stage(t), cheat = { id: own + '.validation', program: 'SBCheat', inner: 'pack' };
  const good = app('ios/trial/' + products('device') + 'SBCheat.app', 9, cheat), torn = app('ios/trial/' + products('unsigned') + 'SBCheat.app', 2, cheat);
  rmSync(join(torn, 'assets/web/files/0123.js'));
  const seen = look(tree);
  assert.equal(seen.said(good), '남김');
  assert.match(seen.note(torn) ?? '', /온전하지 않은 앱/);
});

test('누구의 것인지 확인하지 못한 안드로이드 파일은 자리를 차지하지도 지워지지도 않는다', t => {
  const { tree } = stage(t), at = name => join(tree, 'android/app/build/outputs', name), put = (name, hours) => { const path = at(name); write(path); aged(path, hours); return path; };
  const mine = put('apk/release/app-release.apk', 9); card(mine);
  const beside = put('apk/release/other.apk', 2), bare = put('apk/plain/app-release.apk', 2), bundle = put('bundle/release/app-release.aab', 2);
  const foreign = put('apk/foreign/app-release.apk', 2), foreignBundle = put('bundle/foreign/app-release.aab', 2);
  card(foreign, 'com.sokol.heavymach'); card(foreignBundle, 'com.sokol.heavymach');
  const torn = put('apk/torn/app-release.apk', 2); write(join(dirname(torn), 'output-metadata.json'), '{');
  const pointed = put('apk/pointed/app-release.apk', 2); symlinkSync('../release/output-metadata.json', join(dirname(pointed), 'output-metadata.json'));
  const seen = look(tree);
  assert.equal(seen.said(mine), '남김');
  for (const path of [beside, bare, bundle, foreign, foreignBundle, torn, pointed]) { assert.equal(seen.of(path), undefined, path); assert.match(seen.note(path) ?? '', /건드리지 않음/, path); }
});

test('치트, 테스트, 정식은 서로를 밀어내지 않는다', t => {
  const { tree, data, web, pack, app } = stage(t), mac = 'tauri/target/release/bundle/macos/', id = own + '.validation';
  const expected = [
    [web('dist/plain', 9), '정식'], [web('dist/cheat', 3, { cheat: true }), '치트'],
    [pack('ios/web', 9), '치트'], [pack('ios/trial/assets/web', 3, { cheat: false }), '테스트'],
    [app(mac + 'ARGOS Seoul Breach.app', 9, { platform: 'MacOSX' }), '정식'],
    [app(mac + 'ARGOS Seoul Breach Validation.app', 5, { platform: 'MacOSX', id, inner: 'cheat' }), '치트'],
    [app(mac + 'ARGOS Seoul Breach Measure.app', 3, { platform: 'MacOSX', id }), '테스트'],
    [app('ios/app/' + products('device') + 'SeoulBreach.app', 9), '정식'],
    // 앞 이름의 시험판은 묶음에 표식이 없어도 실행 파일의 이름으로 안다.
    [app('ios/' + products('device') + 'LQCheat.app', 5, { id: former + '.validation', program: 'LQCheat', inner: 'pack', at: 'web' }), '치트'],
    [app('ios/xcode/a/Build/Products/Release-iphoneos/Trial.app', 3, { id, program: 'Trial' }), '테스트'],
  ];
  for (const [name, edition] of [['ARGOS Seoul Breach', '정식'], ['ARGOS Seoul Breach Validation', '치트'], ['LocationQuest Measure', '테스트']]) {
    const path = join(data, 'tauri/target/release/bundle/nsis', name + '_1.0.73_x64-setup.exe');
    write(path); expected.push([path, edition]);
  }
  for (const [name, edition] of [['release/app-release.apk', '정식'], ['debug/app-debug.apk', '테스트'], ['cheat/app-cheat.apk', '치트']]) {
    const path = join(tree, 'android/app/build/outputs/apk', name);
    write(path); card(path); expected.push([path, edition]);
  }
  const seen = look(tree);
  for (const [path, edition] of expected) assert.deepEqual([seen.of(path)?.edition, seen.said(path)], [edition, '남김'], path);
});

test('빈 파일이나 우연히 생긴 파일은 온전한 빌드를 밀어내지 못한다', t => {
  const { tree, data, web, pack, app } = stage(t);
  const whole = web('dist/whole', 9), empty = web('dist/empty', 2), alone = join(data, 'dist/alone');
  writeFileSync(join(empty, 'game-map/index.html'), ''); write(join(alone, 'game-map/index.html'));
  const good = app('ios/app/' + products('device') + 'SeoulBreach.app', 9), blank = app('ios/app/' + products('unsigned') + 'SeoulBreach.app', 2, { body: '' });
  const bare = app('ios/app/' + products('mac') + 'SeoulBreach.app', 2, { inner: 'none' });
  const packed = pack('ios/trial/assets/web', 9, { cheat: false }), nothing = join(data, 'ios/web');
  write(join(nothing, 'builds.json'), '[]');
  const seen = look(tree);
  for (const path of [whole, good, packed, nothing]) assert.equal(seen.said(path), '남김', path);
  for (const path of [empty, blank]) assert.equal(seen.said(path), '지움', path);
  assert.match(seen.note(alone), /스크립트가 없는/);
  assert.match(seen.note(bare), /웹 파일이 없는/);
});

test('경로를 벗어난 이름, 링크, 모르는 앱은 건드리지 않는다', t => {
  const { tree, data, web, pack, app } = stage(t), at = name => `ios/xcode/${name}/Build/Products/Release-iphoneos/A.app`, passed = [];
  const pass = (path, why) => passed.push([path, why]);
  app(at('latest'), 1);
  for (const [i, program] of ['../../밖', '/bin/ls', '..'].entries()) {
    const path = join(data, at('escape' + i));
    app(at('escape' + i), 9, { program: 'game' });
    write(join(path, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${own}</string><key>CFBundleExecutable</key><string>${program}</string><key>CFBundleSupportedPlatforms</key><array><string>iPhoneOS</string></array></dict></plist>`);
    pass(path, /이름이 이상한/);
  }
  const program = app(at('program'), 9); renameSync(join(program, 'SeoulBreach'), join(program, 'real')); symlinkSync('real', join(program, 'SeoulBreach')); pass(program, /링크임/);
  const files = app(at('files'), 9); renameSync(join(files, 'assets'), join(data, 'kept-assets')); symlinkSync(join(data, 'kept-assets'), join(files, 'assets')); pass(files, /웹 파일이 링크/);
  pass(app(at('other'), 9, { id: 'com.sokol.heavymach' }), /이 저장소의 앱이 아님/);
  pass(app(at('unknown'), 9, { id: own + '.widget' }), /이 저장소의 앱이 아님/);
  pass(app(at('platform'), 9, { platform: '' }), /시뮬레이터용인지 모르는/);
  const page = web('dist/page', 9); renameSync(join(page, 'game-map/index.html'), join(page, 'game-map/real.html')); symlinkSync('real.html', join(page, 'game-map/index.html')); pass(page, /링크임/);
  pass(web('cheat-build', 9), /치트 표식이 없음/);
  const escaped = pack('ios/web', 9); writeFileSync(join(escaped, 'builds.json'), '["../../밖"]'); pass(escaped, /표를 읽지 못한/);
  const apk = join(tree, 'android/app/build/outputs/apk/release/app-release.apk');
  write(apk); write(join(dirname(apk), 'output-metadata.json'), '{"applicationId":"com.sokol.heavymach"}'); pass(apk, /이 저장소의 앱이 아님/);
  const seen = look(tree);
  for (const [path, why] of passed) { assert.equal(seen.of(path), undefined, path); assert.match(seen.note(path) ?? '', why, path); }
  assert.equal(ownId(own + 'x'), undefined);
  assert.equal(ownId(former + '.sandbox.validation'), own + '.sandbox.validation');
});

test('데스크톱 독립 앱의 웹 폴더, 앱, 설치 파일과 flavor 별 apk 는 앱마다 따로 남긴다', t => {
  const { tree, data, web, app } = stage(t), newest = [], older = [];
  for (const [product, name, entry] of [['atlas', 'Seoul Atlas', 'explore.html'], ['breach', 'ARGOS Seoul Breach', 'battle.html']]) {
    for (const [channel, suffix, tail] of [['prod', '', ''], ['dev', ' Dev', '.dev']]) {
      const id = `studio.sass.argos.seoul${product}${tail}`;
      // 단독 묶음은 첫 화면 home.html 을 함께 담는다.
      const staged = web(`tauri/variants/${product}/${channel}/web`, 3, { entry });
      write(join(staged, 'game-map/home.html'));
      const ios = web(`ios/variants/${product}/${channel}/assets/web`, 9, { entry });
      newest.push([staged, '웹 정식 ' + id + ' 데스크톱'], [ios, '웹 정식 ' + id]);
      for (const [version, hours, list] of [['1.0.74', 3, newest], ['1.0.73', 9, older]]) {
        const setup = join(data, 'tauri/target/release/bundle/nsis', `${name}${suffix}_${version}_x64-setup.exe`);
        write(setup); aged(setup, hours);
        list.push([setup, '윈도 정식 ' + id]);
      }
      const apk = join(tree, `android/app/build/outputs/apk/${product}/${channel === 'dev' ? 'debug' : 'release'}/app-${product}.apk`);
      write(apk); card(apk, id);
      newest.push([apk, `안드로이드 ${channel === 'dev' ? '테스트' : '정식'} ${id} apk`]);
    }
  }
  const built = app('tauri/target/release/bundle/macos/Seoul Atlas.app', 3, { platform: 'MacOSX', id: 'studio.sass.argos.seoulatlas', entry: 'explore.html' });
  newest.push([built, '맥 정식 studio.sass.argos.seoulatlas']);
  const seen = look(tree);
  for (const [path, kind] of newest) assert.deepEqual([seen.said(path), seen.of(path)?.kind], ['남김', kind], path);
  for (const [path] of older) assert.equal(seen.said(path), '지움', path);
});
