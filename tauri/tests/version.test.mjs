import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { service, title } from '../../scripts/app-name.mjs';
import { integrityFile } from '../scripts/files.mjs';
import { site, siteMode } from '../scripts/site.mjs';
import { versionOf } from '../scripts/version.mjs';

function repository(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'lq-version-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' });
  return { root, git };
}

test('develop 에서 나온 가지도 그 안에 든 운영 판의 번호를 받는다', t => {
  const { root, git } = repository(t);
  const write = text => { writeFileSync(join(root, 'game-map/a.js'), text); git('add', 'game-map/a.js'); git('commit', '-qm', text); };
  git('init', '-qb', 'main'); mkdirSync(join(root, 'game-map')); write('one');
  git('switch', '-qc', 'develop');
  for (const n of [9, 10]) { write('v' + n); git('switch', '-q', 'main'); git('merge', '-q', '--no-ff', '-m', 'release', 'develop'); git('tag', 'v1.0.' + n); git('switch', '-q', 'develop'); }
  assert.deepEqual([versionOf(root).version, versionOf(root).changed], ['1.0.10', false]);
  write('next');
  assert.deepEqual([versionOf(root).version, versionOf(root).changed], ['1.0.10', true]);
  assert.equal(versionOf(root, 'v1.0.9^2').version, '1.0.9');
});

test('앱용 웹 빌드는 정식과 치트를 나누고 앱의 이름을 적으며 게임, 입력 코드, 이름이나 잠긴 의존성이 바뀌면 다시 만든다', t => {
  const { root, git } = repository(t);
  // 이름을 정하는 파일과 이름표는 저장소의 것을 그대로 넣는다.
  const real = ['scripts/app-name.mjs', 'public/manifest.webmanifest'], repo = fileURLToPath(new URL('../../', import.meta.url));
  const atlas = ['src/features/manage-sources/districts/words.mjs', 'public/source-reader/reader.mjs',
    'public/source-reader/history.mjs', 'public/source-reader/reader.css'];
  const write = file => {
    mkdirSync(join(root, file, '..'), { recursive: true });
    if (real.includes(file)) copyFileSync(join(repo, file), join(root, file)); else writeFileSync(join(root, file), file);
  };
  const own = join(root, 'tauri');
  git('init', '-qb', 'sample');
  const inputs = ['game-map/a.js', 'game-mode/b.js', 'src/shared/c.js', 'package-lock.json',
    'tauri/scripts/site.mjs', 'tauri/scripts/site.config.mjs', 'tauri/scripts/edition.mjs', 'tauri/scripts/files.mjs',
    'tauri/web/files.js', ...atlas, ...real];
  inputs.forEach(write);
  git('add', '--', ...inputs);
  git('commit', '-qm', '시험 준비');
  const built = [], fake = (part, node, args, options) => {
    // 그리기 조건은 웹을 굽기 전에 본다.
    const [, check] = /^verification\/check-(draw-\w+)\.mjs$/.exec(args[0]) ?? [];
    if (check) { built.push([check, ...args.slice(1)]); return; }
    const to = args[args.indexOf('--outDir') + 1];
    assert.ok(to.startsWith(join(root, '.local-data', 'tauri')));
    assert.equal(options.cwd, join(root, part));
    assert.equal(node, process.execPath);
    mkdirSync(join(to, 'assets'), { recursive: true });
    for (const file of ['home.html', 'assets/boot.js']) writeFileSync(join(to, file), `"${service}"`);
    if (part === 'game-map' && args.includes('--configLoader')) {
      for (const mode of ['home', 'explore', 'battle']) {
        writeFileSync(join(to, mode + '.html'), '<script type="module" src="/game-map/assets/boot.js"></script>');
      }
      writeFileSync(join(to, 'home-files.json'), '["assets/boot.js"]');
      writeFileSync(join(to, 'tourism-files.json'), '["assets/boot.js"]');
      writeFileSync(join(to, 'battle-files.json'), '["assets/boot.js","battle-prefetch.json"]');
      writeFileSync(join(to, 'battle-prefetch.json'), '["assets/boot.js"]');
    }
    built.push([part, options.env.LQ_CHEAT]);
  };
  const reuse = () => site(root, own, false, true, fake);
  assert.throws(reuse, /다시 만드세요/);
  const standard = site(root, own, false, false, fake);
  assert.equal(reuse(), standard);
  assert.throws(() => site(root, own, true, true, fake), /다시 만드세요/);
  const cheat = site(root, own, true, false, fake);
  assert.notEqual(cheat, standard);
  assert.deepEqual(built, [['draw-rules'], ['draw-scene'], ['game-map', '0'], ['game-mode', '0'], ['draw-rules', '--list'], ['draw-scene', '--list'], ['game-map', '1']]);
  for (const folder of [standard, cheat]) {
    for (const file of ['home.html', 'assets/boot.js']) assert.equal(readFileSync(join(folder, 'game-map', file), 'utf8'), `"${title}"`);
    assert.equal(JSON.parse(readFileSync(join(folder, 'manifest.webmanifest'), 'utf8')).name, title);
  }
  assert.equal(JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8')).name, service);
  assert.throws(() => siteMode(root, own, true, fake), /다시 만드세요/u);
  const standalone = siteMode(root, own, false, fake);
  const reuseStandalone = () => siteMode(root, own, true, fake);
  assert.notEqual(standalone, standard);
  assert.notEqual(standalone, cheat);
  assert.equal(reuseStandalone(), standalone);
  assert.equal(readFileSync(join(standalone, 'game-map/assets/boot.js'), 'utf8'), `"${service}"`);
  assert.equal(JSON.parse(readFileSync(join(standalone, 'manifest.webmanifest'))).name, service);
  const ledger = join(standalone, integrityFile), original = readFileSync(ledger);
  writeFileSync(ledger, original + '\n');
  assert.throws(reuseStandalone, /다시 만드세요/u);
  writeFileSync(ledger, original);
  for (const name of inputs) {
    writeFileSync(join(root, name), '고침');
    assert.throws(reuse, /다시 만드세요/, name);
    assert.throws(reuseStandalone, /다시 만드세요/, name);
    write(name);
    assert.equal(reuse(), standard, name);
    assert.equal(reuseStandalone(), standalone, name);
  }
  assert.throws(() => site(root, own, false, false, () => { throw new Error('중단'); }), /중단/);
  assert.throws(reuse, /다시 만드세요/);
});
