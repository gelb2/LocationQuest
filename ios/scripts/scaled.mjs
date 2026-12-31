// 정본: [시뮬레이터 값을 기기 값으로 바꾸는 법](../../design/RENDERING-STRATEGY-CANON.md#시뮬레이터-값을-기기-값으로-바꾸는-법)
// Instruments 의 기록과 바퀴의 결과를 한 시간축에 놓고, 구간마다 WebGL 스레드와 그래픽 칩이 쓴 ms 를 읽는다.
// 켜거나 재지 않는다. 회차는 round.mjs 가 돌린다.
import { createReadStream, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { litAt, solve } from '../../game-map/src/cheat/parts/fit.js';
import { lead, tail } from '../../game-map/src/cheat/parts/shade.js';
import { median } from '../../verification/test-gate/middle.mjs';
import { run } from './local.mjs';
import { find, tree } from './trace.mjs';

/** 시뮬레이터 앱의 Metal 명령은 맥의 이 프로세스가 그래픽 칩에 넘긴다. 헤비멕1의 기록에서는 SimMetalHost 에 잡혔고 앱 이름의 구간은 0개였다. 화면을 합치는 SimRenderServer 는 넣지 않는다. */
const host = /SimMetalHost|MTLSimDriverHost/, webgl = /RemoteGraphicsContextGL/, software = /SoftwareRenderer|GLRendererFloat|SwiftShader|llvmpipe/i;

/** 바퀴마다 여섯 구간의 [이름, 시작, 끝](ms, 1970년부터). 바퀴가 떠난 시각과 시각표로 셈한다. */
export const windowsOf = ({ left }, legs) => legs.map(([name, end], i) => ({ name, from: left + (legs[i - 1]?.[1] ?? 0) * 1000, to: left + end * 1000 }));
/** 겹친 구간을 한 번만 세어 더한다. */
export function covered(list, from, to) {
  let sum = 0, end = from;
  for (const [a, b] of list) { const start = Math.max(a, end), stop = Math.min(b, to); if (stop > start) { sum += stop - start; end = stop; } }
  return sum;
}
const number = node => Number(node?.words ?? 0), pidOf = node => Number(/\((\d+)\)$/.exec(node?.label ?? '')?.[1] ?? NaN);
/** 내보낸 표(XML)의 줄을 하나씩 읽는다. 기록 하나의 표가 수백 MB 라 통째로 읽지 않는다. */
export async function rowsOf(lines, each) {
  const kept = new Map(); let open = '';
  for await (const line of lines) {
    if (!open && !line.includes('<row>')) continue;
    open += (open ? '\n' : '') + line;
    if (!line.includes('</row>')) continue;
    for (const [, row] of open.matchAll(/<row>([\s\S]*?)<\/row>/g)) each(tree(row, kept));
    open = '';
  }
}
/** Time Profiler: 웹 메인 스레드와 WebGL 스레드의 표본 [시각 ms, 무게 ms]. `soft` 는 그래픽 칩 대신 CPU 로 그리는 함수가 WebGL 쪽 프로세스에서 쓴 ms 다. */
export async function samplesOf(lines, ids) {
  const out = { main: [], webgl: [], soft: 0, gpuProcess: 0 };
  await rowsOf(lines, row => {
    const thread = find(row, 'thread')?.label ?? '', pid = pidOf(find(row, 'process')), time = number(find(row, 'sample-time')) / 1e6, weight = number(find(row, 'weight')) / 1e6;
    if (pid === ids.web && /^Main Thread/.test(thread)) out.main.push([time, weight]);
    if (pid !== ids.gpu) return;
    out.gpuProcess += weight;
    if (webgl.test(thread)) out.webgl.push([time, weight]);
    const stack = find(row, 'backtrace') ?? find(row, 'tagged-backtrace');
    if (stack?.children.some(({ label }) => software.test(label))) out.soft += weight;
  });
  return out;
}
/** Metal System Trace: 그래픽 칩이 일한 구간 [시작 ms, 끝 ms]. 프로세스마다 나눠 담는다. */
export async function chipOf(lines) {
  const owners = new Map();
  await rowsOf(lines, row => {
    const process = row.children.find(({ name }) => name === 'process') ?? find(row, 'process'), start = number(find(row, 'start-time')) / 1e6, length = number(find(row, 'duration')) / 1e6;
    if (!process) return;
    if (!owners.has(process.label)) owners.set(process.label, []);
    owners.get(process.label).push([start, start + length]);
  });
  for (const list of owners.values()) list.sort((a, b) => a[0] - b[0]);
  return owners;
}
const hostGroup = name => { const match = /^(.+?):\s*[^:()]+\)?\s*\(\d+\)\)?$/.exec(name); return match ? `${match[1]})` : name; };
/** 우리 게임의 칩 시간을 고른다. 같은 시뮬레이터의 큐(defau/rende 등)는 하나로 묶고, 다른 시뮬레이터의 일이 10% 넘게 섞였으면 고르지 않는다. */
export function ourChip(owners, ids) {
  const total = list => covered(list, -Infinity, Infinity), own = [...owners].find(([name]) => pidOf({ label: name }) === ids.gpu);
  if (own) return { by: own[0], list: own[1] };
  const grouped = new Map();
  for (const [name, list] of owners) {
    if (!host.test(name)) continue;
    const key = hostGroup(name), entry = grouped.get(key);
    if (entry) { entry.by = key; for (const item of list) entry.list.push(item); }
    else grouped.set(key, { by: key, list: list.slice() });
  }
  const hosts = [...grouped.values()].map(group => { group.list.sort((a, b) => a[0] - b[0]); return { ...group, ms: total(group.list) }; }).sort((a, b) => b.ms - a.ms), rest = hosts.slice(1).reduce((sum, { ms }) => sum + ms, 0);
  return hosts.length && hosts[0].ms > 0 && rest <= hosts[0].ms * .1 ? hosts[0] : undefined;
}
/** 화면을 합치는 프로세스가 칩을 쓴 ms. 게임의 값에 넣지 않고 따로 적는다. */
export const mixing = owners => (from, to) => [...owners].filter(([name]) => /^(?:SimRenderServer|WindowServer)\b/.test(name)).reduce((sum, [, list]) => sum + covered(list, from, to), 0);
/** 그래픽 칩으로 그렸으면 `gpu`, CPU 로 그렸으면 `software`, 둘 다 확인되지 않으면 `unknown`. */
export const rendererOf = ({ soft, gpuProcess }, chip) => soft > gpuProcess * .02 ? 'software' : chip ? 'gpu' : 'unknown';

