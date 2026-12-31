// 앱에 넣을 웹 파일을 고르고, 옮기고, 앱에 든 것이 빌드와 같은지 견준다.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { argosTextureUrl } from '../../game-map/src/ads/argos-ci.js';
import { sheetAdvertisers } from '../../game-map/src/ads/catalog.js';
import { pictureSizes } from '../../game-map/src/world-real/picture-size.js';
import { service } from '../../scripts/app-name.mjs';
import { homePage, standaloneEntry } from '../../src/shared/server/map-entry.mjs';
import { checkBundleManifest, htmlModuleFiles } from '../../verification/check-app-isolation.mjs';
import { standaloneBundle } from '../../verification/standalone-bundle.mjs';

/** 광고가 받는 파일. 이름을 하나씩 적어, 하나라도 없으면 앱을 만들지 않고 폴더에 섞인 다른 파일은 넣지 않는다.
 * 그림은 세 등급을 모두 넣는다. 터치 화면을 단 윈도와 맥에서 연 아이패드 앱은 다른 등급으로 열릴 수 있다. 기기는 자기 등급의 그림만 읽는다(ads/art.js). */
export const adFiles = ['ads/sky-models.bin', 'ads/seoul-ground-sites.json', ...sheetAdvertisers.flatMap(({ id }) => Object.keys(pictureSizes).map(tier => `ads/${id}-${tier}.webp`)), argosTextureUrl('', false), argosTextureUrl('', true)];

