// V8의 CPU 기록(.cpuprofile)에서 자기 시간이 가장 긴 함수를 한 장당 ms로 뽑는다. 줄인 이름은 같은 코드를 --sourcemap으로 다시 구운 폴더의 .map으로 되돌린다.
// node hot-functions.mjs <기록.cpuprofile> <.map이 든 assets 폴더> <잰 동안의 장수> [몇 개]
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { TraceMap, originalPositionFor, sourceContentFor } = createRequire(import.meta.url)('@jridgewell/trace-mapping');
const [file, assets, frames, top = 10] = process.argv.slice(2), { nodes, samples, timeDeltas } = JSON.parse(readFileSync(file)), by = new Map(nodes.map(n => [n.id, n])), maps = new Map(), self = new Map(), total = new Map();
for (const n of nodes) for (const c of n.children ?? []) by.get(c).parent = n;
/** 해시까지 같은 파일의 .map만 믿는다. 줄인 글이 조금이라도 다르면 자리가 어긋난다. 없으면 줄인 이름을 그대로 적는다. */
function mapOf(url) { const path = join(assets, url.split('/').at(-1) + '.map'); if (!maps.has(path)) maps.set(path, existsSync(path) ? new TraceMap(readFileSync(path, 'utf8')) : undefined); return maps.get(path); }
function key({ callFrame: { functionName, url, lineNumber, columnNumber } }) {
  if (!url) return functionName || '(이름 없음)';
  const map = mapOf(url), at = map && originalPositionFor(map, { line: lineNumber + 1, column: columnNumber }); if (!at?.source) return `${functionName || '·'} ${url.split('/').at(-1)}:${lineNumber + 1}:${columnNumber}`;
  // 함수가 시작하는 원본 줄에서 이름을 읽는다. 화살표 함수처럼 이름이 앞에 붙는 꼴도 줄째 적으면 알아볼 수 있다.
  const line = sourceContentFor(map, at.source)?.split('\n')[at.line - 1]?.trim().slice(0, 70) ?? ''; return `${at.name ?? functionName ?? '·'} — ${at.source.replace(/^(\.\.\/)+/, '')}:${at.line}  ${line}`;
}
let all = 0; const keys = new Map(nodes.map(n => [n.id, key(n)]));
samples.forEach((id, i) => { const dt = (timeDeltas[i] ?? 0) / 1000, seen = new Set(); let n = by.get(id); all += dt; self.set(keys.get(id), (self.get(keys.get(id)) ?? 0) + dt); for (; n; n = n.parent) { const k = keys.get(n.id); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + dt); } } });
const idle = (self.get('(idle)') ?? 0) + (self.get('(program)') ?? 0);
console.log(`기록 ${(all / 1000).toFixed(1)}초, 장 ${frames}, 한 장에 자바스크립트 ${((all - idle) / frames).toFixed(2)}ms, 브라우저 자체 ${((self.get('(program)') ?? 0) / frames).toFixed(2)}ms`);
for (const [title, list] of [['자기 시간', self], ['부른 것까지', total]]) { console.log(title); for (const [k, v] of [...list].filter(([k]) => !/^\((idle|program|root)\)$/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, title === '자기 시간' ? +top : +top + 8)) console.log(`  ${(v / frames).toFixed(2)}ms  ${k}`); }
