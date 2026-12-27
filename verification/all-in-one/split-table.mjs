// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 여러 판을 정순과 역순으로 잰 기록을 판마다 한 줄로 적는다. 첫 판을 기준으로 한 장이 몇 ms 늘었는지와 다시 잰 폭을 함께 적는다.
// node split-table.mjs <runs 폴더> <기기> <이름> <판,…>     파일 이름: <기기>-<이름>-<차례>-<판>.json
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const [folder, device, label, builds] = process.argv.slice(2), at = new RegExp(`^${device}-${label}-(\\d+)-([a-z0-9]+)\\.json$`);
const every = readdirSync(folder).map(file => at.exec(file)).filter(Boolean).sort((a, b) => a[1] - b[1]).map(([file, turn, build]) => ({ turn: +turn, build, told: JSON.parse(readFileSync(join(folder, file))), app: JSON.parse(readFileSync(join(folder, file.replace(/\.json$/, '-app.json')))) }));
const runs = every.filter(run => !run.told.problem);
const mean = list => list.reduce((all, each) => all + each, 0) / list.length, wide = list => Math.max(...list) - Math.min(...list), two = value => value.toFixed(2), one = value => value.toFixed(1);
console.log('FPS 표시: ' + every.map(run => `${run.turn} ${run.build} ${run.told['FPS 표시'] ?? '기록 없음'}`).join(' · '));
console.log(`${device} ${runs.map(run => run.build).join(' ')}, 그림 ${runs[0]?.told.canvas}`);
for (const scene of [...new Set(runs.flatMap(run => run.told.phases.map(phase => phase.name)))]) {
  console.log(`\n${scene}\n| 판 | 한 장 ms (정순·역순) | 평균 | 첫 판과의 차이 | 폭 | 초당 | p95 ms | 계산 ms | 드로우콜 |\n|---|---|---|---|---|---|---|---|---|`);
  let base;
  for (const build of builds.split(',')) {
    const got = runs.filter(run => run.build === build).flatMap(run => run.told.phases.filter(phase => phase.name === scene)); if (!got.length) { console.log(`| ${build} | 안 잼 |`); continue; }
    const ms = got.map(phase => 1000 / phase.fps), middle = mean(ms); base ??= middle;
    console.log(`| ${build} | ${ms.map(two).join('·')} | ${two(middle)} | ${two(middle - base)} | ${two(wide(ms))} | ${got.map(phase => one(phase.fps)).join('·')} | ${got.map(phase => one(phase.p95)).join('·')} | ${got.map(phase => one(phase.work)).join('·')} | ${got.map(phase => phase.calls).join('·')} |`);
  }
}
console.log('\n기기의 열 ' + every.map(run => `${run.turn} ${run.build} ${[...new Set(run.app.device.map(each => each.heat))].join('→')}`).join(', '));
const cries = every.flatMap(run => [...(run.app.missing ?? []).map(path => run.build + ' 없는 파일 ' + path), ...(run.app.lines ?? []).filter(line => /^[\d.]+ (error|죽음|열기 실패) /.test(line)).map(line => run.build + ' ' + line.slice(0, 160)), ...(run.told.problem ? [run.build + ' ' + run.told.problem] : []), ...(run.told.lost ? [run.build + ' 문맥을 잃음'] : [])]);
console.log('오류와 없는 파일 ' + cries.length, cries.slice(0, 5));
