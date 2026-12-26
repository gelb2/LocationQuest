// 앱에 넣을 웹 파일을 고르고, 옮기고, 앱에 든 것이 빌드와 같은지 견준다.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

/** 서울 지도와 아르고스 전투가 쓰는 것만 넣는다. 광주 자료는 game-map 바로 아래에 있다. */
const shared = ['icon.svg', 'favicon.ico', 'apple-touch-icon.png', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];
const map = ['index.html', 'home.html', 'battle-prefetch.json', 'assets', 'entry', 'ads', 'cities/seoul'];

/** 정식판은 public 에서, 치트판은 치트 빌드에서 읽는다. [앱 안 이름, 원본 경로] 를 돌려준다. */
export function sources(root, cheat) {
  const from = cheat ? join(root, '.local-data/cheat-build/game-map') : join(root, 'public/game-map');
  return [...shared.map(name => [name, join(root, 'public', name)]),
    ...[...map, ...cheat ? ['cheat-wall.js'] : []].map(name => ['game-map/' + name, join(from, name)]),
    ['game-mode/audio', join(root, cheat ? 'game-mode/public/audio' : 'public/game-mode/audio')]];
}

export function walk(folder, name = '') {
  if (!statSync(folder).isDirectory()) return [[name, folder]];
  return readdirSync(folder, { withFileTypes: true }).filter(entry => entry.name !== '.DS_Store')
    .flatMap(entry => entry.isSymbolicLink() ? (() => { throw new Error('링크는 넣지 않습니다: ' + join(folder, entry.name)); })()
      : walk(join(folder, entry.name), name ? name + '/' + entry.name : entry.name));
}

export function chosen(root, cheat) {
  const lost = sources(root, cheat).filter(([, path]) => !existsSync(path)).map(([, path]) => relative(root, path));
  if (lost.length) throw new Error('웹 빌드에 없는 파일: ' + lost.join(', '));
  return new Map(sources(root, cheat).flatMap(([name, path]) => walk(path, name)));
}

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

/** 서버가 답하던 것. verification/cheat/serve.mjs 의 최소 목록과 같다. */
export const answers = ({ copy, edits }) => new Map([['api/argos-copy.json', copy], ['api/building-edits.json', JSON.stringify(edits)],
  ['api/unpublished.json', '{"v":1,"revision":0,"content":{}}'], ['api/visitor.json', '{"places":[]}']]);

/** 같은 디스크 블록을 함께 쓰는 복제라 자리를 더 차지하지 않는다. */
export function place(files, texts, out) {
  rmSync(out, { recursive: true, force: true });
  const made = new Set();
  const ready = path => { const folder = dirname(path); if (!made.has(folder)) { mkdirSync(folder, { recursive: true }); made.add(folder); } return path; };
  for (const [name, path] of files) copyFileSync(path, ready(join(out, ...name.split('/'))), constants.COPYFILE_FICLONE);
  for (const [name, text] of texts) writeFileSync(ready(join(out, ...name.split('/'))), text);
}

/** 앱에 든 파일과 웹 빌드의 차이. 비어 있어야 한다. */
export function differences(files, texts, out) {
  const inside = new Map(walk(out)), wrong = [];
  let bytes = 0;
  for (const [name, path] of files) {
    if (!inside.has(name)) { wrong.push('빠짐 ' + name); continue; }
    const kept = readFileSync(inside.get(name));
    bytes += kept.length;
    if (sha(kept) !== sha(readFileSync(path))) wrong.push('다름 ' + name);
    inside.delete(name);
  }
  for (const [name, text] of texts) {
    if (!inside.has(name)) wrong.push('빠짐 ' + name);
    else if (readFileSync(inside.get(name), 'utf8') !== text) wrong.push('다름 ' + name);
    inside.delete(name);
  }
  return { wrong: [...wrong, ...[...inside.keys()].map(name => '더 있음 ' + name.split(sep).join('/'))], count: files.size + texts.size, bytes };
}
