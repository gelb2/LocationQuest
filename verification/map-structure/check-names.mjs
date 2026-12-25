// 정본: [검증](../../WEB-ARCHITECTURE-CANON.md#구현-검사)
// npm run check:names. 저장소에 있는 지도·게임·검사 코드 전체를 본다.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lostImports, lostNames } from './names.mjs';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'game-map', 'game-mode', 'verification'], { encoding: 'utf8', maxBuffer: 1 << 28 })
  .split('\n').filter(file => /\.m?js$/.test(file) && !/\/(public|vendor)\//.test(file) && existsSync(file));
// 화면에서 도는 파일에는 Node.js 의 이름이 없다.
const page = files.filter(file => /^game-(map|mode)\/src\//.test(file) && !/\.(test|fixture)\./.test(file)), tools = files.filter(file => !page.includes(file));
const errors = [
  ...[...lostNames(page), ...lostNames(tools, { node: true })].map(({ file, line, name }) => `${file}:${line} ${name} 을(를) 정하거나 가져온 곳이 없습니다.`),
  ...lostImports(files).map(({ file, line, name, from }) => `${file}:${line} ${name} 을(를) ${from} 이(가) 내보내지 않습니다.`),
];
if (errors.length) {
  console.error(errors.join('\n') + '\n페이지 안에서 도는 함수처럼 다른 곳에서 받는 이름이면 파일 머리에 /* global 이름 */ 을 적습니다. 창의 이름을 쓰는 것이면 window. 을 붙입니다.');
  process.exitCode = 1;
} else console.log(`이름 검사: 화면 파일 ${page.length}개와 도구·시험 파일 ${tools.length}개에서 없는 이름 0곳.`);
