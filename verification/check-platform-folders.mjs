// 정본: [플랫폼 폴더](../AGENTS.md#플랫폼-폴더)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { judge, kept } from './platform-folders/rules.mjs';

const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(path => path && existsSync(path));
const errors = judge(paths, path => readFileSync(path, 'utf8'));
for (const error of errors) console.error(error);
console.log(`플랫폼 폴더 검사 파일 ${paths.length}개, 예외 ${Object.keys(kept).length}개, 위반 ${errors.length}건`);
process.exit(errors.length ? 1 : 0);
