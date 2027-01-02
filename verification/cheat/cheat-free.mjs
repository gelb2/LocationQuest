// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 산출물을 열어 치트 표식을 찾고, 게임의 코드가 치트를 한 곳에서만 부르는지 본다. 빌드 설정의 값은 보지 않는다. `node cheat-free.mjs <폴더>`
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homePage, standaloneEntry } from '../../src/shared/server/map-entry.mjs';

/** 창구 이름, 전투 검사 손잡이(`__battle`), 저장 이름, 모듈마다 둔 표식(`lq-cheat:이름`), 앱이 넣는 조건, 판의 이름, 빌드 값, 화면 글. */
export const marks = /__lqCheat|lq-cheat|lq(?:Parts|Stress|Device)|cheat-(?:panel|wall|body|open|row|keys|line|run|start)|__LQ_CHEAT__|__battle|치트/;
const read = /\.(?:m?js|css|html|webmanifest)$/;

/** 파일 이름이나 내용에 표식이 있는 파일. `files` 는 [이름, 내용] 이다. */
export const tainted = files => files.filter(([name, text]) => /cheat/i.test(name) || marks.test(text)).map(([name]) => name);
/** 시험실의 단추 이름. 시안 페이지(game-mode/)에만 둔다. */
const labMarks = /btn-lab|lab-units/;
export const strayLab = files => files.filter(([name, text]) => !name.startsWith('game-mode/') && labMarks.test(text)).map(([name]) => name);
/** 치트로 들어가는 하나뿐인 줄. 빌드 값이 거짓이면 줄과 폴더가 함께 빠진다. */
export const door = "if (__LQ_CHEAT__) (await import('../cheat/index.js')).openCheat({ equip, battle, renderer, lifetime, navigation, unitShade: shadows, inspect });";
// 이 주소를 방문 집계에서 빼는 한 줄만 허용한다. 같은 파일의 다른 표현과 뒤에 붙인 호출도 검사한다.
const skipsVisit = (name, line) => name === 'game-map/src/visits.js' && line === "if (query.has('cheat')) return false;";
/** 게임의 코드에서 치트를 가리키는 줄. 부르는 방법(import, 새 작업 스레드, 주소, 묶어 부르기)을 가리지 않고 글자로 찾으며 주석은 뺀다. `files` 는 [저장소에서의 자리, 내용] 이다. */
export const callers = files => files.filter(([name]) => !name.startsWith('game-map/src/cheat/') && !/\.test\.m?js$/.test(name)).flatMap(([name, text]) => text.split('\n').map(line => line.trim())
  .filter(line => /cheat|lq(?:Parts|Stress|Device)|치트/i.test(line) && !/^(?:\/\/|\/\*|\*)/.test(line) && !skipsVisit(name, line) && !(name === 'game-map/src/battle/index.js' && line === door)).map(line => name + ' ' + line.slice(0, 120)));
export function outputs(folder) {
  const found = [];
  const walk = path => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (read.test(entry.name)) found.push([relative(folder, full), readFileSync(full, 'utf8')]);
    }
  };
  walk(folder);
  return found;
}
/** 게임의 코드 전체. 스크립트와 화면, 모양을 모두 읽는다. */
export function sources(root = fileURLToPath(new URL('../../', import.meta.url))) {
  return ['game-map/src', 'game-mode/src'].flatMap(folder => outputs(join(root, folder)).map(([name, text]) => [folder + '/' + name, text]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , folder, option, ...rest] = process.argv;
  const address = option === undefined ? '/game-map/index.html' : option.startsWith('--mode=') && standaloneEntry(option.slice(7));
  if (!address || rest.length) { console.error('사용법: cheat-free.mjs <폴더> [--mode=explore|--mode=battle]'); process.exit(1); }
  const entries = option === undefined ? [address] : [homePage, address.split('?')[0]];
  for (const path of entries) {
    const entry = path.slice(1);
    if (!folder || !lstatSync(join(folder, entry), { throwIfNoEntry: false })?.isFile()) { console.error('검사할 산출물이 없습니다.', folder ?? '', entry); process.exit(1); }
  }
  const files = outputs(folder), bad = tainted(files), called = callers(sources()), labs = strayLab(files);
  for (const name of bad) console.error('치트 표식', name);
  for (const line of called) console.error('치트를 부르는 줄', line);
  for (const name of labs) console.error('시험실', name);
  console.log('운영 산출물 치트 검사', files.length, '파일', bad.length, '건, 부르는 줄', called.length, '건, 시험실', labs.length, '건');
  if (bad.length || called.length || labs.length) process.exitCode = 1;
}
