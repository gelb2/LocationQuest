// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 완성된 웹 빌드 여러 벌을 앱의 묶음 하나로 만든다. 내용이 같은 파일은 한 벌만 담고, 판마다 주소와 파일을 잇는 표를 적는다. 화면에 보이는 이름은 여기서 앱의 이름으로 바꾼다.
// node ios/scripts/pack.mjs --builds=y70=폴더,h5=폴더 --files=앞서 잰 판의 파일 목록.json,… [--around=2]
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { gwangjuDirs } from '../../tauri/scripts/files.mjs';
import { directoryPath, seoulDirectory } from '../../scripts/seoul-directory.mjs';
import { named } from '../../scripts/app-name.mjs';
import { entryScript } from '../../verification/cheat/home-entry.mjs';
import { visitorAnswer } from '../../verification/cheat/serve.mjs';
import { direct, options, root, trial, web as webOf } from './local.mjs';

const web = webOf(trial), nameOf = (bytes, path) => createHash('sha256').update(bytes).digest('hex').slice(0, 24) + extname(path);
const tileOf = path => /(?:^|\/)(-?\d+_-?\d+)(?=[/.-])/.exec(path)?.[1], big = /^\/game-map\/cities\/seoul\/(?:rest|tiles|buildings\/(?:tiles|meshes))\//;

/** 앞서 잰 판이 부른 서울 조각과 그 둘레 `around` 칸. */
export function tilesNear(asked, around) {
  const tiles = new Set();
  for (const path of asked) {
    const id = path.startsWith('/game-map/cities/seoul/') && tileOf(path);
    if (!id) continue;
    const [x, z] = id.split('_').map(Number);
    for (let i = -around; i <= around; i++) for (let k = -around; k <= around; k++) tiles.add((x + i) + '_' + (z + k));
  }
  return tiles;
}
const gwangju = gwangjuDirs.map(dir => '/game-map/' + dir + '/');
/** 설치판은 두 도시의 지도를 모두 쓴다. 여러 판을 비교할 때만 서울을 시험 경로 근처로 좁힌다. */
export function wanted(at, tiles, asked) {
  if (asked.has(at) || at.startsWith('/game-mode/') || gwangju.some(prefix => at.startsWith(prefix))) return true;
  if (!tiles && (at.startsWith('/game-map/cities/seoul/') || at.startsWith('/game-map/ads/'))) return true;
  const part = big.test(at) && tileOf(at);
  return part ? tiles.has(part) : /^\/game-map\/(?:assets\/|entry\/|cities\/seoul\/|[^/]+$)/.test(at);
}
/** 앞서 잰 판이 첫 화면부터 열렸는가. 전투 주소로 바로 연 판의 목록에는 첫 화면의 비행이 부르는 조각이 없다. */
export const fromHome = asked => ['/', '/game-map/home.html'].some(at => asked.has(at));
/** `game-mode` 는 이어 둔 폴더(심볼릭 링크)일 수 있어 따라간다. */
export function walk(folder, tell) { for (const name of readdirSync(folder).sort()) { const path = join(folder, name), found = statSync(path); if (found.isDirectory()) walk(path, tell); else tell(path, found.size); } }

