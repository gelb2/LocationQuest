// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 임시 저장소와 임시 사용자 폴더에서만 지운다. 파일의 변경 시각(ctime)은 뒤로 돌릴 수 없어, 정리하는 때를 두 시간 뒤로 준다.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { plan, repository, sheet } from '../clean-builds.mjs';
import { readCommit, recordCommit } from '../../game-map/tools/build-commit.mjs';
import { cleanAfter } from './after.mjs';
import { inventory, names, watcher } from './busy.mjs';
import { ownId, setupId } from './places.mjs';
import { remove } from './remove.mjs';
import { sizes } from './sizes.mjs';

const hour = 3600e3, later = Date.now() + 2 * hour, source = fileURLToPath(new URL('../..', import.meta.url));
const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:GIT_|LQ_)/.test(key)));
const git = (at, ...args) => execFileSync('git', ['-C', at, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', env: environment, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (path, text = 'x') => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const aged = (path, hours) => { const at = new Date(later - hours * hour); utimesSync(path, at, at); };

/** 커밋 하나와 작업 사본 하나가 있는 저장소. `hours` 는 정리하는 때에서 몇 시간 앞에 구웠는지다. */
function stage(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'lq-clean-builds-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'repository'), tree = join(root, '.claude/worktrees/other'), home = join(base, 'home');
  mkdirSync(root); mkdirSync(home);
  git(root, 'init', '-q', '--initial-branch=develop');
  write(join(root, '.gitignore'), '.local-data\n.claude/worktrees\n.secrets\nnode_modules\nandroid/app/build\n');
  write(join(root, 'game-map/code.js')); git(root, 'add', '.'); git(root, 'commit', '-qm', 'start');
  git(root, 'worktree', 'add', '-q', '--detach', tree);
  const place = { root, trees: [root, tree], folder: join(root, '.git/team/clean-builds'), home };
  const web = (at, hours, { cheat = false, commit } = {}) => {
    write(join(at, 'game-map/index.html'), at); write(join(at, 'game-map/assets/main.js')); write(join(at, 'game-mode/audio.ogg'));
    if (cheat) write(join(at, 'game-map/cheat-wall.js'));
    if (commit) write(join(at, 'commit'), commit + '\n');
    aged(join(at, 'game-map/index.html'), hours);
    return at;
  };
  const app = (at, id, hours, { platform = 'mac', cheat = false, program = true } = {}) => {
    const inner = platform === 'mac' ? join(at, 'Contents') : at, main = join(inner, platform === 'mac' ? 'MacOS' : '.', 'game');
    write(join(inner, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>game</string><key>CFBundleSupportedPlatforms</key><array><string>${{ mac: 'MacOSX', iphone: 'iPhoneOS', simulator: 'iPhoneSimulator' }[platform]}</string></array></dict></plist>`);
    if (program) { write(main, at); aged(main, hours); }
    write(join(platform === 'mac' ? join(inner, 'Resources/web') : join(inner, 'web'), 'game-map', cheat ? 'cheat-wall.js' : 'index.html'));
    return at;
  };
  return { base, place, root, tree, web, app, data: join(root, '.local-data'), other: join(tree, '.local-data') };
}
const look = (place, options = {}) => plan(place, { now: later, processes: () => [], ...options });
const verdict = (planned, path) => planned.verdicts.find(({ build }) => build.path === path);
const said = (planned, path) => verdict(planned, path)?.verdict;
const clean = (place, planned = look(place), options = {}) => remove({ ...planned, ...place, why: '시험', now: () => later, watch: () => watcher([], place.trees), ...options });
/** 폴더 안의 모든 이름과 시각. 링크는 따라가지 않는다. */
function everything(folder, at = folder, out = []) {
  const state = lstatSync(at);
  out.push([relative(folder, at), state.mtimeMs, state.size, state.ino].join(' '));
  if (state.isDirectory()) for (const name of readdirSync(at).sort()) everything(folder, join(at, name), out);
  return out;
}

test('Atlas cleanup removes the older reader files and preserves user files', t => {
  const { place, data, other } = stage(t);
  const at = 'ios/variants/atlas/prod/assets/web', older = join(data, at), latest = join(other, at);
  for (const [path, hours] of [[older, 9], [latest, 3]]) {
    const entry = join(path, 'game-map/explore.html');
    write(entry);
    aged(entry, hours);
    write(join(path, 'game-map/assets/main.js'));
    write(join(path, 'source-reader/reader.css'));
  }
  const note = join(older, 'note.txt');
  write(note, 'keep');
  const planned = look(place);
  assert.deepEqual(verdict(planned, older).build.extra, ['note.txt']);
  assert.deepEqual(clean(place, planned).removed.map(build => build.path), [older]);
  assert.deepEqual(readdirSync(older), ['note.txt']);
  assert.equal(readFileSync(note, 'utf8'), 'keep');
  assert.ok(existsSync(join(latest, 'source-reader/reader.css')));
  assert.equal(said(look(place), latest), '남김');
});

test('종류마다 최신 하나만 남고, 최신은 본체와 작업 사본을 함께 보아 정한다', t => {
  const { place, web, app, data, other } = stage(t), mac = '.local-data/tauri/target/release/bundle/macos/', xcode = 'ios/xcode/App-abc/Build/Products/';
  const gone = [web(join(data, 'dist/a'), 9), web(join(other, 'dist/b'), 5), web(join(data, 'cheat-build'), 9, { cheat: true }),
    app(join(place.root, mac + 'LocationQuest.app'), 'com.gelb2.locationquest', 9),
    app(join(data, 'ios/derived-unsigned/Build/Products/Release-iphoneos/Trial.app'), 'studio.sass.argos.seoulbreach.validation', 9, { platform: 'iphone', cheat: true })];
  const left = [web(join(data, 'dist/c'), 3), web(join(other, 'dist/d'), 4, { cheat: true }), app(join(place.trees[1], mac + 'ARGOS Seoul Breach.app'), 'studio.sass.argos.seoulbreach', 3),
    app(join(place.trees[1], mac + 'ARGOS Seoul Breach Validation.app'), 'studio.sass.argos.seoulbreach.validation', 9, { cheat: true }),
    app(join(other, xcode + 'Debug-iphoneos/Trial.app'), 'studio.sass.argos.seoulbreach.validation', 3, { platform: 'iphone', cheat: true }),
    app(join(other, xcode + 'Debug-iphonesimulator/Trial.app'), 'studio.sass.argos.seoulbreach.validation', 9, { platform: 'simulator', cheat: true })];
  for (const [folder, hours, stays] of [['release', 9, false], ['x86_64-pc-windows-msvc/release', 3, true]]) {
    const path = join(data, 'tauri/target', folder, 'bundle/nsis/LocationQuest_1.0.70_x64-setup.exe');
    write(path); aged(path, hours); (stays ? left : gone).push(path);
  }
  for (const [at, hours, into] of [[place.root, 9, gone], [place.trees[1], 3, left]]) {
    const pack = join(at, '.local-data/ios/web'), apk = join(at, 'android/app/build/outputs/apk/debug/app-debug.apk');
    write(join(pack, 'files/0123.html')); write(join(pack, 'files/4567.js'));
    write(join(pack, 'builds/h5.json'), JSON.stringify({ '/game-map/index.html': '0123.html', '/game-map/cheat-wall.js': '4567.js' }));
    write(join(pack, 'builds.json'), '["h5"]'); aged(join(pack, 'builds.json'), hours);
    write(apk); aged(apk, hours);
    write(join(dirname(apk), 'output-metadata.json'), JSON.stringify({ applicationId: 'studio.sass.argos.seoulbreach', elements: [{ outputFile: 'app-debug.apk' }] }));
    into.push(pack, apk);
  }
  // 폴더를 나중에 건드려도 최신이 되지 않는다. index.html 이 쓰인 시각만 본다.
  aged(join(data, 'dist/a'), 1.5);
  const done = clean(place);
  assert.deepEqual(done.removed.map(({ path }) => path).sort(), [...gone].sort());
  for (const path of gone) assert.equal(existsSync(path), false, path);
  for (const path of left) assert.equal(existsSync(path), true, path);
  assert.deepEqual(done.keptFilesChanged, []);
});

test('실험용 사본과 깨진 빌드는 최신이 되지 못하고, 이 저장소의 앱이 아니면 건드리지 않는다', t => {
  const { place, app, web, data } = stage(t), tauri = join(data, 'tauri');
  const built = app(join(tauri, 'target/release/bundle/macos/LocationQuest Measure.app'), 'com.gelb2.locationquest.validation', 9);
  const copy = app(join(tauri, 'astra/variants/early-a.app'), 'com.gelb2.locationquest.astra.early-a.k1798370110.validation', 2);
  const cold = app(join(tauri, 'cold/app-a.app'), 'com.gelb2.locationquest.validation.ka1798301950', 3);
  const chrome = app(join(tauri, 'cold/chrome-a.app'), 'com.google.chrome.for.testing.lqa1798301961', 3);
  const broken = app(join(data, 'ios/derived-simulator/Build/Products/Release-iphonesimulator/Trial.app'), 'com.gelb2.locationquest.validation', 2, { platform: 'simulator', program: false });
  const half = web(join(data, 'dist/half'), 2); rmSync(join(half, 'game-map/index.html'));
  const whole = web(join(data, 'dist/whole'), 9), planned = look(place);
  for (const path of [copy, cold, broken, half]) assert.equal(said(planned, path), '지움', path);
  for (const path of [built, whole]) assert.equal(said(planned, path), '남김', path);
  assert.equal(said(planned, chrome), undefined);
  assert.match(planned.notes.find(({ path }) => path === chrome).why, /이 저장소의 앱이 아님/);
  // 원본이 없으면 사본 가운데 가장 새 것이 남는다.
  rmSync(built, { recursive: true });
  assert.deepEqual([copy, cold].map(path => said(look(place), path)), ['남김', '지움']);
});

test('보존 목록에 있는 것은 때가 지나기 전까지 남고, 목록이 틀리면 아무것도 지우지 않는다', t => {
  const { place, web, data, root } = stage(t), old = web(join(data, 'dist/old'), 9), more = web(join(data, 'dist/more'), 8); web(join(data, 'dist/new'), 3);
  const list = keep => write(join(place.folder, 'keep.json'), JSON.stringify({ keep }));
  const day = at => { const then = new Date(at); return [then.getFullYear(), then.getMonth() + 1, then.getDate()].map(part => String(part).padStart(2, '0')).join('-'); };
  list([{ path: old, why: '아이폰 비교 기준', until: 'v1.0.73' }, { path: more, why: '비교', until: day(later) }]);
  git(root, 'tag', 'v1.0.72');
  assert.match(verdict(look(place), old).why, /보존 목록: 아이폰 비교 기준/);
  assert.equal(said(look(place), more), '남김');
  git(root, 'tag', 'v1.0.100');
  assert.equal(said(look(place), old), '지움');
  assert.equal(said(look(place, { now: later + 48 * hour }), more), '지움');
  assert.match(look(place).notes.find(({ path }) => path === old).why, /때\(v1\.0\.73\)가 지남/);
  for (const row of [{ path: old, why: '비교' }, { path: old, until: 'v1.0.73' }, { path: 'dist/old', why: '비교', until: 'v1.0.73' }, { path: old, why: '비교', until: '나중' }]) {
    list([row]);
    assert.throws(() => look(place), /보존 목록/);
  }
  write(join(place.folder, 'keep.json'), '{');
  assert.throws(() => look(place), /보존 목록/);
  assert.equal(existsSync(old), true);
});

test('운영과 소스가 같은 빌드도 더 새 판이 있으면 중복으로 남기지 않는다', t => {
  const { place, web, data, root } = stage(t), released = git(root, 'rev-parse', 'HEAD');
  git(root, 'tag', 'v1.0.72');
  write(join(root, 'notes.txt')); git(root, 'add', 'notes.txt'); git(root, 'commit', '-qm', 'notes'); const merged = git(root, 'rev-parse', 'HEAD');
  write(join(root, 'game-map/code.js'), 'y'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'game'); const next = git(root, 'rev-parse', 'HEAD');
  const first = web(join(data, 'dist/first'), 9, { commit: released }), same = web(join(data, 'dist/same'), 8, { commit: merged }), touched = web(join(data, 'dist/touched'), 7, { commit: released + ' 고친 파일 있음' });
  const unknown = web(join(data, 'dist/unknown'), 6), older = web(join(data, 'dist/older'), 5, { commit: next }), latest = web(join(data, 'dist/latest'), 3, { commit: next }), planned = look(place);
  assert.equal(planned.released, 'v1.0.72');
  assert.equal(said(planned, latest), '남김');
  for (const path of [first, same, touched, unknown, older]) assert.equal(said(planned, path), '지움', path);
  assert.match(sheet(planned, root).split('\n').find(line => line.includes('dist/unknown')), /\| 모름 \|/);
});

test('한 시간 안에 바뀐 것, 열려 있는 것, 빌드가 도는 작업 사본의 것은 건너뛴다', async t => {
  const { place, web, data, other, tree } = stage(t);
  const recent = web(join(data, 'dist/recent'), 9), open = web(join(data, 'dist/open'), 8), idle = web(join(data, 'dist/idle'), 7); web(join(data, 'dist/new'), 3);
  aged(join(recent, 'game-map/assets/main.js'), 0.5);
  const file = openSync(join(open, 'game-mode/audio.ogg'), 'r'), reader = spawn('sleep', ['60'], { stdio: [file, 'ignore', 'ignore'] });
  t.after(() => reader.kill()); closeSync(file);
  const planned = look(place, { processes: inventory });
  assert.match(verdict(planned, recent).why, /한 시간 안에 바뀜/);
  assert.match(verdict(planned, open).why, /열려 있음: sleep/);
  assert.equal(said(planned, idle), '지움');
  const built = web(join(other, 'dist/built'), 2), running = (command, extra) => [{ pid: 7, parent: 1, command, files: [], ...extra }];
  // 도는 빌드가 덮어쓸 작업 사본의 것은 가장 새것이어도 최신으로 치지 않아 다른 곳의 최신이 함께 남는다.
  const during = look(place, { processes: () => running('node node_modules/vite/bin/vite.js build --base /game-map/', { cwd: join(tree, 'game-map') }) });
  assert.equal(said(during, built), '건너뜀');
  assert.equal(said(during, join(data, 'dist/new')), '남김');
  write(join(built, 'game-map.lock'), String(reader.pid));
  assert.match(verdict(look(place), built).why, /빌드가 도는 중/);
  const why = (command, extra) => verdict(look(place, { processes: () => running(command, extra) }), idle).why;
  assert.match(why('python3 -m http.server --directory ' + idle), /명령에 적혀 있음/);
  assert.match(why('node serve.mjs dist/idle', { cwd: data }), /명령에 적혀 있음/);
  assert.match(why('node server.mjs', { cwd: place.root, listens: true }), /서버가 도는 중/);
  assert.match(why('zsh', { cwd: join(idle, 'game-map') }), /안에서 일하는 중/);
  assert.match(why('node other.mjs ' + idle + '-2px'), /더 새 빌드/);
  assert.match(why('claude ' + idle + ' 를 지워 달라는 긴 지시문'), /더 새 빌드/);
  assert.match(why('node after.mjs ' + idle, { caller: true }), /더 새 빌드/);
});

test('이름의 경계를 본다', () => {
  for (const text of ['serve dist/n4', 'serve dist/n4/game-map', '--root=dist/n4 x', "'dist/n4'"]) assert.equal(names(text, 'dist/n4'), true, text);
  for (const text of ['serve dist/n4b', 'serve dist/n4-2px', 'tail dist/n4.log', 'serve other/dist/n4']) assert.equal(names(text, 'dist/n4'), false, text);
  assert.equal(ownId('com.gelb2.locationquest.astra.wide-a.k1798370205596.validation'), 'studio.sass.argos.seoulbreach.validation');
  assert.equal(ownId('com.gelb2.locationquest.validation.cold1'), 'studio.sass.argos.seoulbreach.validation');
  assert.equal(ownId('studio.sass.argos.seoulbreach.sandbox.validation'), 'studio.sass.argos.seoulbreach.sandbox.validation');
  assert.equal(ownId('com.sokol.heavymach'), undefined);
  assert.equal(setupId('LocationQuest_1.0.69_x64-setup.exe'), setupId('ARGOS Seoul Breach_1.0.73_x64-setup.exe'));
  assert.equal(setupId('Other_1.0.0_x64-setup.exe'), undefined);
});

test('링크는 따라가지 않고, 남긴 빌드가 링크로 쓰는 빌드는 남긴다', t => {
  const { base, place, web, data } = stage(t), outside = join(base, 'originals'), away = web(join(base, 'away'), 2);
  write(join(outside, 'photo.png')); write(join(outside, 'photo-2.png'));
  const used = web(join(data, 'dist/used'), 9), old = web(join(data, 'dist/old'), 8), latest = web(join(data, 'dist/latest'), 3);
  rmSync(join(latest, 'game-mode'), { recursive: true }); symlinkSync('../used/game-mode', join(latest, 'game-mode'));
  rmSync(join(old, 'game-mode'), { recursive: true }); symlinkSync(outside, join(old, 'game-mode'));
  symlinkSync(old, join(data, 'dist/name')); symlinkSync(away, join(data, 'dist/linked')); symlinkSync(join(base, 'nowhere'), join(data, 'dist/lost'));
  const planned = look(place);
  assert.match(verdict(planned, used).why, /링크로 씀: latest/);
  for (const name of ['name', 'linked', 'lost']) assert.equal(verdict(planned, join(data, 'dist', name)), undefined, name);
  assert.match(planned.notes.find(({ path }) => path.endsWith('dist/lost')).why, /없어진 링크/);
  clean(place, planned);
  assert.equal(existsSync(old), false);
  assert.deepEqual(readdirSync(outside).sort(), ['photo-2.png', 'photo.png']);
  assert.equal(existsSync(join(away, 'game-map/index.html')), true);
  assert.equal(lstatSync(join(data, 'dist/name')).isSymbolicLink(), true);
});

test('깃이 추적하는 파일과 사람이 둔 파일은 남는다', t => {
  const { place, web, data, root } = stage(t), kept = web(join(data, 'dist/kept'), 9), mixed = web(join(data, 'dist/mixed'), 8); web(join(data, 'dist/new'), 3);
  git(root, 'add', '-f', join(kept, 'game-mode/audio.ogg'));
  write(join(mixed, '측정.json'));
  const planned = look(place);
  assert.match(verdict(planned, kept).why, /깃이 추적하는 파일/);
  clean(place, planned);
  assert.equal(existsSync(join(kept, 'game-map/index.html')), true);
  assert.deepEqual(readdirSync(mixed), ['측정.json']);
});

test('표에 없는 자리는 찾지도 지우지도 않는다', t => {
  const { base, place, web, app, data, root } = stage(t), old = web(join(data, 'dist/old'), 9); web(join(data, 'dist/new'), 3);
  const id = 'com.gelb2.locationquest', products = 'Build/Products/Debug-iphoneos/Trial.app', cache = join(place.home, 'Library/Developer/Xcode/DerivedData');
  for (const path of ['dist/new.log', 'captures/a.png', 'measurements/a.json', 'windows-tools/tool.exe', 'tauri/target/release/deps/lib.rlib', 'dist/notes/read.txt', 'ios/runs/a.json']) write(join(data, path));
  for (const path of ['.secrets/key', 'node_modules/a/index.js', 'public/game-map/index.html', 'saves/one.json']) write(join(root, path));
  web(join(data, 'elsewhere/a'), 9); web(join(base, 'unlisted/.local-data/dist/a'), 9);
  const project = (name, path) => write(join(cache, name, 'info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>WorkspacePath</key><string>${path}</string></dict></plist>`);
  write(join(root, 'ios/App.xcodeproj/project.pbxproj')); write(join(base, 'game/App.xcodeproj/project.pbxproj'));
  const mine = app(join(cache, 'App-mine', products), id, 9, { platform: 'iphone' }), newer = app(join(cache, 'App-newer', products), id, 3, { platform: 'iphone' });
  const others = app(join(cache, 'App-others', products), id, 9, { platform: 'iphone' });
  project('App-mine', join(root, 'ios/App.xcodeproj')); project('App-newer', join(root, 'ios/App.xcodeproj')); project('App-others', join(base, 'game/App.xcodeproj'));
  const snapshot = () => everything(base).map(line => line.split(' ')[0]).filter(path => !path.startsWith('repository/.git/')), before = snapshot(), done = clean(place);
  assert.deepEqual(done.removed.map(({ path }) => path).sort(), [old, mine].sort());
  const lost = [old, mine].map(path => relative(base, path));
  assert.deepEqual(snapshot(), before.filter(path => !lost.some(each => path === each || path.startsWith(each + '/'))));
  for (const path of [newer, others]) assert.equal(existsSync(path), true);
});

test('미리보기와 --left 는 아무것도 쓰거나 지우지 않는다', t => {
  const { base, place, web, data, root } = stage(t); web(join(data, 'dist/old'), 9); web(join(data, 'dist/new'), 3);
  for (const path of ['scripts/clean-builds.mjs', 'scripts/app-name.mjs', 'scripts/clean-builds', 'game-map/tools/build-commit.mjs']) cpSync(join(source, path), join(root, path), { recursive: true });
  const before = everything(base), planned = look(place);
  assert.equal(planned.verdicts.filter(each => each.verdict === '지움').length, 1);
  assert.match(sheet(planned, root), /\| 지움 \| 웹 정식 게임 \| \.local-data\/dist\/old \|/);
  assert.deepEqual(everything(base), before);
  const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts/clean-builds.mjs'), ...args], { encoding: 'utf8', env: { ...environment, HOME: place.home } });
  const preview = run();
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /지울 것 0개/); // 지금의 시계로는 모두 방금 만든 것이다.
  assert.equal(run('--left').status, 0);
  assert.equal(run('--aply').status, 2);
  assert.deepEqual(everything(base), before);
  assert.deepEqual(repository(place.trees[1]).trees.sort(), [...place.trees].sort());
  // 앞 정리의 시각이 어떤 빌드보다 늦어도 건너뛰지 않고 모든 자리를 다시 본다.
  const last = join(place.folder, 'last.json');
  write(last, JSON.stringify({ why: '앞 정리', checked: new Date(later).toISOString() }));
  const again = run('--apply', '--why=다시');
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /0개를 지웠다.*건너뛴 것 1개/);
  assert.ok(Date.parse(JSON.parse(readFileSync(last, 'utf8')).checked) < later);
});

test('쓰는 중이라 건너뛴 빌드는 새 빌드가 없어도 풀린 뒤의 정리가 지운다', t => {
  const { place, web, data } = stage(t), old = web(join(data, 'dist/old'), 9), latest = web(join(data, 'dist/new'), 3);
  const first = clean(place, look(place), { watch: () => watcher([{ pid: 7, parent: 1, command: 'chrome', files: [join(old, 'game-map/index.html')] }], place.trees) });
  assert.deepEqual([first.removed.length, first.skipped.map(({ why }) => why)], [0, ['열려 있음: chrome 7']]);
  assert.deepEqual(clean(place).removed.map(({ path }) => path), [old]);
  assert.equal(existsSync(latest), true);
});

test('지우기 직전에 다시 보고, 그사이 바뀌었거나 쓰기 시작한 것은 남긴다', t => {
  const { place, web, data } = stage(t), swapped = web(join(data, 'dist/swapped'), 9), taken = web(join(data, 'dist/taken'), 8), gone = web(join(data, 'dist/gone'), 7); web(join(data, 'dist/new'), 3);
  const planned = look(place);
  renameSync(swapped, swapped + '-away'); web(swapped, 9); rmSync(gone, { recursive: true });
  const done = clean(place, planned, { watch: () => watcher([{ pid: 7, parent: 1, command: 'chrome', files: [join(taken, 'game-map/index.html')] }], place.trees) });
  assert.deepEqual(done.removed, []);
  assert.deepEqual(done.skipped.map(({ why }) => why).sort(), ['열려 있음: chrome 7', '이미 없음', '찾은 뒤에 다른 것으로 바뀜'].sort());
  assert.equal(existsSync(swapped) && existsSync(taken), true);
  // 남긴 최신을 다시 굽기 시작해 폴더가 비면 앞선 빌드를 지우지 않는다.
  const next = look(place);
  const wait = clean(place, next, { watch: () => { rmSync(join(data, 'dist/new/game-map/index.html'), { force: true }); return watcher([], place.trees); } });
  assert.deepEqual([wait.removed.length, ...new Set(wait.skipped.map(({ why }) => why))], [0, '남긴 최신을 다시 만드는 중']);
});

test('찾은 뒤에 지울 빌드가 바뀌면 날짜를 뒤로 돌려도 남긴다', t => {
  const changes = {
    '파일을 더함': old => { write(join(old, 'game-map/assets/note.txt')); aged(join(old, 'game-map/assets/note.txt'), 20); aged(join(old, 'game-map/assets'), 20); },
    '맨 위에 파일을 더함': old => { write(join(old, 'note.txt')); aged(join(old, 'note.txt'), 20); aged(old, 20); },
    '같은 크기로 고침': old => { write(join(old, 'game-map/assets/main.js'), 'y'); aged(join(old, 'game-map/assets/main.js'), 20); },
    '파일을 지움': old => { rmSync(join(old, 'game-mode/audio.ogg')); aged(join(old, 'game-mode'), 20); },
  };
  // 사람이 둔 파일이 있으면 폴더를 두고 빌드의 이름만 지우는 길로 간다. 두 길 모두 본다.
  for (const [name, change] of Object.entries(changes)) for (const mixed of [false, true]) {
    const { place, web, data } = stage(t), old = web(join(data, 'dist/old'), 9); web(join(data, 'dist/new'), 3);
    if (mixed) write(join(old, '측정.json'));
    const planned = look(place);
    assert.equal(said(planned, old), '지움', name);
    change(old);
    const before = everything(old), done = clean(place, planned);
    assert.deepEqual([done.removed.length, done.skipped.map(({ why }) => why)], [0, ['찾은 뒤에 바뀜']], name);
    assert.deepEqual(everything(old), before, name);
  }
});

test('남길 최신이 찾은 뒤에 바뀌면 같은 종류의 앞선 빌드를 하나도 지우지 않는다', t => {
  const page = 'game-map/index.html', changes = {
    '대표 파일이 비워짐': latest => { writeFileSync(join(latest, page), ''); aged(join(latest, page), 3); },
    '대표 파일이 없어짐': latest => rmSync(join(latest, page)),
    '대표 파일을 같은 크기와 날짜로 고침': latest => { writeFileSync(join(latest, page), 'z'.repeat(lstatSync(join(latest, page)).size)); aged(join(latest, page), 3); },
    '다른 파일이 없어짐': latest => rmSync(join(latest, 'game-map/assets/main.js')),
    '폴더를 다른 것으로 바꿈': (latest, web) => { renameSync(latest, latest + '-away'); web(latest, 3); },
  };
  // 지우기를 부르기 전에 바뀐 때와, 지울 빌드를 다 확인한 바로 뒤에 바뀐 때를 모두 본다.
  for (const [name, change] of Object.entries(changes)) for (const late of [false, true]) {
    const { place, web, data } = stage(t), olds = ['one', 'two'].map(each => web(join(data, 'dist', each), 9)), latest = web(join(data, 'dist/new'), 3);
    const planned = look(place), before = olds.map(path => everything(path));
    let waiting = true;
    const touch = () => { if (waiting) { waiting = false; change(latest, web); } };
    if (!late) touch();
    const done = clean(place, planned, { watch: () => ({ building: () => undefined, using: () => { touch(); } }) });
    assert.equal(waiting, false, name);
    assert.deepEqual([done.removed.length, done.skipped.length], [0, 2], name);
    for (const { why } of done.skipped) assert.match(why, /^남긴 최신/, name);
    assert.deepEqual(olds.map(path => everything(path)), before, name);
    assert.deepEqual(readdirSync(join(data, 'dist')).filter(each => each.startsWith('.')), [], name);
  }
});

test('다 확인한 뒤나 지우는 동안에 생긴 파일은 남고, 다음 정리도 지우지 않는다', t => {
  for (const mixed of [false, true]) {
    const { place, web, data } = stage(t), old = web(join(data, 'dist/old'), 9); web(join(data, 'dist/new'), 3);
    if (mixed) write(join(old, '측정.json'));
    const done = clean(place, look(place), { watch: () => ({ building: () => undefined, using: () => { write(join(old, 'game-map/note.txt')); } }) });
    assert.deepEqual([done.removed.length, done.skipped.map(({ why }) => why)], [0, ['지우려는 사이에 바뀜']]);
    for (const name of ['game-map/note.txt', 'game-map/index.html', 'game-map/assets/main.js', 'game-mode/audio.ogg']) assert.equal(existsSync(join(old, name)), true, name);
  }
  // 사람이 둔 파일이 있는 폴더의 맨 위에 새로 생긴 파일은 빌드만 지워지고 남는다.
  const top = stage(t), shared = top.web(join(top.data, 'dist/shared'), 9); top.web(join(top.data, 'dist/new'), 3); write(join(shared, '측정.json'));
  assert.equal(clean(top.place, look(top.place), { watch: () => ({ building: () => undefined, using: () => { write(join(shared, 'note.txt')); } }) }).removed.length, 1);
  assert.deepEqual(readdirSync(shared).sort(), ['note.txt', '측정.json'].sort());
  // 이름을 바꾸고 마지막으로 확인한 뒤, 지우기 시작할 때 생긴 파일.
  const { place, web, data } = stage(t), latest = web(join(data, 'dist/new'), 3); web(join(data, 'dist/old'), 9);
  const aside = join(data, 'dist', `.clean-builds.${process.pid}.old`), left = join(data, 'dist', `.clean-builds-left.${process.pid}.old`);
  const building = ({ path }) => { if (path === latest && existsSync(aside)) write(join(aside, 'game-map/note.txt')); };
  const done = clean(place, look(place), { watch: () => ({ building, using: () => undefined }) });
  assert.equal(done.removed.length, 0);
  assert.ok(done.skipped[0].why.startsWith('지우지 못함') && done.skipped[0].why.includes(left), done.skipped[0].why);
  assert.deepEqual([readdirSync(left), readdirSync(join(left, 'game-map')), existsSync(aside)], [['game-map'], ['note.txt'], false]);
  assert.equal(verdict(look(place), left), undefined);
  clean(place);
  assert.equal(existsSync(join(left, 'game-map/note.txt')), true);
});

test('기록은 두 번 것만 남고, 지우다 멈춘 것은 다음 정리가 지우고, 정리는 한 번에 하나만 돈다', t => {
  const { place, web, data } = stage(t), read = name => JSON.parse(readFileSync(join(place.folder, name + '.json'), 'utf8'));
  web(join(data, 'dist/new'), 3);
  for (const name of ['one', 'two', 'three']) { web(join(data, 'dist', name), 9); clean(place, look(place), { why: name }); }
  assert.deepEqual([read('last').why, read('previous').why], ['three', 'two']);
  assert.deepEqual(readdirSync(place.folder).sort(), ['last.json', 'previous.json']);
  assert.equal(read('last').removed[0].path, join(data, 'dist/three'));
  assert.match(read('last').kept[0].why, /최신/);
  clean(place, look(place), { why: '지울 것이 없음', now: () => later + hour });
  assert.deepEqual([read('last').why, read('last').checked], ['three', new Date(later + hour).toISOString()]);
  const rest = join(data, 'dist/.clean-builds.123.four'); web(rest, 9);
  assert.equal(said(look(place), rest), '지움');
  clean(place);
  assert.equal(existsSync(rest), false);
  const old = web(join(data, 'dist/five'), 9), planned = look(place);
  write(join(place.folder, 'lock'), String(process.pid));
  assert.throws(() => clean(place, planned), /다른 정리가 도는 중/);
  assert.equal(existsSync(old), true);
  write(join(place.folder, 'lock'), '999999'); // 주인이 사라진 잠금은 이어받는다.
  clean(place, planned);
  assert.equal(existsSync(old) || existsSync(join(place.folder, 'lock')), false);
});

test('나눠 쓰는 사본은 마지막 것을 지울 때 한 번만 센다', t => {
  const { base } = stage(t), files = ['a', 'b', 'c'].map(name => join(base, 'size', name, 'data.bin')), bytes = 4 << 20;
  // 디스크에 다 쓴 뒤에 세야 차지한 크기가 나온다.
  mkdirSync(dirname(files[0]), { recursive: true }); writeFileSync(files[0], Buffer.alloc(bytes, 7), { flush: true });
  for (const path of files.slice(1)) { mkdirSync(dirname(path), { recursive: true }); if (spawnSync('cp', ['-c', files[0], path]).status !== 0) return t.skip('APFS가 아니다'); }
  const own = join(base, 'size/own/data.bin'); mkdirSync(dirname(own)); writeFileSync(own, Buffer.alloc(bytes, 9), { flush: true });
  const freed = (...paths) => [...sizes(paths.map(path => dirname(path))).values()].reduce((sum, { frees }) => sum + frees, 0);
  assert.equal(freed(files[0], files[1]), 0);
  assert.equal(freed(...files), bytes);
  assert.equal(freed(...files, own), 2 * bytes);
  assert.equal(sizes([dirname(files[0])]).get(dirname(files[0])).apparent, bytes);
});

test('빌드가 자기 커밋을 적고, 정리가 실패해도 부른 대본은 그대로 간다', t => {
  const { root, data, web } = stage(t), head = git(root, 'rev-parse', 'HEAD'), built = web(join(data, 'dist/new'), 3), shipped = web(join(root, 'public'), 3);
  recordCommit(join(built, 'game-map'), root); recordCommit(join(shipped, 'game-map'), root);
  assert.deepEqual(readCommit(built), { commit: head, changed: false });
  assert.equal(readCommit(shipped), undefined);
  write(join(root, 'game-map/code.js'), 'z'); recordCommit(join(built, 'game-map'), root);
  assert.deepEqual(readCommit(built), { commit: head, changed: true });
  const told = [], say = text => told.push(text);
  cleanAfter(built, '시험', { command: [process.execPath, '-e', 'process.exit(4)', '--'], say });
  cleanAfter(built, '시험', { command: [join(root, '없는 명령')], say });
  cleanAfter(built, '시험', { command: [process.execPath, '-e', 'process.exit(process.argv.includes("--apply") ? 0 : 1)', '--'], say });
  assert.equal(told.length, 2);
  assert.match(told[0], /빌드 정리를 끝내지 못했다.*끝 코드 4/);
});
