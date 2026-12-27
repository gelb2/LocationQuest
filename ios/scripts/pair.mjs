// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 묶음에 든 판을 번갈아 켜고 재어 표로 적는다. 판마다 앱을 새로 켠다.
// node ios/scripts/pair.mjs <기기> --order=y70,h5,h5,y70 [--seconds=60] [--fell=40] [--rest=60] [--label=이름]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pairSheet } from '../../verification/cheat/pair-sheet.mjs';
import { launch } from './device.mjs';
import { options, own } from './local.mjs';

const { value, plain: [name] } = options(process.argv.slice(2)), label = value('label', 'pair'), seconds = Number(value('seconds', 60)), fell = Number(value('fell', 40)), order = value('order', '').split(',').filter(Boolean), runs = [];
if (!name || !order.length) { console.error('기기와 판의 차례가 필요합니다'); process.exit(2); }
for (const [i, build] of order.entries()) {
  if (i) await new Promise(done => setTimeout(done, Number(value('rest', 60)) * 1000));
  const files = await launch(name, { name: `${label}-${i + 1}-${build}`, build, scene: 'pair', seconds, fell }, { wait: seconds * (fell ? 2 : 1) + 240, hear: line => { if (!/^\[(?:보고|log|warn)\]/.test(line)) console.log(i + 1, build, line.slice(0, 200)); } });
  const read = path => path ? JSON.parse(readFileSync(path)) : undefined;
  runs.push({ build, told: read(files.told), app: read(files.app) });
  writeFileSync(join(own, 'runs', `${name}-${label}.md`), pairSheet(runs));
}
console.log(pairSheet(runs));
process.exit(runs.every(({ told }) => told?.complete && !told.problem) ? 0 : 1);
