import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modeOf, modes } from './map-structure/layers.mjs';

// Node 22 exposes V8's module parser behind this flag. The child only parses sources.
const readModules = String.raw`
  import { readdirSync, readFileSync } from 'node:fs';
  import { SourceTextModule } from 'node:vm';

  const graph = [];
  for (const folder of ['game-map/src', 'game-mode/src']) {
    for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.m?js$/.test(file.name) || /\.(test|fixture)\./.test(file.name)) continue;
      const name = (file.parentPath + '/' + file.name).replaceAll('\\', '/');
      try {
        const module = new SourceTextModule(readFileSync(name, 'utf8'), { identifier: name });
        graph.push([name, module.dependencySpecifiers]);
      } catch (error) {
        console.error(name + ': ' + error.message);
        process.exit(1);
      }
    }
  }
  process.stdout.write(JSON.stringify(graph));
`;

const sourcePath = /^(?:game-map|game-mode)\/src\//u;
const modeFolder = /^(?:game-mode\/|game-map\/src\/(?:battle|cheat|explore)\/)/u;

function targetOf(from, specifier, files) {
  const path = specifier.replace(/[?#].*$/u, '');
  let to;
  if (path.startsWith('.')) to = posix.join(posix.dirname(from), path);
  else if (path.startsWith('/src/')) to = from.split('/')[0] + posix.normalize(path);
  else if (path.startsWith('/')) to = posix.normalize(path).slice(1);
  else return;
  if (!sourcePath.test(to) && !to.startsWith('game-mode/')) return;
  if (files.has(to) || posix.extname(to)) return to;
  return [to + '.mjs', to + '.js', posix.join(to, 'index.mjs'), posix.join(to, 'index.js')].find(file => files.has(file)) ?? to;
}

function targetMode(file, files) {
  if (!sourcePath.test(file)) return 'game';
  // A same-named JSON sidecar follows its source module's layer (navigation-avoid.js).
  const owner = file.slice(0, -5) + '.js';
  return modeOf(file.endsWith('.json') && files.has(owner) ? owner : file);
}

/** Static ESM imports and re-exports in the map and game product source trees. */
export function analyzeAppIsolation(root) {
  const graph = new Map(JSON.parse(execFileSync(process.execPath, [
    '--experimental-vm-modules', '--no-warnings', '--input-type=module', '--eval', readModules,
  ], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })));
  const violations = [], starts = [], commonUsers = new Map();
  for (const from of [...graph.keys()].sort()) {
    const fromMode = modeOf(from);
    const imports = { common: [], explore: [], game: [], app: [] };
    const targets = new Set(graph.get(from).map(specifier => targetOf(from, specifier, graph)));
    targets.delete(undefined);
    for (const to of [...targets].sort()) {
      const toMode = targetMode(to, graph);
      imports[toMode].push(to);
      if (!modes[fromMode].includes(toMode)) violations.push({ from, to, fromMode, toMode });
      if (toMode === 'common' && fromMode !== 'common') {
        if (!commonUsers.has(to)) commonUsers.set(to, new Set());
        commonUsers.get(to).add(fromMode);
      }
    }
    if (fromMode === 'app') starts.push({ file: from, imports });
  }
  const common = [...commonUsers.keys()].sort().flatMap(file => {
    const users = commonUsers.get(file);
    const inModeFolder = modeFolder.test(file);
    return inModeFolder || (users.has('explore') && users.has('game'))
      ? [{ file, usedBy: [...users].sort(), inModeFolder }] : [];
  });
  return { filesScanned: graph.size, violations, coupling: { common, starts } };
}

const forbidden = new Map([
  ['tourism', [
    /(?:^|\/)(?:game-mode|ost|cheat|battle(?:[-_.][^/]+)?)(?:\/|$)/iu,
    /(?:^|\/)(?:argos[-_]?ost[^/]*|cheat-wall\.js|argos-copy\.json)$/iu,
    /(?:^|\/)audio\/(?:sfx|music|sounds\.json)(?:\/|$)/iu,
  ]],
  ['battle', [
    /(?:^|\/)(?:explore(?:[-_.][^/]+)?|seoul[-_]?directory(?:[-_.][^/]+)?|seoul-events|districts?|source-reader|pixel-real)(?:\/|$)/iu,
    /(?:^|\/)districts?(?:[-_.][^/]+)?\.html?$/iu,
    /(?:^|\/)(?:ko|en|ja|de)\/seoul(?:\.html?|\/[^/]+\.html?|\/[^/]+\/index\.html?)$/iu,
  ]],
]);

/** Return the original paths of forbidden artifacts in an iterable of bundle-relative file names. */
export function checkBundleManifest(kind, paths) {
  const rules = forbidden.get(kind);
  if (!rules) throw new TypeError(`알 수 없는 앱 종류 '${kind}'. tourism 또는 battle을 사용하세요.`);
  if (typeof paths === 'string' || !paths?.[Symbol.iterator]) throw new TypeError('번들 파일 이름 목록이 필요합니다.');
  const violations = [];
  for (const path of paths) {
    if (typeof path !== 'string') throw new TypeError('번들 파일 이름은 문자열이어야 합니다.');
    const name = posix.normalize(path.replaceAll('\\', '/'));
    if (rules.some(rule => rule.test(name))) violations.push(path);
  }
  return violations;
}

function main(args) {
  let leaks = [];
  if (args.length) {
    if (args.length !== 3 || args[0] !== '--manifest') {
      throw new Error('사용법 node verification/check-app-isolation.mjs [--manifest <tourism|battle> <paths.json>]');
    }
    const [, kind, manifest] = args;
    const paths = JSON.parse(readFileSync(manifest, 'utf8'));
    if (!Array.isArray(paths)) throw new TypeError('번들 명세에는 파일 이름 배열을 넣으세요.');
    leaks = checkBundleManifest(kind, paths);
    for (const file of leaks) console.error(`${kind} 번들에 들어갈 수 없는 파일 ${file}`);
    if (!leaks.length) console.log(`${kind} 번들의 파일 ${paths.length}개에서 금지 경로 0건`);
  }

  const { filesScanned, violations, coupling } = analyzeAppIsolation(process.cwd());
  for (const { from, to, fromMode, toMode } of violations) console.error(`${from} (${fromMode}) → ${to} (${toMode})`);
  console.log(`제품 소스 ${filesScanned}개에서 모드 경계를 넘는 정적 의존 ${violations.length}건`);
  console.log('시작 파일의 정적 의존 수');
  for (const { file, imports } of coupling.starts) {
    const counts = Object.entries(imports).map(([mode, paths]) => `${mode} ${paths.length}`);
    console.log(`  ${file} → ${counts.join(', ')}`);
  }
  console.log(`공용 지도 연결 ${coupling.common.length}곳`);
  for (const { file, usedBy } of coupling.common) console.log(`  ${file} ← ${usedBy.join(', ')}`);
  if (violations.length || leaks.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  }
}
