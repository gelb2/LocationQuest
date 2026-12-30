// 앱에 넣을 웹 파일을 고르고, 옮기고, 앱에 든 것이 빌드와 같은지 견준다.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { argosTextureUrl } from '../../game-map/src/ads/argos-ci.js';
import { sheetAdvertisers } from '../../game-map/src/ads/catalog.js';
import { pictureSizes } from '../../game-map/src/world-real/picture-size.js';
import { service } from '../../scripts/app-name.mjs';

/** 광고가 받는 파일. 이름을 하나씩 적어, 하나라도 없으면 앱을 만들지 않고 폴더에 섞인 다른 파일은 넣지 않는다.
 * 그림은 세 등급을 모두 넣는다. 터치 화면을 단 윈도와 맥에서 연 아이패드 앱은 다른 등급으로 열릴 수 있다. 기기는 자기 등급의 그림만 읽는다(ads/art.js). */
export const adFiles = ['ads/sky-models.bin', 'ads/seoul-ground-sites.json', ...sheetAdvertisers.flatMap(({ id }) => Object.keys(pictureSizes).map(tier => `ads/${id}-${tier}.webp`)), argosTextureUrl('', false), argosTextureUrl('', true)];

/** 서울과 경기도 광주시 지도, 아르고스 전투가 쓰는 것만 넣는다. 광주 자료는 game-map 바로 아래에 있다. */
const shared = ['source-reader', 'icon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];
export const gwangjuDirs = ['data', 'far', 'navigation', 'rings', 'tiles'];
const map = ['index.html', 'home.html', 'explore.html', 'battle.html', 'battle-prefetch.json', 'assets', 'entry', ...gwangjuDirs, 'cities/seoul', ...adFiles];

export const siteDirectory = (root, cheat) => join(root, '.local-data/tauri', cheat ? 'site-validation' : 'site');

/** 지도와 이름표(manifest)는 앱용 빌드에서, 공통 아이콘은 public 에서 읽는다. [앱 안 이름, 원본 경로] 를 돌려준다. */
export function sources(root, cheat) {
  const built = siteDirectory(root, cheat), from = join(built, 'game-map');
  return [...shared.map(name => [name, join(root, 'public', name)]), ['manifest.webmanifest', join(built, 'manifest.webmanifest')],
    ...[...map, ...cheat ? ['cheat-wall.js'] : []].map(name => ['game-map/' + name, join(from, name)]),
    ['game-mode/audio', cheat ? join(root, 'game-mode/public/audio') : join(built, 'game-mode/audio')]];
}

export function walk(folder, name = '') {
  const type = lstatSync(folder);
  if (type.isSymbolicLink()) throw new Error('링크는 넣지 않습니다: ' + folder);
  if (!type.isDirectory()) return [[name, folder]];
  return readdirSync(folder, { withFileTypes: true }).filter(entry => entry.name !== '.DS_Store')
    .flatMap(entry => walk(join(folder, entry.name), name ? name + '/' + entry.name : entry.name));
}

export function chosen(root, cheat) {
  const lost = sources(root, cheat).filter(([, path]) => !existsSync(path)).map(([, path]) => relative(root, path));
  if (lost.length) throw new Error('웹 빌드에 없는 파일: ' + lost.join(', '));
  return new Map(sources(root, cheat).flatMap(([name, path]) => walk(path, name)));
}

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

/** 서버가 답하던 것. verification/cheat/serve.mjs 의 최소 목록과 같다. */
export const answers = ({ copy, edits, gwangjuEdits = { v: 1, city: 'gwangju', revision: 0, edits: {} } }) => new Map([
  ['api/argos-copy.json', copy], ['api/building-edits.json', JSON.stringify(edits)], ['api/building-edits-gwangju.json', JSON.stringify(gwangjuEdits)],
  ['api/unpublished.json', '{"v":1,"revision":0,"content":{}}'], ['api/visitor.json', '{"places":[]}']]);

/** 같은 디스크 블록을 함께 쓰는 복제라 자리를 더 차지하지 않는다. */
export function place(files, texts, out) {
  rmSync(out, { recursive: true, force: true });
  const made = new Set();
  const ready = path => { const folder = dirname(path); if (!made.has(folder)) { mkdirSync(folder, { recursive: true }); made.add(folder); } return path; };
  for (const [name, path] of files) copyFileSync(path, ready(join(out, ...name.split('/'))), constants.COPYFILE_FICLONE);
  for (const [name, text] of texts) writeFileSync(ready(join(out, ...name.split('/'))), text);
}

/** 앱에 넣은 글 가운데 웹 서비스의 이름이 남은 파일. 지도 자료는 양이 많고 화면에 이름을 적지 않아 보지 않는다. */
export const unnamed = folder => walk(folder)
  .filter(([name, path]) => /\.(?:html|js|css|svg|webmanifest)$|^api\//.test(name) && readFileSync(path).includes(service)).map(([name]) => name);

/** 파일마다 SHA-256을 견준다. 전체 해시에는 이름과 앱용으로 만든 서버 답도 넣는다. */
export function differences(files, texts, out) {
  const inside = new Map(walk(out)), wrong = [], hashes = [];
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
  const digest = wrong.length ? undefined : sha(JSON.stringify(hashes.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
  return { wrong, count: files.size + texts.size, bytes, digest };
}
