import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { analyzeAppIsolation, checkBundleManifest } from './check-app-isolation.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const checker = fileURLToPath(new URL('./check-app-isolation.mjs', import.meta.url));

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'lq-app-isolation-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  for (const folder of ['game-map/src', 'game-mode/src']) mkdirSync(join(root, folder), { recursive: true });
  for (const [name, source] of Object.entries(files)) {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
  return root;
}

test('the repository has no static violations and reports its starts and shared modules', () => {
  const { filesScanned, violations, coupling } = analyzeAppIsolation(repo);
  assert.ok(filesScanned > 0);
  assert.deepEqual(violations, []);
  const changeMode = coupling.starts.find(({ file }) => file === 'game-map/src/mapped/change-mode.js');
  assert.ok(changeMode?.imports.common.includes('game-map/src/shared/entry-pass.js'));
  const explorer = coupling.starts.find(({ file }) => file === 'game-map/src/mapped/explorer.js');
  assert.ok(explorer?.imports.explore.includes('game-map/src/explore/index.js'));
  assert.ok(explorer.imports.game.length > 0);
  assert.ok(coupling.common.some(({ file, usedBy, inModeFolder }) => file === 'game-map/src/battle/host.js' && inModeFolder && usedBy.includes('game')));
  assert.ok(coupling.common.some(({ usedBy }) => usedBy.includes('explore') && usedBy.includes('game')));
});

test('tourism rejects battle code, assets, prefetched files and audio', () => {
  const leaks = [
    'game-map/battle/units.js',
    'game-mode/assets/models/vehicle.glb',
    'web\\game-mode\\audio\\ost\\ArgosOST04-09ee3c14014d.m4a',
    './game-map/assets/battle/weapons.glb',
    'game-map/assets/battle-opening-B5W.js',
    'game-map/battle-prefetch.json',
    'assets/ArgosOST01-d73325321113.m4a',
    'audio/ost/track.m4a',
    'audio/sfx/AutocannonShot_v4.m4a',
    'audio/sounds.json',
    'api/argos-copy.json',
  ];
  const allowed = ['game-map/assets/facades/finishes.json', 'game-map/ads/argos-phone.webp', 'en/seoul/gangnam.html', 'seoul-events/map.json'];
  assert.deepEqual(checkBundleManifest('tourism', new Set([...allowed, ...leaks])), leaks);
});

test('battle rejects exploration and the staged district directory and reader', () => {
  const leaks = [
    'game-map/explore/places.js',
    'game-map/assets/explore-courses-H4P.js',
    'seoulDirectory/map.json',
    'seoul-directory.css',
    'seoul-events/reader-index.json',
    'web\\en\\seoul\\gangnam.html',
    'ko/seoul.html',
    'ja/seoul/songpa/index.html',
    'de/seoul/jongno.html',
    'source-reader/district.mjs',
    'assets/district.html',
    'districts/gangnam.html',
  ];
  const allowed = ['game-map/cities/seoul/tiles/index.json', 'game-map/entry/seoul.webp', 'game-map/assets/battle-B5W.js', 'game-mode/audio/ost/one.m4a'];
  assert.deepEqual(checkBundleManifest('battle', [...allowed, ...leaks]), leaks);
});

test('clean manifests accept shared map files and check path segments', () => {
  const shared = ['manifest.webmanifest', 'source.json', 'game-map/home.html', 'game-map/assets/unexplored.webp', 'game-map/assets/footbridge.glb'];
  assert.deepEqual(checkBundleManifest('tourism', shared), []);
  assert.deepEqual(checkBundleManifest('battle', shared), []);
  assert.deepEqual(checkBundleManifest('battle', []), []);
  assert.throws(() => checkBundleManifest('combined', shared), TypeError);
  assert.throws(() => checkBundleManifest('battle', 'ko/seoul.html'), TypeError);
  assert.throws(() => checkBundleManifest('tourism', [123]), TypeError);
});

