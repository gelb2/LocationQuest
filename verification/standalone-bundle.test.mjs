import assert from 'node:assert/strict';
import test from 'node:test';
import { appBundles } from '../game-map/tools/app-bundles.mjs';
import { standaloneBundle } from './standalone-bundle.mjs';

test('Vite records dynamic chunks, workers, imported assets and shared chunks for each entry', () => {
  const { plugin, worker } = appBundles();
  plugin.configResolved({ root: '/fixture/game-map', base: '/game-map/' });
  const doc = name => ({ type: 'asset', source: `<script type="module" src="/game-map/assets/${name}.js"></script>` });
  const chunk = ({ modules = {}, imports = [], dynamicImports = [], importedCss = [], importedAssets = [], code = '', isEntry = false } = {}) => ({
    type: 'chunk', modules, imports, dynamicImports, isEntry, code, viteMetadata: { importedCss, importedAssets },
  });
  worker().generateBundle({}, { 'assets/atlas-worker.js': chunk({ imports: ['assets/worker-utils.js'] }) });
  const bundle = {
    'home.html': doc('home'), 'explore.html': doc('explore'), 'battle.html': doc('battle'),
    'assets/home.js': chunk({ isEntry: true, imports: ['assets/common.js'], dynamicImports: ['assets/flyover.js'] }),
    'assets/flyover.js': chunk(),
    'assets/explore.js': chunk({ isEntry: true, imports: ['assets/common.js'], dynamicImports: ['assets/atlas-late.js'], code: 'assets/atlas-worker.js' }),
    'assets/battle.js': chunk({ isEntry: true, imports: ['assets/common.js'], dynamicImports: ['assets/breach-late.js'], importedCss: ['assets/battle.css'] }),
    'assets/atlas-late.js': chunk({ importedAssets: ['assets/pin.webp'] }),
    'assets/breach-late.js': chunk(), 'assets/common.js': chunk(), 'assets/worker-utils.js': chunk(),
    'assets/battle.css': { type: 'asset' }, 'assets/pin.webp': { type: 'asset' },
  };
  const files = new Map();
  plugin.generateBundle.call({ emitFile: file => files.set(file.fileName, JSON.parse(file.source)) }, {}, bundle);
  assert.deepEqual(files.get('home-files.json'), ['assets/common.js', 'assets/flyover.js', 'assets/home.js']);
  assert.deepEqual(files.get('tourism-files.json'), [
    'assets/atlas-late.js', 'assets/atlas-worker.js', 'assets/common.js', 'assets/explore.js', 'assets/pin.webp', 'assets/worker-utils.js',
  ]);
  assert.deepEqual(files.get('battle-files.json'), ['assets/battle.css', 'assets/battle.js', 'assets/breach-late.js', 'assets/common.js', 'battle-prefetch.json']);
  for (const module of ['explore/page.js', 'battle/on-page/page.js']) {
    const path = '/fixture/game-map/src/' + module;
    bundle['assets/flyover.js'].modules[path] = {};
    assert.throws(() => plugin.generateBundle.call({ emitFile() {} }, {}, bundle), error => error.message.includes(module));
    delete bundle['assets/flyover.js'].modules[path];
  }
  for (const name of ['assets/battle.css', 'assets/explore.js']) {
    bundle['assets/flyover.js'].imports = [name];
    assert.throws(() => plugin.generateBundle.call({ emitFile() {} }, {}, bundle), error => error.message.includes(name));
  }
  bundle['assets/flyover.js'].imports = [];
  delete bundle['assets/worker-utils.js'];
  assert.throws(() => plugin.generateBundle.call({ emitFile() {} }, {}, bundle), /atlas-worker\.js.*worker-utils\.js/u);
});

test('a standalone bundle requires both entries and rejects the other mode, non-WebP posters and validation files', () => {
  for (const [mode, entry, leaks] of [
    ['explore', 'explore', ['game-mode/audio/ost/track.m4a', 'game-map/assets/track-a1.ogg', 'game-map/assets/battle-f1.css', 'api/argos-copy.json']],
    ['battle', 'battle', ['game-map/assets/explore-f1.js', 'seoul-events/map.json', 'source-reader/reader.css']],
  ]) {
    const paths = [`game-map/${entry}.html`, 'game-map/home.html', 'game-map/assets/shared.js', 'game-map/entry/seoul.webp'];
    assert.doesNotThrow(() => standaloneBundle(mode, paths));
    assert.throws(() => standaloneBundle(mode, paths.slice(1)), /Missing standalone entry/u);
    assert.throws(() => standaloneBundle(mode, paths.filter(name => name !== 'game-map/home.html')), /Missing standalone entry: game-map\/home.html/u);
    const other = mode === 'explore' ? 'battle' : 'explore';
    for (const leak of [...leaks, `game-map/${other}.html`, 'game-map/index.html', 'game-map/entry/seoul.webp.js', 'game-map/entry/index.json', 'ko/seoul/jongno.html', 'game-map/cheat-wall.js']) {
      assert.throws(() => standaloneBundle(mode, [...paths, leak]), error => error.message.includes(leak));
    }
  }
});
