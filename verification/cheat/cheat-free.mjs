// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 산출물을 열어 치트 표식을 찾는다. 빌드 설정의 값은 보지 않는다. `node cheat-free.mjs <폴더>`
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 창구 이름, 저장 이름, 판의 이름, 빌드 값, 화면 글. */
export const marks = /__lqCheat|lq-cheat|cheat-(?:panel|wall|body|open)|__LQ_CHEAT__|치트/;
const read = /\.(?:m?js|css|html|webmanifest)$/;

/** 파일 이름이나 내용에 표식이 있는 파일. `files` 는 [이름, 내용] 이다. */
export const tainted = files => files.filter(([name, text]) => /cheat/i.test(name) || marks.test(text)).map(([name]) => name);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  if (!folder || !existsSync(join(folder, 'game-map/index.html'))) { console.error('검사할 산출물이 없습니다.', folder ?? ''); process.exit(1); }
  const files = outputs(folder), bad = tainted(files);
  for (const name of bad) console.error('치트 표식', name);
  console.log('운영 산출물 치트 검사', files.length, '파일', bad.length, '건');
  if (bad.length) process.exitCode = 1;
}
