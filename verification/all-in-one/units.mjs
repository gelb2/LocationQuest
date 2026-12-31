// 유닛테스트를 모두 돌려 파일마다의 결과를 한 벌로 적는다. 두 갈래까지만 함께 돈다. 실패해도 끝까지 돈다.
// node units.mjs <쓸 파일.json> [시험 파일 묶음(글롭)…]   묶음을 주지 않으면 전체다.
import { spawnSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [out, ...asked] = process.argv.slice(2), root = resolve(import.meta.dirname, '../..');
const all = ['game-map/src/**/*.test.js', 'game-mode/tools/unit-factory/tests/*.test.mjs', 'verification/**/*.test.mjs', 'cloudflare/*.test.mjs', 'ios/tests/*.test.mjs', 'desktop/tauri/tests/*.test.mjs', 'tauri/tests/*.test.mjs', 'android/tools/*.test.mjs', 'scripts/**/*.test.mjs'];
const files = [...new Set((asked.length ? asked : all).flatMap(g => globSync(g, { cwd: root })))].filter(f => !f.includes('node_modules')).sort(), found = {}, codes = [];
// 한 번에 다 띄우면 메모리가 넘친다. 예순 개씩 나눠 두 갈래로 돌린다.
// 첫 줄에 조건을 적은 시험(서버 쪽 모듈을 읽는 것)은 그 조건으로 따로 돌린다.
const server = files.filter(f => /--conditions=react-server/.test(readFileSync(join(root, f), 'utf8').split('\n', 1)[0])), plain = files.filter(f => !server.includes(f));
for (const { list, flags } of [...Array.from({ length: Math.ceil(plain.length / 60) }, (_, i) => ({ list: plain.slice(i * 60, i * 60 + 60), flags: [] })), ...server.length ? [{ list: server, flags: ['--conditions=react-server'] }] : []]) {
  const part = `${out}.part`, { status } = spawnSync(process.execPath, [...flags, '--test', '--test-concurrency=2', `--test-reporter=${join(import.meta.dirname, 'per-file.mjs')}`, `--test-reporter-destination=${part}`, ...list], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  codes.push(status); if (existsSync(part)) { Object.assign(found, JSON.parse(readFileSync(part, 'utf8'))); rmSync(part); }
}
// 한 줄도 적히지 않은 파일은 통과로 세지 않는다.
const silent = files.filter(f => !found[f]), bad = Object.entries(found).filter(([, r]) => r.fail);
writeFileSync(out, JSON.stringify({ files: files.length, silent, codes, found }, null, 1));
const sum = key => Object.values(found).reduce((n, r) => n + r[key], 0);
console.log(`시험 파일 ${files.length}, 통과 ${sum('pass')}, 실패 ${sum('fail')}, 건너뜀 ${sum('skip')}, 결과가 없는 파일 ${silent.length}`);
for (const [file, r] of bad) for (const line of r.bad) console.log('실패', file, line);
for (const f of silent) console.log('결과 없음', f);
process.exit(bad.length || silent.length || codes.some(Boolean) ? 1 : 0);
