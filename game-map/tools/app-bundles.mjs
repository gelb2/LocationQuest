import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBundleManifest, forbiddenAppModule, htmlModuleFiles } from '../../verification/check-app-isolation.mjs';
import { moduleOf } from '../../verification/map-structure/layers.mjs';

const apps = [
  ['tourism', 'explore.html', 'explore-app'],
  ['battle', 'battle.html', 'battle-app'],
  ['home', 'home.html', 'entry-shell'],
];
const prefetch = 'battle-prefetch.json';
const battleInitialization = new Set([
  'game-map/src/battle/three.js',
  'game-mode/src/frame.js',
  'game-mode/src/field/enemy-load.js',
  'game-mode/src/field/enemy-factory.js',
  'game-mode/src/field/enemy-session.js',
]);
const battlePointLight = 'light.color = pointLight.color * PI;';

function emittedPath(reference, base) {
  return new URL(reference, 'https://map.invalid' + base).pathname.replace(/^\/(?:game-map\/)?/u, '');
}

function localModule(root, id) {
  return relative(root, id.split('?')[0]).replaceAll('\\', '/');
}

function collectApp({ bundle, workers, root, base, kind, html, owner }) {
  const document = bundle[html], files = new Set(), violations = [];
  if (document?.type !== 'asset') throw new Error('빌드에 문서가 없습니다. ' + html);
  const entries = htmlModuleFiles(String(document.source)).map(reference => emittedPath(reference, base));
  if (!entries.some(file => bundle[file]?.type === 'chunk' && bundle[file].isEntry)) {
    throw new Error('문서의 진입 청크를 찾을 수 없습니다. ' + html);
  }
  function visit(name, route) {
    if (files.has(name)) return;
    files.add(name);
    // The main bundle can list a worker as an asset while the worker build has its module graph.
    const output = bundle[name], worker = workers.get(name);
    const item = output?.type === 'chunk' ? output : worker ?? output;
    if (!item) throw new Error([...route, name].join(' → ') + ' 파일을 찾을 수 없습니다.');
    if (item.type !== 'chunk') return;
    const next = [...route, name];
    for (const id of Object.keys(item.modules)) {
      const path = localModule(root, id);
      if (forbiddenAppModule(owner, moduleOf(path)) || kind !== 'battle' && battleInitialization.has(path)) violations.push([...next, path].join(' → '));
    }
    if (kind !== 'battle' && item.code.includes(battlePointLight)) violations.push([...next, battlePointLight].join(' → '));
    for (const dependency of [...item.imports, ...item.dynamicImports, ...item.viteMetadata?.importedCss ?? [], ...item.viteMetadata?.importedAssets ?? []]) visit(dependency, next);
    // Vite emits worker bundles separately and stores their emitted filenames in the importing JS.
    for (const worker of workers.keys()) {
      if (item.code.includes(worker) || item.code.includes(worker.split('/').at(-1))) visit(worker, next);
    }
  }
  entries.forEach(entry => visit(entry, [html]));
  if (kind === 'battle') files.add(prefetch);
  violations.push(...checkBundleManifest(kind, files));
  if (violations.length) throw new Error(kind + ' 번들에 들어갈 수 없는 파일\n' + violations.join('\n'));
  return [...files].sort();
}

export function appBundles() {
  const workers = new Map();
  let root, base;
  return {
    worker: () => ({
      name: 'app-worker-bundles',
      generateBundle(_options, bundle) {
        for (const [name, item] of Object.entries(bundle)) {
          if (item.type === 'chunk' || !workers.has(name)) workers.set(name, item);
        }
      },
    }),
    plugin: {
      name: 'app-bundles',
      enforce: 'post',
      configResolved(config) {
        root = resolve(config.root, '..');
        base = config.base;
      },
      generateBundle(_options, bundle) {
        for (const [kind, html, owner] of apps) {
          const paths = collectApp({ bundle, workers, root, base, kind, html, owner });
          this.emitFile({ type: 'asset', fileName: kind + '-files.json', source: JSON.stringify(paths) });
          if (kind === 'battle') {
            const scripts = paths.filter(path => /\.(?:css|js)$/u.test(path));
            if (!scripts.length || checkBundleManifest('battle', scripts).length) throw new Error('전투 사전 수신 목록 오류');
            this.emitFile({ type: 'asset', fileName: prefetch, source: JSON.stringify(scripts) });
          }
        }
      },
    },
  };
}

export function checkAppBundles(directory) {
  for (const [kind] of apps) {
    const paths = JSON.parse(readFileSync(resolve(directory, kind + '-files.json'), 'utf8'));
    if (!paths.length) throw new Error(kind + ' 산출물 목록이 비었습니다.');
    for (const name of paths) readFileSync(resolve(directory, name));
    const violations = checkBundleManifest(kind, paths);
    if (kind === 'battle') {
      const scripts = JSON.parse(readFileSync(resolve(directory, prefetch), 'utf8'));
      if (!scripts.length || scripts.some(name => !paths.includes(name))) throw new Error('전투 사전 수신 목록 오류');
      violations.push(...checkBundleManifest(kind, scripts));
    }
    if (violations.length) throw new Error(violations.join('\n'));
    console.log(kind + ' 파일 ' + paths.length + '개에서 금지 경로 0건');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkAppBundles(process.argv[2] ?? 'public/game-map');
}
