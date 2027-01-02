import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { analyzeAppIsolation, analyzeModuleBoundaries, checkBundleManifest } from './check-app-isolation.mjs';
import { isProductModuleFile, moduleAllowed, moduleOf, tenModules } from './map-structure/layers.mjs';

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
  const files = coupling.starts.map(({ file }) => file);
  for (const entry of ['main.js', 'explore-entry.js', 'battle-entry.js']) assert.ok(files.includes('game-map/src/' + entry));
  assert.ok(coupling.starts.every(({ imports }) => !imports.game.length && !imports.explore.length));
  assert.equal(coupling.common.some(({ file }) => file === 'game-map/src/battle/host.js'), false);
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

test('separates app composition from shared modules, including JSON sidecars', t => {
  const root = fixture(t, {
    'game-map/src/explore-entry.js': 'import "./explore"; import "./shared/map.js";',
    'game-map/src/battle-entry.js': 'import "./battle/scene.js";',
    'game-map/src/explore/index.js': 'import "../battle/host"; import "../shared/map.js";',
    'game-map/src/battle/host.js': '',
    'game-map/src/battle/navigation-avoid.js': 'import spots from "./navigation-avoid.json" with { type: "json" };',
    'game-map/src/battle/navigation-avoid.json': '{}',
    'game-map/src/battle/scene.js': 'import "./host.js"; import "../shared/map.js";',
    'game-map/src/shared/map.js': '',
  });
  const { violations, coupling } = analyzeAppIsolation(root);
  assert.deepEqual(violations.map(({ from, to }) => [from, to]), [['game-map/src/explore/index.js', 'game-map/src/battle/host.js']]);
  assert.deepEqual(coupling.starts.map(({ file, imports }) => [file, imports.explore, imports.game]), [
    ['game-map/src/battle-entry.js', [], ['game-map/src/battle/scene.js']],
    ['game-map/src/explore-entry.js', ['game-map/src/explore/index.js'], []],
  ]);
  assert.deepEqual(coupling.common.map(({ file }) => file), ['game-map/src/shared/map.js']);
});