/** 서울과 경기도 광주시 지도, 아르고스 전투가 쓰는 것만 넣는다. 광주 자료는 game-map 바로 아래에 있다. */
const shared = ['source-reader', 'icon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];
export const gwangjuDirs = ['data', 'far', 'navigation', 'rings', 'tiles'];
const map = ['index.html', 'home.html', 'explore.html', 'battle.html', 'battle-prefetch.json', 'assets', 'entry', ...gwangjuDirs, 'cities/seoul', ...adFiles];

export const siteDirectory = (root, cheat) => join(root, '.local-data/tauri', cheat ? 'site-validation' : 'site');
export const standaloneSiteDirectory = root => join(root, '.local-data/tauri/site-standalone');

/** 지도와 이름표(manifest)는 앱용 빌드에서, 공통 아이콘은 public 에서 읽는다. [앱 안 이름, 원본 경로] 를 돌려준다. */
export function sources(root, cheat) {
  const built = siteDirectory(root, cheat), from = join(built, 'game-map');
  return [...shared.map(name => [name, join(root, 'public', name)]), ['manifest.webmanifest', join(built, 'manifest.webmanifest')],
    ...[...map, ...cheat ? ['cheat-wall.js'] : []].map(name => ['game-map/' + name, join(from, name)]),
    ['game-mode/audio', cheat ? join(root, 'game-mode/public/audio') : join(built, 'game-mode/audio')]];
}

export function walk(folder, name = '', options = {}) {
  const type = lstatSync(folder);
  if (type.isSymbolicLink()) throw new Error('링크는 넣지 않습니다: ' + folder);
  if (!type.isDirectory()) {
    if (options.exact && !type.isFile()) throw new Error('일반 파일이 아닙니다: ' + folder);
    return [[name, folder]];
  }
  return readdirSync(folder, { withFileTypes: true }).filter(entry => options.exact || entry.name !== '.DS_Store')
    .flatMap(entry => walk(join(folder, entry.name), name ? name + '/' + entry.name : entry.name, options));
}

export function chosen(root, cheat) {
  const lost = sources(root, cheat).filter(([, path]) => !existsSync(path)).map(([, path]) => relative(root, path));
  if (lost.length) throw new Error('웹 빌드에 없는 파일: ' + lost.join(', '));
  return new Map(sources(root, cheat).flatMap(([name, path]) => walk(path, name)));
}

const safePath = name => typeof name === 'string' && name.split('/').every(part =>
  part && !part.startsWith('.') && !/[\\:%?#\x00-\x20\x7f]/u.test(part));

/** Resolve the existing ancestor even when the requested build directory has not been created. */
export function unlinkedPath(path) {
  const absolute = resolve(path);
  let existing;
  for (let at = absolute; ; at = dirname(at)) {
    const stat = lstatSync(at, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw new Error('Symlink in build path: ' + at);
    if (stat && !existing) existing = at;
    if (dirname(at) === at) break;
  }
  return resolve(realpathSync.native(existing), relative(existing, absolute));
}

const inside = (path, folder) => {
  const rel = relative(folder, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
};

export function stageDestination(out, protectedPaths) {
  const destination = unlinkedPath(out);
  for (const path of protectedPaths) {
    const protectedPath = unlinkedPath(path);
    if (inside(destination, protectedPath) || inside(protectedPath, destination)) {
      throw new Error('Staging destination overlaps the shared web cache: ' + destination);
    }
  }
  return destination;
}

function checkedFile(base, name, directory = false) {
  if (!safePath(name)) throw new Error('Unsafe bundle path: ' + name);
  const parts = name.split('/');
  let path = base;
  for (const [i, part] of parts.entries()) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw new Error('Symlink in bundle input: ' + path);
    if (!(directory || i < parts.length - 1 ? stat?.isDirectory() : stat?.isFile())) throw new Error('Missing bundle input: ' + path);
  }
  return path;
}

const mapData = /(?:\.(?:json|bin|webp|png|jpg|ktx|glb)(?:\.gz)?|\.r11\.gz)$/iu;
const audioData = /\.(?:json|m4a|ogg|mp3|wav)$/iu;
export const integrityFile = 'game-map/app-integrity.json';

function modeGraph(built, mode, expected) {
  const address = standaloneEntry(mode);
  if (!address) throw new RangeError('Unknown standalone mode: ' + mode);
  const files = new Map();
  for (const [entry, kind] of [[homePage.slice(1), 'home'], [address.slice(1).split('?')[0], mode === 'explore' ? 'tourism' : 'battle']]) {
    const manifestName = `game-map/${kind}-files.json`, manifest = checkedFile(built, manifestName);
    const manifestBytes = readFileSync(manifest);
    if (expected && sha(manifestBytes) !== expected.files?.[manifestName]) throw new Error('Bundle manifest SHA-256 mismatch: ' + manifest);
    const paths = JSON.parse(manifestBytes);
    if (!Array.isArray(paths) || !paths.length || new Set(paths).size !== paths.length) throw new Error('Invalid bundle manifest: ' + manifest);
    files.set(manifestName, manifest);
    files.set(entry, checkedFile(built, entry));
    for (const name of paths) {
      if (!safePath(name) || !(name.startsWith('assets/') || kind === 'battle' && name === 'battle-prefetch.json')) throw new Error('Unsafe bundle path: ' + name);
      const path = 'game-map/' + name;
      if (!files.has(path)) files.set(path, checkedFile(built, path));
    }
    const violations = checkBundleManifest(kind, paths);
    if (violations.length) throw new Error('Forbidden bundle dependencies in ' + manifest + ': ' + violations.join(', '));
    const linked = htmlModuleFiles(readFileSync(files.get(entry), 'utf8'));
    if (!linked.some(name => /\.m?js$/u.test(name)) || linked.some(name => !paths.includes(name.replace(/^(?:\/game-map\/|\.\/)/u, '')))) {
      throw new Error('Entry dependencies are missing from ' + manifest);
    }
    if (kind === 'battle') {
      const prefetch = files.get('game-map/battle-prefetch.json');
      if (!prefetch) throw new Error('Missing battle-prefetch.json');
      const scripts = JSON.parse(readFileSync(prefetch, 'utf8'));
      if (!Array.isArray(scripts) || !scripts.length || scripts.some(name => !paths.includes(name) || !/\.(?:m?js|css)$/u.test(name))) {
        throw new Error('Invalid battle prefetch manifest: ' + prefetch);
      }
    }
  }
  if (expected) {
    if (Object.keys(expected.files).length !== files.size) throw new Error('Invalid bundle file hashes for ' + mode);
    for (const [name, path] of files) {
      if (expected.files[name] !== sha(readFileSync(path))) throw new Error('Bundle file SHA-256 mismatch: ' + name);
    }
  }
  return files;
}

export function recordModeIntegrity(folder) {
  const built = unlinkedPath(folder), integrity = {};
  for (const mode of ['explore', 'battle']) {
    const files = modeGraph(built, mode);
    integrity[mode] = { files: Object.fromEntries([...files].map(([name, path]) => [name, sha(readFileSync(path))])) };
  }
  writeFileSync(unlinkedPath(join(built, integrityFile)), JSON.stringify(integrity));
}

/** The emitted manifest owns the executable graph. Runtime-loaded public resources are listed separately. */
export function chosenForMode(root, mode, { built = standaloneSiteDirectory(root) } = {}) {
  if (!standaloneEntry(mode)) throw new RangeError('Unknown standalone mode: ' + mode);
  const from = unlinkedPath(built), base = unlinkedPath(root), explore = mode === 'explore';
  const integrity = JSON.parse(readFileSync(checkedFile(from, integrityFile), 'utf8'))?.[mode];
  if (!integrity?.files) throw new Error('Missing bundle integrity for ' + mode);
  const files = modeGraph(from, mode, integrity);

  function data(name, allowed) {
    for (const [path, source] of walk(checkedFile(from, name, true), name)) {
      if (!safePath(path) || !allowed.test(path) || !lstatSync(source).isFile()) throw new Error('Unexpected public asset: ' + path);
      files.set(path, source);
    }
  }

  for (const name of [...gwangjuDirs, 'cities/seoul', 'assets/surfaces', 'assets/facades', 'entry']) data('game-map/' + name, mapData);
  for (const name of [...adFiles, 'assets/footbridge.glb']) files.set('game-map/' + name, checkedFile(from, 'game-map/' + name));
  for (const name of shared.slice(1)) files.set(name, checkedFile(base, 'public/' + name));
  files.set('manifest.webmanifest', checkedFile(from, 'manifest.webmanifest'));
  if (explore) files.set('source-reader/reader.css', checkedFile(base, 'public/source-reader/reader.css'));
  else data('game-mode/audio', audioData);

  standaloneBundle(mode, files.keys());
  return files;
}

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

/** 서버가 답하던 것. verification/cheat/serve.mjs 의 최소 목록과 같다. */
export const answers = ({ copy, edits, gwangjuEdits = { v: 1, city: 'gwangju', revision: 0, edits: {} } }) => new Map([
  ['api/argos-copy.json', copy], ['api/building-edits.json', JSON.stringify(edits)], ['api/building-edits-gwangju.json', JSON.stringify(gwangjuEdits)],
  ['api/unpublished.json', '{"v":1,"revision":0,"content":{}}'], ['api/visitor.json', '{"places":[]}']]);

/** 같은 디스크 블록을 함께 쓰는 복제라 자리를 더 차지하지 않는다. */
export function place(files, texts, folder, protectedPaths = []) {
  const out = stageDestination(folder, protectedPaths), sourceDirs = new Map(), copies = new Map();
  for (const name of [...files.keys(), ...texts.keys()]) {
    if (isAbsolute(name) || /[\\:\x00]/u.test(name) || name.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Unsafe staging path: ' + name);
    }
  }
  for (const [name, path] of files) {
    const dir = dirname(path);
    if (!sourceDirs.has(dir)) sourceDirs.set(dir, unlinkedPath(dir));
    const source = join(sourceDirs.get(dir), relative(dir, path));
    if (!lstatSync(source, { throwIfNoEntry: false })?.isFile()) throw new Error('Missing or linked staging input: ' + source);
    if (inside(source, out)) throw new Error('Staging destination contains a source file: ' + source);
    copies.set(name, source);
  }
  rmSync(out, { recursive: true, force: true });
  const made = new Set();
  const ready = path => { const folder = dirname(path); if (!made.has(folder)) { mkdirSync(folder, { recursive: true }); made.add(folder); } return path; };
  for (const [name, path] of copies) copyFileSync(path, ready(join(out, ...name.split('/'))), constants.COPYFILE_FICLONE);
  for (const [name, text] of texts) writeFileSync(ready(join(out, ...name.split('/'))), text);
}

/** 앱에 넣은 글 가운데 웹 서비스의 이름이 남은 파일. 지도 자료는 양이 많고 화면에 이름을 적지 않아 보지 않는다. */
export const unnamed = folder => walk(folder)
  .filter(([name, path]) => /\.(?:html|m?js|css|svg|webmanifest)$|^api\/|^seoul-events\/.*\.json$/.test(name) && readFileSync(path).includes(service)).map(([name]) => name);

/** 파일마다 SHA-256을 견준다. 전체 해시에는 이름과 앱용으로 만든 서버 답도 넣는다. */
export function differences(files, texts, out, options) {
  const inside = new Map(walk(out, '', options)), wrong = [], hashes = [];
  let bytes = 0;
  function compare(name, expected) {
    if (!inside.has(name)) { wrong.push('빠짐 ' + name); return; }
    const kept = readFileSync(inside.get(name)), digest = sha(kept);
    bytes += kept.length;
    if (digest !== sha(expected)) wrong.push('다름 ' + name);
    hashes.push([name, digest]);
    inside.delete(name);
  }
  for (const [name, path] of files) compare(name, readFileSync(path));
  for (const [name, text] of texts) compare(name, text);
  for (const name of inside.keys()) wrong.push('더 있음 ' + name.split(sep).join('/'));
  hashes.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const digest = wrong.length ? undefined : sha(JSON.stringify(hashes));
  return { wrong, count: files.size + texts.size, bytes, digest, hashes };
}
