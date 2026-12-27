// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 묶음에 든 판을 번갈아 켜고 재어 표로 적는다. 판마다 앱을 새로 켠다. 맥에서 도는 앱이면 메모리도 함께 적는다.
// node ios/scripts/pair.mjs <iphone | ipad | mac | "sim:이름"> --order=y70,h5,h5,y70 [--seconds=60] [--fell=40] [--rest=60] [--label=이름] [--only=장면] [--far]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pairSheet } from '../../verification/cheat/pair-sheet.mjs';
import { launch } from './device.mjs';
import { onMac, options, own } from './local.mjs';
import { watchMemory } from './memory.mjs';

const { value, plain: [name] } = options(process.argv.slice(2)), label = value('label', 'pair'), seconds = Number(value('seconds', 60)), fell = Number(value('fell', 40)), order = value('order', '').split(',').filter(Boolean), runs = [];
if (!name || !order.length) { console.error('기기와 판의 차례가 필요합니다'); process.exit(2); }
for (const [i, build] of order.entries()) {
  if (i) await new Promise(done => setTimeout(done, Number(value('rest', 60)) * 1000));
  const memory = onMac(name) ? watchMemory() : undefined;
  const files = await launch(name, { name: `${label}-${i + 1}-${build}`, build, scene: 'pair', seconds, fell, ...Object.fromEntries(['only', 'far'].filter(key => value(key)).map(key => [key, value(key)])) }, { wait: seconds * (fell ? 2 : 1) + 300, hear(line) { memory?.hear(line); if (!/^\[(?:보고|log|warn)\]/.test(line)) console.log(i + 1, build, line.slice(0, 200)); } });
  memory?.stop();
  const read = path => path ? JSON.parse(readFileSync(path)) : undefined;
  runs.push({ build, told: read(files.told), app: read(files.app), memory: memory?.marks });
  writeFileSync(join(own, 'runs', `${name}-${label}.md`), pairSheet(runs));
}
console.log(pairSheet(runs));
process.exit(runs.every(({ told, app }) => told?.complete && !told.problem && !app?.missing?.length) ? 0 : 1);
