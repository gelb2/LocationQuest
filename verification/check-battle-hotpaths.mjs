// 정본: [지도 전투](../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sourcePath, battlePath, inspectSource } from './battle-hotpath/scan.mjs';
import { classify } from './battle-hotpath/policy.mjs';

const staged = process.argv.includes('--staged');
const table = process.argv.find(v => v.startsWith('--audit='))?.slice(8);
const git = (args, input) => execFileSync('git', args, { input, maxBuffer: 64 * 1024 * 1024 });
const files = git(['ls-files','-z','--cached', ...staged ? [] : ['--others','--exclude-standard'], '--','game-map/src','game-mode/src'])
  .toString().split('\0').filter(f => sourcePath.test(f) && !f.includes('.test.') && battlePath.test(f) && (staged || existsSync(f))).sort();

// 커밋 훅은 현재 작업 사본 대신 인덱스에 올라간 바이트를 읽는다. 부분 스테이징도 동일하다.
function indexReader(paths) {
  if (paths.some(f => /[\r\n]/.test(f))) throw Error('개행이 들어간 소스 경로');
  const all = git(['cat-file','--batch'], paths.map(f => ':' + f + '\n').join(''));
  let start = 0;
  return f => {
    const end = all.indexOf(10, start);
    const size = Number(all.toString('ascii', start, end).match(/^\w+ blob (\d+)$/)?.[1]);
    if (!Number.isSafeInteger(size) || end < 0 || end + size + 1 >= all.length) throw Error(f + ' 스테이징된 파일 읽기 실패');
    start = end + size + 2;
    return all.toString('utf8', end + 1, start - 1);
  };
}
const read = staged ? indexReader(files) : f => readFileSync(f, 'utf8');
const audit = ['위치\t함수\t연산\t수신자\t판정\t원문'];
let count = 0;
const contexts = new Set(); // 효과음과 음악의 장치를 만드는 함수. 함수마다 한 곳이다.
for (const file of files) {
  for (const row of inspectSource(file, read(file))) {
    const { line, column, op, path, target, expression } = row;
    let action = classify(row);
    if (action === '단일 장치' && contexts.size === contexts.add(path).size) action = '위반';
    const detail = [file + ':' + line + ':' + column, path || '모듈 초기화', op, target, action, expression]
      .map(s => s.replace(/\s+/g, ' ')).join('\t');
    if (action === '위반') { console.error(detail); count++; }
    audit.push(detail);
  }
}
if (table) writeFileSync(table, audit.join('\n') + '\n', {flag: 'wx'});
if (!files.length && !staged) throw Error('전투 검사를 실행할 파일이 없습니다.');
console.log('전투 정적 검사', staged ? '커밋 대상' : '작업 사본', files.length, '파일', audit.length - 1, '위치', count, '건 위반');
if (count) process.exitCode = 1;
