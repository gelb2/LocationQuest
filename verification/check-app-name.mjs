// 정본: [앱 이름](../AGENTS.md#앱-이름)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { judge, places } from './app-name/rules.mjs';

const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'desktop', 'ios', 'android', 'tauri', 'game-map/index.html', 'game-map/explore.html', 'game-map/battle.html', 'game-map/src', 'game-mode/index.html', 'game-mode/src'], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(path => path && existsSync(path));
const errors = judge(paths, path => readFileSync(path, 'utf8'));
for (const error of errors) console.error(error);
console.log(`앱 이름 검사 자리 ${places.length}곳, 파일 ${paths.length}개, 위반 ${errors.length}건`);
process.exit(errors.length ? 1 : 0);
