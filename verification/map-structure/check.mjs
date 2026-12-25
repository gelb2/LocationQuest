// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// `--tighten` 은 줄어든 함수의 상한을 지금 줄 수로 내려 적는다. 올려 적는 명령은 없다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { layerOf, listed } from './layers.mjs';
import { readProduct } from './read.mjs';
import { judge, longFunctions } from './rules.mjs';

const path = 'verification/map-structure/known.json';
const known = JSON.parse(readFileSync(path, 'utf8')), graph = readProduct();

if (process.argv.includes('--tighten')) {
  const long = longFunctions(graph);
  for (const [key, most] of Object.entries(known.functions)) {
    const lines = long.get(key)?.lines;
    if (!lines) delete known.functions[key]; else known.functions[key] = Math.min(most, lines);
  }
  writeFileSync(path, JSON.stringify(known, null, 2) + '\n');
}

/** develop 에 적힌 상한. 얕게 받은 저장소에는 없다. */
function onDevelop() {
  try { return JSON.parse(execFileSync('git', ['show', 'origin/develop:' + path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return undefined; }
}
const { errors, shorter } = judge(graph, known, onDevelop());
for (const file of listed) if (!existsSync(file)) errors.push('층 목록의 파일이 없습니다: ' + file);
for (const file of graph.keys()) if (!layerOf(file)) errors.push('층이 없는 파일입니다: ' + file);
if (shorter.length) console.log('줄어든 함수가 있습니다. node verification/map-structure/check.mjs --tighten 으로 상한을 내리세요.\n  ' + shorter.join('\n  '));
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`지도·게임 코드 ${graph.size}개 파일: 적어 둔 거꾸로 가는 의존 ${known.backward.length}곳, 모드를 넘는 의존 ${known.modes.length}곳, 순환 ${known.cycles.length}곳, 250줄 넘는 함수 ${Object.keys(known.functions).length}개. 새로 생긴 것 없음.`);
