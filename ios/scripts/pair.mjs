// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 묶음에 든 판을 번갈아 켜고 재어 표로 적는다. 판마다 앱을 새로 켠다. 맥에서 도는 앱이면 메모리도 함께 적는다.
// node ios/scripts/pair.mjs <iphone | ipad | mac | "sim:이름"> --order=y70,h5,h5,y70 [--seconds=60] [--fell=40] [--rest=60] [--label=이름] [--only=장면] [--far] [--before=h5]
// --before 에는 첫 화면의 문이 없던 옛 판만 적는다. 그 판은 전투 주소로 연다.
import { closeSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanAfter } from '../../scripts/clean-builds/after.mjs';
import { pairSheet } from '../../verification/cheat/pair-sheet.mjs';
import { built } from './build.mjs';
import { launch, simulator } from './device.mjs';
import { entryOf, onMac, options, own, run, trial } from './local.mjs';
import { watchMemory } from './memory.mjs';
import { stillOn } from './round.mjs';

const { value, plain: [name] } = options(process.argv.slice(2)), label = value('label', 'pair'), seconds = Number(value('seconds', 60)), fell = Number(value('fell', 40)), order = value('order', '').split(',').filter(Boolean), runs = [];
if (!name || !order.length) { console.error('기기와 판의 차례가 필요합니다'); process.exit(2); }
// 맥에서는 판마다 구운 앱을 다시 복사해 켠다. 다 잴 때까지 열어 두어 다른 세션의 빌드 정리가 쓰는 중으로 보게 한다.
const held = name === 'mac' ? openSync(join(built('mac'), trial.target)) : undefined;
for (const [i, build] of order.entries()) {
  if (i) await new Promise(done => setTimeout(done, Number(value('rest', 60)) * 1000));
  const memory = onMac(name) ? watchMemory() : undefined;
  const files = await launch(name, { name: `${label}-${i + 1}-${build}`, build, scene: 'pair', seconds, fell, ...entryOf(value, build), ...Object.fromEntries(['only', 'far'].filter(key => value(key)).map(key => [key, value(key)])) }, { wait: seconds * (fell ? 2 : 1) + 300, hear(line) { memory?.hear(line); if (!/^\[(?:보고|log|warn)\]/.test(line)) console.log(i + 1, build, line.slice(0, 200)); } });
  memory?.stop();
  const read = path => path ? JSON.parse(readFileSync(path)) : undefined;
  runs.push({ build, told: read(files.told), app: read(files.app), memory: memory?.marks });
  writeFileSync(join(own, 'runs', `${name}-${label}.md`), pairSheet(runs));
}
console.log(pairSheet(runs));
const good = runs.every(({ told, app }) => told?.complete && !told.problem && !app?.missing?.length);
if (held !== undefined) closeSync(held);
// 기기와 맥에서는 끄지 못하면 launch 가 던진다. 시뮬레이터만 여기서 다시 본다.
const off = () => { try { return !name.startsWith('sim:') || !stillOn(run('ps', ['-axww', '-o', 'command=']), simulator(name)); } catch { return false; } };
if (good && off()) cleanAfter(trial.work, '번갈아 재기 끝');
process.exit(good ? 0 : 1);
