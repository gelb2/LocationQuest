// 정본: [장면 검사](../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 실제 서울 조각과 전투를 화면 없이 열어 GPU로 보내는 것을 모두 세고 조건표, 성능 예산과 견준다. 휴대폰과 데스크톱의 일반모드와 전투, 네 화면을 본다. 하나라도 어긋나거나 세지 못한 종류가 있으면 빌드를 멈춘다.
// 쓰는 법: npm run check:draw-scene [-- tree LOD merge.js] [--device=phone] [--part=lap]. 글자를 주면 그 글자가 든 줄만 본다. `--list` 는 목록만 찍고 이어 간다(치트빌드).
// 화면마다 두 벌로 나눠 프로세스를 따로 열고, 한 벌은 메모리를 1GB보다 적게 쓴다. 읽은 소스와 자료가 한 글자도 다르지 않으면 앞서 본 답을 다시 쓴다(`.local-data/draw-scene/`).
import { chains, runPart } from './draw-rules/run.mjs';
import { remember, remembered, roomFor } from './draw-rules/memo.mjs';
import { cheatStops } from './draw-rules/stage.mjs';

const given = process.argv.slice(2), only = given.filter(each => !each.startsWith('--')), goesOn = given.includes('--list') && !cheatStops.rules, value = name => given.find(each => each.startsWith(`--${name}=`))?.split('=')[1];
const wanted = chains(value('device'), value('part')), views = [];

/** 한 화면의 벌을 차례로 연다. 뒤 벌은 앞 벌에서 찍은 종류를 받아 나머지를 찾아간다. */
async function openChain([device, ids]) {
  const seen = new Set();
  for (const part of ids) {
    const key = { device, part, seen: [...seen] }, known = remembered(key), answer = known ?? await runPart(key, { say: text => console.log(`${device} ${part}: ${text}`) });
    if (!known) remember(key, answer);
    for (const kind of answer.view.seen) seen.add(kind);
    views.push({ ...answer.view, device, part, again: Boolean(known) });
  }
}

const waiting = [...wanted], lane = async () => { while (waiting.length) await openChain(waiting.shift()); };
try { await Promise.all(Array.from({ length: Math.min(waiting.length, roomFor()) }, lane)); } catch (error) { console.error(error.message); process.exit(1); }

let count = 0;
for (const [name, own] of Map.groupBy(wanted.flatMap(([device, ids]) => ids.map(part => views.find(view => view.device === device && view.part === part))), ({ name }) => name)) {
  // 같은 종류의 같은 조건은 앞 벌에서 찾은 줄 하나만 남긴다.
  const told = new Set(), rows = own.flatMap(({ found }) => { const fresh = found.filter(({ kind, slot }) => ['예산', '장면', '종류', '화면 밖 컬링'].includes(slot) || !told.has(kind + slot)); for (const { kind, slot } of found) told.add(kind + slot); return fresh; });
  const lines = [...new Set(rows.map(({ kind, label, slot, why, at, more }) => `${label ? `${label}(${kind})` : kind ?? '전체'} ${slot}: ${why}${at ? ' | ' + at : ''}${more ? ` 외 ${more}개` : ''}`))].filter(row => !only.length || only.some(word => row.includes(word))).sort();
  count += lines.length;
  console.log(`\n[${name}] 어긋난 줄 ${lines.length}개${own.every(({ again }) => again) ? ' (같은 소스에서 앞서 본 답)' : ''}`);
  if (!only.length) for (const { table } of own) if (table) console.log(table);
  if (lines.length) console.error(lines.join('\n'));
}
console.log(count ? `\n조건표와 어긋난 줄 ${count}개. ${goesOn ? '측정용 치트빌드라 목록만 찍고 이어 갑니다.' : '모두 고쳐야 빌드합니다.'}` : '\n네 화면에 그려지는 것이 모두 조건표대로입니다.');
process.exitCode = count && !goesOn ? 1 : 0;