test('rejects static dependencies on starts from modes and on modes from common', t => {
  const root = fixture(t, {
    'game-map/src/explore/entry.js': 'import "../explore-entry.js";',
    'game-map/src/explore-entry.js': '',
    'game-map/src/shared/map.js': 'export * from "../explore/entry.js";',
    'game-map/src/battle/scene.js': 'import "../explore/places.json" with { type: "json" };',
    'game-map/src/explore/places.json': '{}',
  });
  assert.deepEqual(analyzeAppIsolation(root).violations.map(({ fromMode, toMode }) => [fromMode, toMode]), [
    ['game', 'explore'], ['explore', 'explore-app'], ['common', 'explore'],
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

const map = 'game-map/src/';
const game = 'game-mode/src/';
const withoutLegacy = { allowlist: [] };

test('owns source files and sidecars by exception before applying folder defaults', t => {
  const ownership = {
    'explore-app': [map + 'explore-entry.js'],
    'battle-app': [map + 'battle-entry.js'],
    'entry-shell': [map + 'boot.inc', map + 'main.js', map + 'mapped/home-flight.js'],
    'platform-ports': [map + 'pick-list.css', map + 'shared/copy/index.js', map + 'shared/frame-sample.js', game + 'audio/mix.js'],
    'map-core': [
      map + 'mapped/opening/start.js', map + 'world-real/map.js', map + 'shared/draw-rules.js', map + 'terrain.js', game + 'reuse-pool.js', map + 'mapped/timeline.css',
      map + 'shared/astc.js', map + 'shared/draw-profiles/battle.js', map + 'shared/draw-profiles/explore.js',
      map + 'mapped/receive-tiles.js', map + 'mapped/pixel-projection.js', map + 'mapped/roof-grid.js', map + 'mapped/ad-ports.js', map + 'mapped/board-kind.js',
    ],
    ads: [map + 'ads/sites.js', map + 'ads/register.js', map + 'pixel-real/ad-flight.js', map + 'pixel-real/ads.js', map + 'world-real/map/billboards.js'],
    'explore-core': [
      map + 'pixel-real/globe.js', map + 'explore/events/data.js', map + 'mapped/course-tiles.js',
      map + 'world-real/map/tour-walks.js', map + 'world-real/map/explore-tools.js',
      map + 'mapped/moving-routes.js', map + 'mapped/moving-routes.json', map + 'pixel-real/moving.js', map + 'world-real/explore-life.js', map + 'world-real/moving-looks.js',
      map + 'world-real/trains.js', map + 'world-real/ferries.js', map + 'world-real/water-jets.js', map + 'explore/courses/find.js', map + 'explore/courses/courses-gwangju.json', 'public/source-reader/history.mjs', 'public/source-reader/reader.mjs',
    ],
    'explore-ui': [map + 'explore/courses/courses.css', map + 'shared/copy/explore/ja.js', map + 'shared/copy/explore/register.js', map + 'explore/page.js', map + 'explore/walk/look.js'],
    'battle-core': [
      map + 'shared/draw-battle.js', map + 'battle/argos/rules.json', map + 'battle/argos/state.js',
      map + 'battle/roads/seat.js', map + 'battle/player-loadout.json', game + 'effects/flash.js',
      map + 'battle/session-step.js', game + 'field/frame-step.js',
    ],
    'battle-ui': [
      map + 'shared/copy/more/ja.js', map + 'shared/copy/more/register.js', map + 'battle/argos/original/page.txt',
      map + 'battle/on-page/plan.js', map + 'cheat/index.js', game + 'main.js',
      map + 'battle/index.js', map + 'battle/on-map/index.js', game + 'frame.js',
      map + 'battle/argos/story.js', map + 'battle/operation/log.js',
    ],
    'enemy-rules': [map + 'battle/roads/spawns.js', map + 'battle/approach.js', game + 'enemies/jet-path.js'],
    'enemy-assets': [map + 'battle/unit-preparation.js', map + 'battle/wreck-track-view.js', game + 'effects/falling-wrecks.js', game + 'enemies/units/one.json'],
    'player-kit': [
      map + 'battle/breach.js', map + 'battle/precision-strike.js', map + 'battle/salvo-art.js', map + 'battle/escort-slim.json',
      map + 'battle/player-shape.json', game + 'escort/march/seat.js', game + 'textures/armor-pbr.js',
    ],
  };
  const files = Object.fromEntries(Object.values(ownership).flat().map(file => [file, '']));
  files[map + 'battle/scene.test.js'] = 'this is not parsed';
  files[game + 'field/state.fixture.mjs'] = 'this is not parsed';
  const root = fixture(t, files);
  for (const [owner, paths] of Object.entries(ownership)) {
    for (const path of paths) assert.equal(moduleOf(path), owner, path);
  }
  assert.equal(isProductModuleFile(map + 'battle/scene.test.js'), false);
  assert.equal(moduleOf(game + 'field/state.fixture.mjs'), undefined);
  assert.deepEqual(analyzeModuleBoundaries(root, withoutLegacy).moduleCounts,
    Object.fromEntries(Object.entries(ownership).map(([owner, paths]) => [owner, paths.length])));
});

test('assigns all shared rendering primitives to map-core', () => {
  const names = [
    'three', 'merge', 'coarse', 'fade-paint', 'stage', 'effect-view',
    'unit-draw-list', 'unit-draw-pose', 'unit-draw-sight', 'standing',
    'billows', 'effect-rows', 'glow', 'lens-sight', 'pose-paint', 'puff-rim', 'slim-list',
  ];
  for (const name of names) assert.equal(moduleOf(map + 'render/' + name + '.js'), 'map-core', name);
});

test('rejects static and dynamic enemy asset imports into the battle modules', t => {
  const from = map + 'battle/unit-draw.js';
  const targets = [map + 'battle/scene.js', game + 'enemies/combat.js', map + 'battle/player-draw.js'];
  const statements = targets.flatMap(path => [`import '/${path}';`, `import('/${path}');`]);
  const files = Object.fromEntries(targets.map(path => [path, '']));
  const root = fixture(t, { ...files, [from]: statements.join('\n') });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  const seen = newViolations.map(edge => [edge.from, edge.to, edge.kind]);
  const expected = targets.flatMap(to => [[from, to, 'static'], [from, to, 'dynamic']]);
  assert.deepEqual(seen.sort(), expected.sort());
});

test('shared rendering preserves point light attenuation and color until battle patches them once', () => {
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { ShaderChunk } from 'three';
    const key = 'lights_pars_begin';
    const attenuation = text => text.slice(text.indexOf('float getDistanceAttenuation('), text.indexOf('float getSpotAttenuation('));
    const colorPatch = 'light.color = pointLight.color * PI;';
    let text = ShaderChunk[key], patches = 0;
    Object.defineProperty(ShaderChunk, key, {
      get: () => text,
      set: value => { if (value.includes(colorPatch)) patches++; text = value; },
    });
    const original = text;
    const render = await import('./game-map/src/render/three.js');
    assert.equal(attenuation(text), attenuation(original));
    assert.ok(text.includes('light.color = pointLight.color;'));
    assert.ok(text.includes('#ifndef FRAME_SHARED'));
    assert.equal(patches, 0);
    const entry = './game-map/src/battle/three.js';
    const battle = await import(entry);
    await import(entry);
    assert.equal(patches, 1);
    assert.notEqual(attenuation(text), attenuation(original));
    assert.equal(text.match(/light\\.color = pointLight\\.color \\* PI;/g)?.length, 1);
    assert.equal(battle.lit, render.lit);
  `], { cwd: repo, encoding: 'utf8' });
  assert.equal(child.status, 0, child.error?.message ?? child.stderr);
});

test('checks every pair in the 10-module DAG and the temporary entry shell against real imports', t => {
  const owners = {
    'platform-ports': [map + 'shared/from.js', map + 'shared/to.js'],
    'enemy-rules': [map + 'battle/approach.js', map + 'battle/detour.js'],
    'map-core': [map + 'mapped/from.js', map + 'mapped/to.js'],
    ads: [map + 'ads/from.js', map + 'ads/to.js'],
    'explore-core': [map + 'explore/from.js', map + 'explore/to.js'],
    'explore-ui': [map + 'explore/walk/from.js', map + 'explore/walk/to.js'],
    'enemy-assets': [map + 'battle/unit-from.js', map + 'battle/unit-to.js'],
    'player-kit': [map + 'battle/player-from.js', map + 'battle/player-to.js'],
    'battle-core': [map + 'battle/from.js', map + 'battle/to.js'],
    'battle-ui': [map + 'battle/command/from.js', map + 'battle/command/to.js'],
    'entry-shell': [map + 'boot.js', map + 'main.js'],
    'explore-app': [map + 'explore-entry.js', map + 'explore-entry.js'],
    'battle-app': [map + 'battle-entry.js', map + 'battle-entry.js'],
  };
  const allowed = {
    'platform-ports': [],
    'enemy-rules': [],
    'map-core': ['platform-ports'],
    ads: ['map-core', 'platform-ports'],
    'explore-core': ['map-core', 'platform-ports'],
    'explore-ui': ['explore-core', 'map-core', 'platform-ports'],
    'enemy-assets': ['map-core', 'platform-ports'],
    'player-kit': ['map-core', 'platform-ports'],
    'battle-core': ['enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports'],
    'battle-ui': ['battle-core', 'enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports'],
    'entry-shell': ['map-core', 'platform-ports', 'ads'],
    'explore-app': ['explore-core', 'explore-ui', 'map-core', 'platform-ports', 'ads'],
    'battle-app': ['battle-core', 'battle-ui', 'enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports', 'ads'],
  };
  assert.deepEqual([...tenModules].sort(), Object.keys(owners).filter(name => !['entry-shell', 'explore-app', 'battle-app'].includes(name)).sort());
  assert.deepEqual(moduleAllowed, allowed);
  const files = {};
  const denied = [];
  for (const [fromModule, [from, to]] of Object.entries(owners)) {
    files[to] = '';
    files[from] = Object.entries(owners).map(([toModule, [, target]]) => {
      if (toModule !== fromModule && !allowed[fromModule].includes(toModule)) denied.push(from + ' → ' + target);
      return `import '/${target}';`;
    }).join('\n');
  }
  const { newViolations, dependencies, unowned, unresolvable } = analyzeModuleBoundaries(fixture(t, files), withoutLegacy);
  assert.equal(dependencies.length, 169);
  assert.deepEqual(newViolations.map(({ from, to }) => from + ' → ' + to).sort(), denied.sort());
  assert.deepEqual(unowned, []);
  assert.deepEqual(unresolvable, []);
});

test('resolves re-exports, dynamic imports, workers, glob arrays, JSON and CSS without executing JS', t => {
  const root = fixture(t, {
    [map + 'explore/entry.js']: [
      'export * from "../battle/reexport";',
      'export { used } from "../battle/run?raw";',
      'import "../battle/battle.css";',
      'import payload from "/src/battle/data.json" with { type: "json" };',
      'const later = () => import(`../battle/dynamic.mjs`);',
      'new Worker(new URL("../battle/work/index.js", import.meta.url), { type: "module" });',
      'new Worker(new URL("worker.js", import.meta.url));',
      'import.meta.glob(["../battle/load/**/*.{js,json}", "!../battle/load/**/skip.js"], { eager: true });',
      'import.meta.glob("/game-map/src/battle/load/a.js");',
      '// import("../battle/comment.js");',
      'const text = "import.meta.glob(\'../battle/string.js\')";',
      String.raw`const pattern = /import\("..\/battle\/regex.js"\)/;`,
      'throw new Error("do not execute");',
    ].join('\n'),
    [map + 'battle/reexport/index.mjs']: '',
    [map + 'battle/run.mjs']: 'export const used = true;',
    [map + 'battle/battle.css']: '',
    [map + 'battle/data.json']: '{}',
    [map + 'battle/dynamic.mjs']: '',
    [map + 'battle/work/index.js']: '',
    [map + 'explore/worker.js']: '',
    [map + 'battle/load/a.js']: '',
    [map + 'battle/load/sub/b.json']: '{}',
    [map + 'battle/load/sub/skip.js']: '',
  });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(newViolations.map(({ to, kind, count }) => [to.slice(map.length), kind, count]), [
    ['battle/reexport/index.mjs', 'static', 1],
    ['battle/run.mjs', 'static', 1],
    ['battle/battle.css', 'static', 1],
    ['battle/data.json', 'static', 1],
    ['battle/dynamic.mjs', 'dynamic', 1],
    ['battle/work/index.js', 'worker', 1],
    ['battle/load/a.js', 'glob', 2],
    ['battle/load/sub/b.json', 'glob', 1],
  ]);
});

test('checks workspace package specifiers against module boundaries, cycles and test files', t => {
  const from = map + 'explore/entry.js';
  const scene = map + 'battle/scene.js';
  const testFile = map + 'battle/scene.test.js';
  const guns = game + 'weapons/guns.js';
  const root = fixture(t, {
    'package.json': '{"workspaces":["game-map","game-mode"]}',
    'game-map/package.json': '{"name":"locationquest-game-maps"}',
    'game-mode/package.json': JSON.stringify({
      name: '@workspace/combat', main: 'src/weapons/guns.js', exports: { './guns': { import: './src/weapons/guns.js' } },
    }),
    [from]: [
      'import "locationquest-game-maps/src/battle/scene.js";',
      'import "local-map-alias/src/battle/scene.js";',
      'import("locationquest-game-maps/src/battle/scene.test.js?raw");',
      'import "@workspace/combat/src/weapons/guns.js";',
      'import "@workspace/combat/guns";',
      'export * from "@workspace/combat";',
    ].join('\n'),
    [scene]: 'import "locationquest-game-maps/src/explore/entry.js";',
    [testFile]: 'invalid JS here',
    [guns]: '',
  });
  mkdirSync(join(root, 'node_modules'), { recursive: true });
  symlinkSync(join(root, 'game-map'), join(root, 'node_modules/local-map-alias'), 'junction');
  const { newViolations, unresolvable, testImports, cycles } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(newViolations.map(({ from, to, count }) => [from, to, count]), [
    [scene, from, 1], [from, scene, 2], [from, guns, 3],
  ]);
  assert.deepEqual(testImports.map(({ from, to }) => [from, to]), [[from, testFile]]);
  assert.deepEqual(cycles, [[scene, from, scene], ['battle-core', 'explore-core', 'battle-core']]);
});

test('checks quoted and url CSS imports and skips commented out imports', t => {
  const courses = map + 'explore/courses/courses.css';
  const battle = map + 'battle/battle.css';
  const root = fixture(t, {
    [courses]: [
      '/* @import "../../battle/absent.css";',
      '   @import url("../../battle/battle.css"); */',
      '@import "../../battle/battle.css";',
      "@import '/game-map/src/battle/battle.css' layer(battle);",
      '@import URL(../../battle/battle.css) screen;',
      '@import url(/* gap */"/src/battle/battle.css");',
      '@import url("/src/explore.css");',
      '@import "./theme.fixture.css";',
      'body::after { content: "@import url(ignored.css)"; }',
    ].join('\n'),
    [battle]: '',
    [map + 'explore.css']: '@import "explore/courses/courses.css";',
    [map + 'explore/courses/theme.fixture.css']: '',
  });
  const { newViolations, unresolvable, dependencies, testImports, cycles } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(newViolations.map(({ from, to, kind, line, count }) => [from, to, kind, line, count]), [
    [courses, battle, 'css-import', 3, 4],
  ]);
  assert.deepEqual(dependencies.filter(({ to }) => to === battle).map(({ line }) => line), [3, 4, 5, 6]);
  assert.deepEqual(testImports.map(({ to }) => to), [map + 'explore/courses/theme.fixture.css']);
  assert.deepEqual(cycles, [[map + 'explore.css', courses, map + 'explore.css']]);
});

test('rejects enemy imports from npm and resolves the two Vite aliases', t => {
  const root = fixture(t, {
    [game + 'enemies/combat.js']: [
      'import "three"; import "three/examples/example.js"; import "node:fs";',
      'import "../compat/three.js"; import "../scene.js"; import "../compat/three.js?raw";',
      'import "./assets.js"; import "../../../src/shared/helpers.mjs"; export { notAHost } from "./jet-path.js";',
    ].join('\n'),
    'node_modules/three/package.json': '{"exports":{".":"./index.js","./examples/example.js":"./example.js"}}',
    'node_modules/three/index.js': '',
    'node_modules/three/example.js': '',
    [game + 'compat/three.js']: '',
    [game + 'enemies/assets.js']: '',
    [game + 'enemies/jet-path.js']: 'export const notAHost = { document: 1 }.document;',
    [map + 'render/three.js']: '',
    [map + 'battle/scene.js']: '',
    [map + 'battle/roads/spawns.js']: 'document.body.focus(); globalThis["WebGL2RenderingContext"];',
    'src/shared/helpers.mjs': '',
  });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  assert.equal(newViolations.find(edge => edge.to === 'src/shared/helpers.mjs').toModule, 'external');
  assert.deepEqual(newViolations.map(({ to, kind }) => [to, kind]), [
    ['document.body.focus()', 'host'], ['WebGL2RenderingContext', 'host'],
    ['three', 'static'], ['three/examples/example.js', 'static'], ['node:fs', 'static'],
    [map + 'render/three.js', 'static'], [map + 'battle/scene.js', 'static'],
    [game + 'compat/three.js', 'static'], [game + 'enemies/assets.js', 'static'], ['src/shared/helpers.mjs', 'static'],
  ]);
});

test('rejects enemy rules using DOM, storage and audio APIs directly or through browser globals', t => {
  const from = map + 'battle/approach.js';
  const root = fixture(t, { [from]: '' });
  const cases = [
    ['new Image()', 'Image'], ['new Audio()', 'Audio'], ['new DOMParser()', 'DOMParser'],
    ['getComputedStyle(el)', 'getComputedStyle'], ['globalThis.fetch(url)', 'fetch'],
    ...[
      'XMLHttpRequest', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'HTMLElement',
      'performance', 'location', 'setTimeout', 'setInterval',
      'CanvasRenderingContext2D', 'WebGLRenderingContext', 'WebGL2RenderingContext',
      'AudioContext', 'webkitAudioContext', 'localStorage', 'sessionStorage', 'indexedDB',
    ].map(name => [`void ${name}`, name]),
    ['const { document: doc } = globalThis', 'document'],
    ['const { document } = globalThis', 'document'],
    ['const { ["Image"]: Picture } = self', 'Image'],
    ['const { indexedDB: db } = window', 'indexedDB'],
    ['let doc; ({ "document": doc } = self)', 'document'],
    ['globalThis["document"]', 'document'], ['self.document', 'document'],
    ['window["sessionStorage"]', 'sessionStorage'],
  ];
  for (const [source, target] of cases) {
    writeFileSync(join(root, from), source);
    const { newViolations, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
    assert.deepEqual(unresolvable, [], source);
    assert.ok(newViolations.some(({ kind, to }) => kind === 'host' && to === target), source);
  }
  writeFileSync(join(root, from), 'const state = { document: 1, Image: 2 }; const { document: doc } = state; state.Image;');
  assert.deepEqual(analyzeModuleBoundaries(root, withoutLegacy).newViolations, []);
});

test('fails on actual file cycles and on new module cycles through different files', t => {
  const root = fixture(t, {
    [map + 'mapped/a.js']: 'import "./b.js";',
    [map + 'mapped/b.js']: 'const lazy = () => import("./a.js");',
    [map + 'ads/sites.js']: 'import "../mapped/tile.js";',
    [map + 'mapped/ads.js']: 'import "../ads/catalog.js";',
    [map + 'mapped/tile.js']: '',
    [map + 'ads/catalog.js']: '',
  });
  const result = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(result.cycles, [
    [map + 'mapped/a.js', map + 'mapped/b.js', map + 'mapped/a.js'],
    ['ads', 'map-core', 'ads'],
  ]);
  const allowlist = [{ from: map + 'mapped/ads.js', to: map + 'ads/catalog.js', kind: 'static', step: 2, count: 1 }];
  assert.deepEqual(analyzeModuleBoundaries(root, { allowlist }).cycles, result.cycles.slice(0, 1));
  writeFileSync(join(root, map + 'ads/catalog.js'), 'import "../mapped/ads.js";');
  const withDeferredFileCycle = analyzeModuleBoundaries(root, { allowlist });
  assert.equal(withDeferredFileCycle.cycles.length, 2);
  assert.deepEqual(withDeferredFileCycle.newViolations, []);
});

test('matches legacy entries by importer, target, kind and occurrence count', t => {
  const from = map + 'mapped/cache.js';
  const first = map + 'explore/a.js';
  const second = map + 'explore/b.js';
  const root = fixture(t, {
    [from]: 'import "../explore/a.js"; export * from "../explore/a.js";',
    [first]: '', [second]: '',
  });
  const options = { allowlist: [{ from, to: first, kind: 'static', step: 2, count: 2 }] };
  const analyze = () => analyzeModuleBoundaries(root, options);
  assert.deepEqual(analyze().newViolations, []);
  assert.deepEqual(analyze().staleAllowlist, []);
  assert.equal(analyze().legacyViolations[2][0].count, 2);
  assert.throws(() => analyzeModuleBoundaries(root, { allowlist: [...options.allowlist, ...options.allowlist] }),
    /유예 목록에 같은 연결을 두 번/u);

  writeFileSync(join(root, from), 'import "../explore/a.js"; import "../explore/b.js";');
  assert.deepEqual(analyze().newViolations.map(({ to, count }) => [to, count]), [[second, 1]]);
  assert.deepEqual(analyze().staleAllowlist.map(({ to, count }) => [to, count]), [[first, 1]]);

  writeFileSync(join(root, from), 'import "../explore/a.js"; import("../explore/a.js");');
  assert.deepEqual(analyze().newViolations.map(({ to, kind }) => [to, kind]), [[first, 'dynamic']]);
  assert.equal(analyze().staleAllowlist.length, 1);

  writeFileSync(join(root, from), 'import "../explore/a.js"; import "../explore/a.js"; import "../explore/a.js";');
  assert.equal(analyze().newViolations[0].count, 1);
  assert.deepEqual(analyze().staleAllowlist, []);

  writeFileSync(join(root, from), '');
  assert.equal(analyze().staleAllowlist[0].count, 2);
});

test('rejects invalid legacy occurrence counts', t => {
  const root = fixture(t, {});
  const entry = { from: map + 'mapped/cache.js', to: map + 'explore/a.js', kind: 'static', step: 2 };
  for (const count of [0, -1, NaN, 1.5, Infinity, '1']) {
    assert.throws(() => analyzeModuleBoundaries(root, { allowlist: [{ ...entry, count }] }),
      /유예 횟수는 양의 정수여야 합니다/u, String(count));
  }
});

test('reports unowned files, test imports and unknown paths while preserving the optional far-light glob', t => {
  const root = fixture(t, {
    [map + 'cheat/gate/acts.js']: [
      'import.meta.glob("../../world-real/far-light.js", { eager: true });',
      'import.meta.glob("../../world-real/missing.js", { eager: true });',
      'import.meta.glob(runtimePatterns);',
    ].join('\n'),
    [map + 'mapped/shadow.js']: [
      'import "../battle/run.test.js";',
      'import "../battle/fixture/state.mjs?raw";',
      'import "../unregistered/file.js";',
      'import("./missing.js");',
      'import(`./${runtime}.js`);',
      'import "missing-module-fixture";',
      'new Worker(new URL(runtime, import.meta.url));',
    ].join('\n'),
    [map + 'battle/run.test.js']: 'invalid JS here',
    [map + 'battle/fixture/state.mjs']: 'invalid JS here',
    [map + 'unregistered/file.js']: '',
    [map + 'mapped/unknown.ts']: '',
    [game + 'audio/unclassified.js']: '',
  });
  const { unowned, testImports, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unowned, [map + 'mapped/unknown.ts', map + 'unregistered/file.js', game + 'audio/unclassified.js']);
  assert.deepEqual(testImports.map(({ to }) => to), [map + 'battle/run.test.js', map + 'battle/fixture/state.mjs']);
  assert.deepEqual(unresolvable.map(({ kind, specifier }) => [kind, specifier]), [
    ['glob', '../../world-real/missing.js'],
    ['glob', 'import.meta.glob(runtimePatterns)'],
    ['dynamic', './missing.js'],
    ['dynamic', 'import(`./${runtime}.js`)'],
    ['static', 'missing-module-fixture'],
    ['worker', 'new Worker(new URL(runtime, import.meta.url))'],
  ]);

  const run = spawnSync(process.execPath, [checker, '--modules'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /소유 모듈 없음 game-map\/src\/unregistered\/file\.js/u);
  assert.match(run.stderr, /제품에서 시험 파일 참조/u);
  assert.doesNotMatch(run.stderr, /far-light/u);

  writeFileSync(join(root, map + 'cheat/gate/acts.js'),
    'import.meta.glob("../../world-real/far-light.js"); import.meta.glob("../../world-real/far-light.js");');
  const duplicate = analyzeModuleBoundaries(root, withoutLegacy).unresolvable;
  assert.equal(duplicate.filter(({ specifier }) => specifier === '../../world-real/far-light.js').length, 1);
});

test('blocks battle core from importing frame, session and Argos UI while allowing UI composition', t => {
  const battle = map + 'battle/';
  const frame = game + 'field/frame-step.js', panel = game + 'ui/panel.js';
  const step = battle + 'session-step.js', hud = battle + 'hud.js';
  const session = battle + 'on-map/session.js', index = battle + 'index.js';
  const state = battle + 'argos/state.js', ticker = battle + 'copy/ticker.js', story = battle + 'argos/story.js';
  const root = fixture(t, {
    [frame]: 'import "../ui/panel.js";',
    [step]: 'const loadHud = () => import("./hud.js");',
    [session]: 'import "../index.js";',
    [state]: 'import "../copy/ticker.js";',
    [story]: 'import "./state.js";',
    [panel]: '', [hud]: '', [index]: '', [ticker]: '',
  });
  const { newViolations, dependencies, unowned, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(newViolations.map(({ from, to, kind }) => `${kind} ${from} → ${to}`).sort(), [
    `static ${frame} → ${panel}`,
    `dynamic ${step} → ${hud}`,
    `static ${session} → ${index}`,
    `static ${state} → ${ticker}`,
  ].sort());
  assert.ok(dependencies.some(({ from, to, kind }) => from === story && to === state && kind === 'static'));
  assert.deepEqual(unowned, []);
  assert.deepEqual(unresolvable, []);
});

test('the live repository has no forbidden edges with either default or empty baselines', () => {
  for (const result of [analyzeModuleBoundaries(repo), analyzeModuleBoundaries(repo, withoutLegacy)]) {
    for (const key of [
      'newViolations', 'staleAllowlist', 'unowned', 'cycles', 'unresolvable',
      'testImports', 'entryViolations', 'legacyHostAccess',
    ]) assert.deepEqual(result[key], [], key);
    assert.deepEqual(result.legacyViolations, { 2: [], 3: [] });
    for (const owner of tenModules) assert.ok(result.moduleCounts[owner] > 0, owner);
    assert.deepEqual(result.dependencies.filter(edge =>
      edge.fromModule === 'player-kit' &&
      !['player-kit', 'map-core', 'platform-ports', 'external'].includes(edge.toModule)
    ), []);
    assert.deepEqual(result.dependencies.filter(edge =>
      edge.fromModule === 'enemy-rules' && edge.toModule !== 'enemy-rules'
    ), []);
  }
});

test('owns player ports and their adapters in the correct modules', () => {
  const ownership = {
    'player-kit': [
      map + 'battle/precision-flight.js', map + 'battle/player-copy.js',
      game + 'tank/state-port.js', game + 'tank/scene-port.js', game + 'tank/drive-port.js',
      game + 'weapons/fire-port.js', game + 'escort/escort-port.js', game + 'escort/march/road-port.js',
    ],
    'battle-core': [
      map + 'battle/march-links.js',
      game + 'field/player-start.js', game + 'field/player-state.js', game + 'field/player-load.js',
    ],
    'battle-ui': [map + 'battle/copy/player.js', game + 'ui/player-controls.js'],
  };
  for (const [owner, paths] of Object.entries(ownership)) {
    for (const path of paths) assert.equal(moduleOf(path), owner, path);
  }
});

test('rejects static and dynamic player-kit imports of battle and enemy modules', t => {
  const from = game + 'weapons/fire-port.js';
  const targets = [
    [game + 'field/player-load.js', 'battle-core'],
    [game + 'ui/player-controls.js', 'battle-ui'],
    [game + 'enemies/combat.js', 'enemy-rules'],
    [game + 'enemies/assets.js', 'enemy-assets'],
  ];
  const root = fixture(t, {
    ...Object.fromEntries(targets.map(([path]) => [path, ''])),
    [from]: targets.flatMap(([path]) => [
      `import '/${path}';`, `import('/${path}');`,
    ]).join('\n'),
  });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(
    newViolations.map(edge => [edge.from, edge.fromModule, edge.to, edge.toModule, edge.kind]).sort(),
    targets.flatMap(([path, owner]) => ['static', 'dynamic'].map(kind => [from, 'player-kit', path, owner, kind])).sort(),
  );
});

test('reports an AS-03 flight dependency on the enemy jet path as a new violation', t => {
  const from = map + 'battle/precision-flight.js', to = game + 'enemies/jet-path.js';
  const root = fixture(t, {
    [from]: `import { jetPath, jetPose } from '/${to}';`,
    [to]: '',
  });
  assert.deepEqual(analyzeModuleBoundaries(root).newViolations, [{
    from, to, fromModule: 'player-kit', toModule: 'enemy-rules', kind: 'static', line: 1, count: 1,
  }]);
});

test('rejects the former tank hull scene import after applying the map Vite alias', t => {
  const from = game + 'tank/hull.js', to = map + 'battle/scene.js';
  const root = fixture(t, {
    [from]: 'import { scene } from "../scene.js";',
    [game + 'scene.js']: '',
    [to]: '',
  });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(newViolations, [{
    from, to, fromModule: 'player-kit', toModule: 'battle-core', kind: 'static', line: 1, count: 1,
  }]);
});

test('checks all HTML roots through shared modules, dynamic imports, worker URLs, and CSS imports', t => {
  const root = fixture(t, {
    'game-map/explore.html': '<link rel="stylesheet" href="/src/shared/page.css"><script type="module" src="/src/explore-entry.js"></script><script src="/src/mapped/also.js" type="module"></script>',
    'game-map/battle.html': '<script type="module" src="/src/battle-entry.js"></script>',
    [map + 'explore-entry.js']: 'import("./shared/bridge.js");',
    [map + 'shared/bridge.js']: 'export * from "../battle/host.js";',
    [map + 'shared/page.css']: '@import "./another.css";',
    [map + 'shared/another.css']: '@import "../battle/battle.css";',
    [map + 'battle/battle.css']: '',
    [map + 'battle/host.js']: '',
    [map + 'mapped/also.js']: 'import("./extra.js");',
    [map + 'mapped/extra.js']: 'new Worker(new URL("../battle/roads/worker.js", import.meta.url));',
    [map + 'battle/roads/worker.js']: '',
    [map + 'battle-entry.js']: 'import "./mapped/tile.js";',
    [map + 'mapped/tile.js']: 'import("../pixel-real/map.js");',
    [map + 'pixel-real/map.js']: '',
  });
  const { entryViolations } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(entryViolations, [
    ['game-map/explore.html', map + 'shared/page.css', map + 'shared/another.css', map + 'battle/battle.css'],
    ['game-map/explore.html', map + 'explore-entry.js', map + 'shared/bridge.js', map + 'battle/host.js'],
    ['game-map/explore.html', map + 'mapped/also.js', map + 'mapped/extra.js', map + 'battle/roads/worker.js'],
    ['game-map/battle.html', map + 'battle-entry.js', map + 'mapped/tile.js', map + 'pixel-real/map.js'],
  ]);
});

test('keeps all 19 rule files in enemy-rules', () => {
  const mapRules = [
    'waves', 'approach', 'detour', 'roads/attackers', 'roads/blocked', 'roads/drive',
    'roads/fly', 'roads/level', 'roads/retire', 'roads/spawns', 'roads/spots',
  ];
  const gameRules = ['combat', 'crush', 'floors', 'gunfire', 'jet-path', 'jets', 'step', 'rule-ports'];
  for (const name of mapRules) assert.equal(moduleOf(map + 'battle/' + name + '.js'), 'enemy-rules', name);
  for (const name of gameRules) assert.equal(moduleOf(game + 'enemies/' + name + '.js'), 'enemy-rules', name);
});

test('owns enemy adapters and fighter art in their respective modules', () => {
  for (const name of ['course-waves', 'roads/ports', 'roads/view']) {
    assert.equal(moduleOf(map + 'battle/' + name + '.js'), 'battle-core', name);
  }
  for (const name of ['enemy-ports', 'enemy-impact', 'enemy-fire', 'enemy-flight', 'secondary']) {
    assert.equal(moduleOf(game + 'field/' + name + '.js'), 'battle-core', name);
  }
  assert.equal(moduleOf(game + 'enemies/jet-art.js'), 'enemy-assets');
  assert.equal(moduleOf(game + 'weapons/secondary-port.js'), 'player-kit');
});

test('rules cannot import an adapter statically or dynamically', t => {
  const from = game + 'enemies/rule-ports.js', to = game + 'field/enemy-ports.js';
  const root = fixture(t, {
    [from]: 'import "../field/enemy-ports.js"; import("../field/enemy-ports.js");',
    [to]: '',
  });
  const { newViolations, unresolvable } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(unresolvable, []);
  assert.deepEqual(newViolations.map(edge => [edge.from, edge.to, edge.kind]), [
    [from, to, 'static'], [from, to, 'dynamic'],
  ]);
});

test('the old battle lab DOM lookup is a new host violation', t => {
  const from = map + 'battle/roads/spawns.js';
  const source = "document.body.hasAttribute('data-battle-lab')";
  const root = fixture(t, { [from]: source });
  const { newViolations, legacyHostAccess } = analyzeModuleBoundaries(root, withoutLegacy);
  assert.deepEqual(legacyHostAccess, []);
  assert.deepEqual(newViolations.map(edge => [edge.from, edge.to, edge.kind]), [[from, source, 'host']]);
});