/** 판마다 표를 만들고, 처음 보는 내용만 `keep(주소, 원본, 묶음 속 이름, 크기, 이름을 바꾼 글)` 로 넘긴다. 바꿀 이름이 없으면 끝의 값이 없다. */
export function gather(builds, choose, keep) {
  const seen = new Set(), lists = {};
  for (const [name, folder] of Object.entries(builds)) {
    const list = lists[name] = {};
    for (const part of ['game-map', 'game-mode']) {
      const base = join(folder, part);
      if (!existsSync(base)) continue;
      walk(base, (path, size) => {
        const at = '/' + part + path.slice(base.length);
        if (!choose(at)) return;
        const plain = readFileSync(path), bytes = named(at, plain), file = nameOf(bytes, path);
        list[at] = file;
        if (!seen.has(file)) { seen.add(file); keep(at, path, file, size, bytes === plain ? undefined : bytes); }
      });
    }
  }
  return lists;
}
/** 판마다 담긴 서울 조각이 같은지 본다. 어느 판에는 있고 어느 판에는 없는 조각을 돌려준다. */
export function uneven(lists) {
  const tiles = Object.entries(lists).map(([name, list]) => [name, new Set(Object.keys(list).filter(at => /\/seoul\/tiles\//.test(at)).map(tileOf).filter(Boolean))]);
  const all = new Set(tiles.flatMap(([, own]) => [...own]));
  return { count: all.size, missing: tiles.flatMap(([name, own]) => [...all].filter(id => !own.has(id)).map(id => name + ' ' + id)) };
}

const readerIndex = 'seoul-events/reader-index.json';
/** 지도와 구 화면이 함께 쓰는 파일. 앞서 잰 경로에 원문이 없어도 빼지 않는다. */
export function sourceReaderFiles(publicRoot) {
  return ['reader.css', 'reader.mjs', 'district.mjs', 'history.mjs'].map(name => {
    const at = '/source-reader/' + name, from = join(publicRoot, at);
    if (!statSync(from).isFile()) throw new Error('원문 안내 파일이 없습니다. ' + name);
    return [at, from];
  });
}

/** 자치구 자료를 묶음에 쓴다. 원문 허용 표(reader-index.json)는 러스트가 직접 읽는 자리에만 두고 웹 목록에는 노출하지 않는다. */
export function placeDirectory(directory, out, lists) {
  if (!directory.has(readerIndex)) throw new Error('원문 허용 표가 없습니다.');
  const { origin, records } = JSON.parse(directory.get(readerIndex));
  if (!origin || !records || !Object.keys(records).length) throw new Error('원문 허용 표가 비었습니다.');
  for (const list of Object.values(lists)) delete list[directoryPath(readerIndex)];
  let count = 0, bytes = 0;
  for (const [path, text] of directory) {
    const data = Buffer.from(text);
    if (path === readerIndex) {
      mkdirSync(join(out, 'seoul-events'), { recursive: true });
      writeFileSync(join(out, path), data);
      count++; bytes += data.length;
      continue;
    }
    const file = nameOf(data, path);
    writeFileSync(join(out, 'files', file), data);
    for (const list of Object.values(lists)) list[directoryPath(path)] = file;
    count++; bytes += data.length;
  }
  return { count, bytes };
}

function pack(args) {
  const { value } = options(args), around = Number(value('around', 2));
  const builds = Object.fromEntries((value('builds') ?? '').split(',').filter(Boolean).map(each => { const [name, folder] = each.split('='); return [name, resolve(folder)]; }));
  const asked = new Set((value('files') ?? '').split(',').filter(Boolean).flatMap(path => JSON.parse(readFileSync(path)))), tiles = tilesNear(asked, around);
  if (!Object.keys(builds).length || !tiles.size) throw new Error('담을 판과 앞서 잰 판의 파일 목록이 필요합니다. --builds=이름=폴더,… --files=목록.json,…');
  if (!fromHome(asked)) throw new Error('첫 화면부터 연 판의 파일 목록이 필요합니다. verification/cheat/stress.mjs 가 남긴 files.json 을 --files 에 더하세요.');
  const directory = seoulDirectory();
  rmSync(web, { recursive: true, force: true });
  mkdirSync(join(web, 'files'), { recursive: true }); mkdirSync(join(web, 'builds'));
  let count = 0, bytes = 0;
  const nearby = Object.keys(builds).length > 1 ? tiles : undefined;
  const sizes = {}, lists = gather(builds, at => wanted(at, nearby, asked), (at, from, file, size, text) => { const to = join(web, 'files', file); if (text) writeFileSync(to, text); else copyFileSync(from, to, constants.COPYFILE_FICLONE); count++; bytes += size; const key = at.split('/').slice(1, 5).join('/'); sizes[key] = (sizes[key] ?? 0) + size; });
  // 원문 안내 스타일·스크립트는 측정 기록(asked)에 없어도 모든 판에 함께 담는다.
  const seenPublic = new Set();
  for (const [at, from] of sourceReaderFiles(join(root, 'public'))) {
    const text = named(at, readFileSync(from)), file = nameOf(text, from);
    writeFileSync(join(web, 'files', file), text);
    for (const list of Object.values(lists)) list[at] = file;
    seenPublic.add(at);
    count++; bytes += text.length;
  }
  // 홈 화면 아이콘처럼 사이트의 맨 위에 있는 파일은 모든 판이 함께 쓴다.
  for (const at of asked) {
    if (seenPublic.has(at) || at === directoryPath(readerIndex)) continue;
    const from = join(root, 'public', at);
    if (/^\/game-(?:map|mode)\//.test(at) || !existsSync(from) || !statSync(from).isFile()) continue;
    const text = named(at, readFileSync(from)), file = nameOf(text, from);
    writeFileSync(join(web, 'files', file), text);
    for (const list of Object.values(lists)) list[at] = file;
  }
  const placed = placeDirectory(directory, web, lists);
  count += placed.count; bytes += placed.bytes;
  for (const [name, list] of Object.entries(lists)) { writeFileSync(join(web, 'builds', name + '.json'), JSON.stringify(list)); console.log(name, Object.keys(list).length + '개'); }
  writeFileSync(join(web, 'builds.json'), JSON.stringify(Object.keys(lists)));
  writeFileSync(join(web, 'api.json'), JSON.stringify(Object.fromEntries(['/api/visits', '/api/map/argos-copy', '/api/map/tours', '/api/map/sights', '/api/map/argos-course', '/api/map/buildings/seoul/edits', '/api/map/buildings/gwangju/edits'].map(path => [path, visitorAnswer(path)]))));
  copyFileSync(join(root, 'verification/cheat/pair-scene.js'), join(web, 'pair.js'));
  writeFileSync(join(web, 'entry.js'), entryScript());
  const { count: laid, missing } = uneven(lists);
  console.log(`묶은 파일 ${count}개 ${(bytes / 1048576).toFixed(0)}MB, 지도 조각 ${laid}개, 판마다 다른 조각 ${missing.length}개 ${missing.slice(0, 6).join(', ')}`);
  for (const [key, size] of Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log((size / 1048576).toFixed(1).padStart(8) + 'MB ' + key);
  if (missing.length) process.exitCode = 1;
}
if (direct(import.meta)) pack(process.argv.slice(2));