export const legsOf = report => report.scene.legs, plain = report => report.spans.filter(span => span.kind === 'base');
/** 같은 이름의 구간을 모두 더해 한 장의 ms 로 나눈다. `took(시작, 끝)` 은 그 사이에 쓴 ms 다. 기록이 덮지 못한 바퀴는 뺀다. */
export function perFrame(report, trace, took, spans = plain(report)) {
  const legs = legsOf(report), sums = Object.fromEntries(legs.map(([name]) => [name, { ms: 0, frames: 0 }]));
  let laps = 0;
  for (const span of spans) {
    const windows = windowsOf(span, legs);
    if (windows[0].from < trace.from || windows.at(-1).to > trace.to) continue;
    laps++;
    for (const { name, from, to } of windows) { sums[name].ms += took(from - trace.from, to - trace.from); sums[name].frames += span.phases[name].frames; }
  }
  return { laps, parts: Object.fromEntries(Object.entries(sums).map(([name, { ms, frames }]) => [name, frames ? ms / frames : null])) };
}
export const weighed = list => (from, to) => list.reduce((sum, [time, weight]) => time >= from && time < to ? sum + weight : sum, 0);
/** `n` 번째 바퀴의 구간별 값. 메인 계산, 드로우콜, 삼각형은 추적기를 끈 바퀴의 것이고, `web` 과 `chip` 은 같은 차례의 바퀴를 저마다의 기록에서 읽은 것이다. */
export const sectionsOf = (report, web, chip, n) => { const span = plain(report)[n]; return legsOf(report).map(([name]) => ({ name, main: span?.phases[name].cpu ?? null, webgl: web.parts[name], gpu: chip.parts[name], calls: span?.phases[name].calls ?? null, triangles: span?.phases[name].triangles ?? null, script: span?.phases[name].script ?? null, mean: span?.phases[name].mean ?? null })); };