test('detects both directions through static imports and re-exports', t => {
  const root = fixture(t, {
    'game-map/src/explore/entry.js': String.raw`
      import /* split across lines */ {
        battle
      } from '../battle/ent\u0072y.js?raw';
      export { game } from '../../../game-mode/src/entry.mjs';
    `,
    'game-map/src/battle/entry.js': 'export * as tour from "/src/explore/entry.js"; export const battle = 1;',
    'game-mode/src/entry.mjs': 'import "/game-map/src/explore/entry.js"; export const game = 1;',
  });
  const report = analyzeAppIsolation(root);
  assert.equal(report.filesScanned, 3);
  assert.deepEqual(report.violations, [
    { from: 'game-map/src/battle/entry.js', to: 'game-map/src/explore/entry.js', fromMode: 'game', toMode: 'explore' },
    { from: 'game-map/src/explore/entry.js', to: 'game-map/src/battle/entry.js', fromMode: 'explore', toMode: 'game' },
    { from: 'game-map/src/explore/entry.js', to: 'game-mode/src/entry.mjs', fromMode: 'explore', toMode: 'game' },
    { from: 'game-mode/src/entry.mjs', to: 'game-map/src/explore/entry.js', fromMode: 'game', toMode: 'explore' },
  ]);
  const run = spawnSync(process.execPath, [checker], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /game-map\/src\/explore\/entry\.js \(explore\) → game-mode\/src\/entry\.mjs \(game\)/u);
});

test('follows the layers for starts and shared modules, including JSON sidecars', t => {
  const root = fixture(t, {
    'game-map/src/mapped/change-mode.js': 'import "../explore"; import "../battle/scene.js";',
    'game-map/src/explore/index.js': 'import "../battle/host"; import "../shared/map.js";',
    'game-map/src/battle/host.js': '',
    'game-map/src/battle/navigation-avoid.js': 'import spots from "./navigation-avoid.json" with { type: "json" };',
    'game-map/src/battle/navigation-avoid.json': '{}',
    'game-map/src/battle/scene.js': 'import "./host.js"; import "../shared/map.js";',
    'game-map/src/shared/map.js': '',
  });
  const { violations, coupling } = analyzeAppIsolation(root);
  assert.deepEqual(violations, []);
  assert.deepEqual(coupling.starts, [{ file: 'game-map/src/mapped/change-mode.js', imports: {
    common: [], explore: ['game-map/src/explore/index.js'], game: ['game-map/src/battle/scene.js'], app: [],
  } }]);
  assert.deepEqual(coupling.common, [
    { file: 'game-map/src/battle/host.js', usedBy: ['explore', 'game'], inModeFolder: true },
    { file: 'game-map/src/shared/map.js', usedBy: ['explore', 'game'], inModeFolder: false },
  ]);
});

test('rejects static dependencies on starts from modes and on modes from common', t => {
  const root = fixture(t, {
    'game-map/src/explore/entry.js': 'import "../mapped/change-mode.js";',
    'game-map/src/mapped/change-mode.js': '',
    'game-map/src/shared/map.js': 'export * from "../explore/entry.js";',
    'game-map/src/battle/scene.js': 'import "../explore/places.json" with { type: "json" };',
    'game-map/src/explore/places.json': '{}',
  });
  assert.deepEqual(analyzeAppIsolation(root).violations.map(({ fromMode, toMode }) => [fromMode, toMode]), [
    ['game', 'explore'], ['explore', 'app'], ['common', 'explore'],
  ]);
});

test('parses static dependencies without evaluating code, comments, strings, regexes or dynamic imports', t => {
  const root = fixture(t, {
    'game-map/src/explore/entry.js': [
      '// import "../battle/scene.js";',
      '/* export * from "../battle/scene.js"; */',
      'const text = `import "../battle/scene.js"; ${`nested ${1}`}`;',
      String.raw`const pattern = /import "\.\.\/battle\/scene\.js"/;`,
      'const string = \'export * from "../battle/scene.js";\';',
      'const lazy = () => import("../battle/scene.js");',
      'const here = import.meta.url;',
      'throw new Error("product code must not run");',
    ].join('\n'),
    'game-map/src/battle/scene.js': '',
    'game-map/src/battle/scene.test.js': 'import "../explore/entry.js";',
    'game-map/src/battle/scene.fixture.js': 'import "../explore/entry.js";',
  });
  const { filesScanned, violations } = analyzeAppIsolation(root);
  assert.equal(filesScanned, 2);
  assert.deepEqual(violations, []);
});

test('manifest CLI exits successfully for clean paths and fails on a leak', t => {
  const root = fixture(t, {
    'game-map/src/explore/entry.js': '',
    'clean.json': '["game-map/cities/seoul/tiles/index.json"]',
    'leak.json': '["ko/seoul/gangnam.html"]',
  });
  const run = name => spawnSync(process.execPath, [checker, '--manifest', 'battle', name], { cwd: root, encoding: 'utf8' });
  const clean = run('clean.json');
  assert.equal(clean.status, 0, clean.stderr);
  const leak = run('leak.json');
  assert.equal(leak.status, 1);
  assert.match(leak.stderr, /ko\/seoul\/gangnam\.html/u);
});