/** 기록 하나에서 표를 내보내 읽는다. 읽은 뒤 XML 은 지운다. */
export async function read(trace, schema, take) {
  const xml = trace + '.' + schema + '.xml';
  run('xcrun', ['xctrace', 'export', '--input', trace, '--xpath', `/trace-toc/run[@number="1"]/data/table[@schema="${schema}"]`, '--output', xml]);
  try { return await take(createInterface({ input: createReadStream(xml), crlfDelay: Infinity })); } finally { rmSync(xml, { force: true }); }
}
/** 기록의 처음과 끝(ms, 1970년부터). */
export function spanOf(toc) { const from = Date.parse(/<start-date>([^<]+)/.exec(toc)?.[1]), seconds = Number(/<duration>([\d.]+)/.exec(toc)?.[1]); if (!from || !seconds) throw new Error('기록의 시각을 읽지 못함'); return { from, to: from + seconds * 1000 }; }
export const timeOf = trace => spanOf(run('xcrun', ['xctrace', 'export', '--input', trace, '--toc']));
/** 끈 바퀴와 켠 바퀴의 한 장 값을 회귀로 풀어 항목마다의 몫 { value, low } 를 낸다. `value(span)` 이 없는 바퀴는 뺀다. `floor` 는 모두 끈 바퀴의 값이다. 셋 다 일한 시간만 세므로 화면 주기를 기다린 시간이 들지 않는다. */
export function costsOf(spans, ids, value) {
  const taken = spans.map(span => ({ ...span, cost: value(span) })).filter(({ cost }) => Number.isFinite(cost)), solved = solve(taken, ids, 'cost', [], false);
  const bottom = taken.filter(({ kind }) => kind === 'all').map(({ cost }) => cost), least = Math.min(...bottom);
  return { ...Object.fromEntries(ids.map(id => [id, solved.parts?.[id] && { value: solved.parts[id].value, low: solved.parts[id].low }])), floor: bottom.length ? { value: bottom.reduce((sum, n) => sum + n, 0) / bottom.length, low: least } : undefined };
}
/** 항목마다 켠 바퀴에서 끈 바퀴를 뺀 드로우콜과 트리스. 적의 수가 바퀴마다 달라 생기는 차이는 모든 회차의 가운데값으로 거른다. 네 번보다 적게 껐으면 못 센 것이다. `floor` 는 모두 끈 바퀴의 수다. */
export function countsOf(reports, ids) {
  const of = (id, key) => {
    const list = reports.flatMap(({ spans }) => spans.filter(({ kind, off }) => id === 'floor' ? kind === 'all' : kind === 'one' && off[0] === id).map(span => id === 'floor' ? span[key] : (litAt(spans.filter(({ kind, lap }) => kind === 'base' && lap === span.lap), span, key) ?? NaN) - span[key])).filter(Number.isFinite);
    return list.length >= 4 ? median(list) : undefined;
  };
  return Object.fromEntries([...ids, 'floor'].map(id => [id, { calls: of(id, 'calls'), triangles: of(id, 'triangles') }]));
}
/** 바퀴마다 적은 `shade`(game-map/src/cheat/parts/shade.js)에서 그림자의 수를 읽는다. 그림자 맵을 그리는 동안 부른 수를 장마다 바로 센 것이라 끈 바퀴와 견주지 않는다.
 * 나머지 장은 바퀴의 평균, 다시 그린 장은 바퀴에서 가장 많은 장을 쓰고 바퀴들의 가운데값을 낸다. 다시 그리는 때는 장의 수가 아니라 카메라가 옮겨 간 거리와 시간이 정한다.
 * 맥은 기기보다 장을 더 많이 그려 몫이 작게 나오므로, 방어선인 초당 40장보다 많이 그린 바퀴는 40장으로 센다. */
export function shadesOf(spans, seconds) {
  if (!spans.length || !spans.every(({ shade }) => shade?.frames && Number.isFinite(shade.calls))) return {};
  const peak = key => { const list = spans.filter(({ shade }) => shade.whole.length).map(({ shade }) => Math.max(...shade.whole.map(each => each[key]))); return list.length ? median(list) : 0; };
  return { calls: median(spans.map(({ shade }) => shade.calls)), triangles: median(spans.map(({ shade }) => shade.triangles)), whole: { calls: peak('calls'), triangles: peak('triangles') }, share: spans.reduce((sum, { shade }) => sum + shade.redrawn, 0) / spans.reduce((sum, { shade }) => sum + Math.min(shade.frames, 40 * seconds), 0) };
}
const enough = 4, average = list => list.length >= enough ? list.reduce((sum, n) => sum + n, 0) / list.length : null;
/** 그림자를 다시 그린 장에 한 장마다 더 든 메인 계산. */
export const redrawMain = spans => average(spans.flatMap(({ shade }) => shade?.whole ?? []).filter(({ before }) => before !== undefined).map(({ cpu }) => cpu));
/** 같은 장에 WebGL 스레드나 그래픽 칩이 더 쓴 ms. 앞의 여섯 장이 쓴 평균만큼을 빼고 다시 그린 장의 수로 나눈다. 일은 다음 장에서도 이어지므로 뒤의 두 장까지 본다. 네 번보다 적게 보였으면 null 이다. */
export const redrawTook = (spans, trace, took) => average(spans.flatMap(({ left, shade }) => (shade?.whole ?? []).filter(({ before }) => before !== undefined && left + before >= trace.from).filter(({ to }) => left + to <= trace.to).map(({ run: many, before, from, to }) => {
  const at = ms => left + ms - trace.from, usual = took(at(before), at(from)) / lead;
  return (took(at(from), at(to)) - usual * (many + tail)) / many;
})));
export const lapValue = (report, time, took) => span => { const { laps, parts } = perFrame(report, time, took, [span]); if (!laps) return NaN; const frames = legsOf(report).map(([name]) => span.phases[name].frames); return legsOf(report).reduce((sum, [name], i) => sum + (parts[name] ?? 0) * frames[i], 0) / frames.reduce((sum, n) => sum + n, 0); };
