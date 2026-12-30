// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 회차 하나를 처음부터 끝까지 돌리고 합격인지 정한다. 아이폰과 아이패드는 시뮬레이터에서 재어 기기 값으로 바꾸고, mac 은 타우리 치트 앱에서 바로 잰다. 합격이면 0, 아니면 1, 재지 못했으면 3 으로 끝난다.
// node ios/scripts/round.mjs "sim:iPhone Air" | mac --build=판 [--base=견줄 판] [--laps=4] [--items=1,2,… | --items=none] [--river] [--long] [--before=판,판] [--keep-traces]
// 첫 화면의 단추로 전투에 들어간다. --before 에는 첫 화면의 문이 없던 옛 판만 적고, 그 판은 전투 주소로 연다.
// --base 는 같은 난수와 바퀴로 앞 판도 재어 늘어난 ms 를 적는다. --river 는 한강 옆에서 달리고 그곳의 예산표를 쓴다. --long 은 합격한 판만 추적기 없이 10분을 더 달린다.
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { desktop, file as main } from '../../scripts/app-name.mjs';
import { cleanAfter } from '../../scripts/clean-builds/after.mjs';
import { runMacApp } from '../../tauri/scripts/mac-app.mjs';
import { switchOf, thirteen } from '../../game-map/src/cheat/parts/kinds.js';
import { holdGpu } from '../../verification/cheat/gpu-lock.mjs';
import { entryScript, homeAddress, oldAddress } from '../../verification/cheat/home-entry.mjs';
import { judgeMemory, memoryTable } from '../../verification/test-gate/budget.mjs';
import { macAdded, macSheet, macVerdict, picture as macPicture } from '../../verification/test-gate/mac.mjs';
import { bench, scales, shortfall, spots } from '../../verification/test-gate/scale.mjs';
import { addedOf, finalOf, partOf, sheetOf, splitOf, spread, verdictOf } from '../../verification/test-gate/verdict.mjs';
import { built } from './build.mjs';
import { boot, install, launch, simulator, stop } from './device.mjs';
import { direct, entryOf, onMac, options, own, root, run, trial, web } from './local.mjs';
import { watchMemory } from './memory.mjs';
import { chipOf, costsOf, countsOf, covered, lapValue, mixing, ourChip, perFrame, plain, read, redrawMain, redrawTook, rendererOf, samplesOf, sectionsOf, shadesOf, timeOf, weighed } from './scaled.mjs';
import { record } from './trace.mjs';

/** 재는 자리와 관문의 이름. 시뮬레이터는 그 기기의 값으로 바꾸고, `mac` 은 맥의 타우리 앱이다. */
export const stands = { 'sim:iPhone Air': 'iphone', 'sim:iPad Air 13-inch (M4)': 'ipad', mac: 'desktop' };
const pictureOf = id => id === 'desktop' ? macPicture : scales[id].picture;
/** 시작할 때 도는 셈의 상한(ms). 열이 오르지 않은 아이폰 에어가 141~145ms 였다. 가속이 꺼지면 수십 배가 된다. */
export const slowLoop = 200;
/** 재는 동안 돌면 안 되는 일. 굽기, 전체 시험, 다른 치트빌드, 다른 기록이다. */
const heavy = /\bxcodebuild\b|\brustc\b|\bcargo (?:build|rustc|test)|vite(?:\.js)? build|node --test|npm (?:run )?test|xctrace record|SBCheat\.app|Breach Validation\.app|playwright|gradle/i;
/** 셸이 받은 글에 낱말만 든 줄은 뺀다. 셸이 정말 그 일을 돌리면 자식 프로세스가 따로 나온다. */
const shell = /^\S*\b(?:zsh|bash|sh) -/;
export const busyWith = (list, mine) => list.split('\n').map(line => /^\s*(\d+)\s+(.*)$/.exec(line)).filter(found => found && !mine.includes(Number(found[1])) && !shell.test(found[2]) && heavy.test(found[2])).map(([, pid, what]) => `${pid} ${what.slice(0, 80)}`);
/** 켜진 시뮬레이터 가운데 이 회차의 것이 아닌 것의 이름. */
export const othersOn = (devices, udid) => Object.values(devices).flat().filter(each => each.state === 'Booted' && each.udid !== udid).map(({ name }) => name);
/** 미리 보기의 결과에서 재지 않을 까닭을 고른다. 비면 잰다. */
export function reasons(id, { machine, loopMs, picture, meter, renderer }) {
  const out = [], need = (ok, why) => { if (!ok) out.push(why); };
  need(id === 'desktop' || machine.chip === bench.chip && machine.gpuCores === bench.gpuCores, `배수의 기준이 아닌 맥 ${machine.chip}, 그래픽 코어 ${machine.gpuCores}`);
  need(loopMs <= slowLoop, `스크립트가 제 속도가 아님(시작 계산 ${loopMs}ms, 상한 ${slowLoop}ms)`);
  need(String(picture) === String(pictureOf(id)), `그림 크기 ${picture}, 있어야 할 크기 ${pictureOf(id)}`);
  need(meter === true, 'FPS 표시가 꺼짐');
  need(renderer === 'gpu', renderer === 'software' ? 'WebGL 을 CPU 로 그림' : 'WebGL 을 맥 GPU 로 그리는지 확인되지 않음');
  return out;
}
/** 도심에는 강이 없어 물을 꺼도 빠지는 것이 없다. 세 회차 모두 그럴 때만 0ms 로 치고 `none` 을 적는다. 다른 항목이 그러면 스위치가 듣지 않은 것과 구별되지 않으므로 안 잰 것으로 둔다. */
export const dry = (reports, river) => !river && reports.every(({ rows }) => { const row = rows.find(({ id }) => id === 'water'); return row?.absent && row.hidden === 0; }) ? { water: { ms: 0, low: 0, cpu: 0, gpu: 0, calls: 0, triangles: 0, none: true } } : {};
/** 그림자의 수는 끈 바퀴와 견준 것 대신 장마다 바로 센 것을 쓴다. */
const withShade = (parts, shade) => parts.shadow ? { ...parts, shadow: { ...parts.shadow, calls: undefined, triangles: undefined, ...shade } } : parts;
/** 잰 것(`now`)과 판정(`judged`)으로 회차의 마지막 답을 낸다. 표, 관문이 읽는 원자료(`raw`), 종료 값(`final.code`)이 같은 판정을 쓴다. */
export function conclude(id, { river = false, place, host }, now, judged) {
  const onDesk = id === 'desktop', final = finalOf(judged, now.meter), check = 'floor/' + id + (river ? '-river' : ''), taken = { renderer: 'gpu', picture: now.picture, meter: now.meter, rounds: now.sections };
  const memSummary = now.memory !== undefined ? now.memory : judged.memory?.measured;
  const memEval = judged.memory ?? (memSummary !== undefined ? judgeMemory(id, memSummary) : undefined);
  const memory = memSummary !== undefined ? (memSummary ? { ...memSummary, budget: memEval.limits, verdict: memEval.ok, over: memEval.over } : { budget: memEval.limits, verdict: memEval.ok, over: memEval.over, missing: memEval.missing }) : undefined;
  return { final, check, sheet: onDesk ? macSheet(final, now) : sheetOf(id, final, now),
    raw: { check, verdict: final.verdict, pass: final.pass, missing: final.missing, runs: final.runs, productionRuns: [], place, river, machine: host, ...onDesk ? { direct: taken } : { scaled: { bench: host, shortfall, redraw: now.redraw, ...taken }, parts: final.parts }, first: now.first, split: now.split, spread: now.spread, work95: now.work95, mixing: now.mixing, tracing: now.tracing, ...memory !== undefined && { memory } } };
}
/** 10분 달리기(장 간격과 물리 메모리) 표와 원자료 조각을 만든다. */
export function longReportBlock(id, long, longMem) {
  const all = plain(long), third = Math.floor(all.length / 3), of = spans => spread(spans.flatMap(span => span.gaps));
  const splitRows = all.length >= 3
    ? [['처음 3분의 1', all.slice(0, third)], ['마지막 3분의 1', all.slice(-third)], ['전체', all]]
    : all.length === 2
      ? [['처음 절반', all.slice(0, 1)], ['마지막 절반', all.slice(1)], ['전체', all]]
      : [['전체', all]];
  const lines = ['', '10분 달리기(맥에서 잰 장 간격)', '| 때 | 장 | p50 | p95 | p99 | 가장 긴 장 | 이어서 끊긴 장 |', '| --- | --- | --- | --- | --- | --- | --- |', ...splitRows.map(([called, spans]) => { const s = of(spans); return `| ${called} | ${s.frames} | ${s.p50} | ${s.p95} | ${s.p99} | ${s.max} | ${s.streak} |`; })];
  if (longMem === undefined) return { lines };
  const evalLong = judgeMemory(id, longMem, { long: true });
  lines.push('', memoryTable(id, longMem, { long: true, title: '10분 달리기 물리 메모리 (MiB)' }));
  return { lines, longMemory: longMem ? { ...longMem, budget: evalLong.limits, verdict: evalLong.ok, over: evalLong.over } : { budget: evalLong.limits, verdict: evalLong.ok, over: evalLong.over, missing: evalLong.missing } };
}
export const traceBundlePath = (folder, name, label) => join(folder, `${name.replace(/[^\w-]+/g, '-')}-${label}.trace`);
/** 회차에서 볼 대상 프로세스. 맥과 시뮬레이터의 CPU 표본은 GPU 프로세스(WebGL 스레드)만 붙이고, Metal System Trace 는 호스트 SimMetalHost 를 포함해 전체를 본다. */
export const traceOfKind = (name, kind) => kind === 'memory' ? 'web' : kind === 'cpu' && onMac(name) ? 'gpu' : 'all';
/** 추적기로 기록하고 시각·표본을 읽은 뒤, `--keep-traces` 가 없으면 `.trace` 폴더를 즉시 지워 디스크(ENOSPC) 누적을 막는다. */
export async function runTraced({ name, kind, label, folder, keepTraces = false, recordTrace, keepReport, readTime, readCpu, readGpu }) {
  const expectedTrace = traceBundlePath(folder, name, label);
  let done;
  try {
    done = await recordTrace();
    if (!done) throw new Error('기록 실패 ' + label);
    const out = { ...done, report: keepReport(done.files, label), time: readTime(done.trace) };
    if (kind === 'cpu') out.samples = await readCpu(done.trace, done.ids);
    if (kind === 'gpu') { out.owners = await readGpu(done.trace); out.chip = ourChip(out.owners, done.ids); }
    return out;
  } finally {
    if (!keepTraces) rmSync(done?.trace ?? expectedTrace, { recursive: true, force: true });
  }
}
/** 메모리 기록(Allocations+Leaks)은 프레임의 값에 쓰지 않는다. 맥과 시뮬레이터(onMac)에서 시스템·샌드박스가 웹 프로세스에 붙는 것을 막으면 안 잰 까닭을 적고 이어 간다. */
export async function runMemoryTrace(name, take, notes) {
  try { return await take(); } catch (error) { if (!onMac(name)) throw error; process.exitCode = undefined; notes.memory = '안 잼: ' + error.message; return undefined; }
}
/** 한 번의 실행에 물리 메모리 감시를 붙이고, 오류가 나도 반드시 stop() 으로 타이머를 끈다. */
export async function withMemory(runFn, { enabled = true, watch = watchMemory, hear = () => {} } = {}) {
  const mem = enabled ? watch() : undefined;
  try {
    const result = await runFn(line => { hear(line); mem?.hear(line); });
    return { result, mem };
  } finally {
    mem?.stop();
  }
}
/** 앞선 빌드는 합격했고 켠 것을 모두 되돌린 회차 뒤에만 치운다. 불합격한 판이 최신이라고 앞의 합격한 판을 지우지 않는다. */
export const tidy = (code, returned) => code === 0 && returned;
/** 켠 앱이 아직 도는지. `list` 는 ps 의 명령이다. 끄는 명령은 이미 꺼진 것과 끄지 못한 것을 가르지 않는다. */
export const stillOn = (list, udid) => list.split('\n').some(line => udid ? line.includes(udid) && line.includes(`/${trial.target}.app/`) : line.startsWith(join(root, '.local-data/mac/apps') + '/'));
/** 맥 앱에 줄 조건, 페이지에 넣을 글, 처음 열 주소. 시험판과 같은 입장 대본과 ios/host/start.js 를 그대로 넣는다. */
export const macRun = given => ({ given: Object.fromEntries(Object.entries(given).map(([key, each]) => [key, String(each)])), start: entryScript() + readFileSync(join(root, 'ios/host/start.js'), 'utf8'), path: given.entry === 'address' ? oldAddress(given) : homeAddress(given) });
/** 미리 보기 회차 설정. 첫 바퀴가 시작할 때 xctrace 가 붙기 시작하므로(~2초 지연) 두 번째 바퀴가 기록 창 안에 들도록 2바퀴/60초로 둔다. */
export const lookSpec = { given: { rounds: 2, escort: 0 }, seconds: 60 };
/** 한 장에 칩이 0.5ms 도 쓰지 않았으면 화면을 합치는 일만 칩이 하고 WebGL 은 CPU 가 그린 것으로 본다. */
export const lit = each => {
  if (!each?.chip) return false;
  const values = Object.values(perFrame(each.report, each.time, (from, to) => covered(each.chip.list, from, to)).parts);
  return values.length > 0 && values.every(ms => ms >= .5);
};
class Refused extends Error {}
const machine = () => ({ chip: run('sysctl', ['-n', 'machdep.cpu.brand_string']).trim(), cores: Number(run('sysctl', ['-n', 'hw.physicalcpu'])), gpuCores: Number(/"gpu-core-count" = (\d+)/.exec(run('ioreg', ['-rc', 'AGXAccelerator', '-d', '1']))?.[1]) });
/** 열 분에 드는 바퀴의 수. 한 바퀴는 자리로 돌아가는 시간까지 16.4초쯤이다. */
const longLaps = Math.ceil(600 / 16.4);
const cpuOf = report => { const spans = plain(report).slice(1); return spans.reduce((sum, span) => sum + span.cpu, 0) / spans.length; };

async function round(name, value) {
  const id = stands[name], build = value('build'), base = value('base'), laps = Number(value('laps', 4)), wanted = value('items', thirteen.join(',')), river = Boolean(value('river')), keepTraces = Boolean(value('keep-traces')) && !['0', 'false'].includes(value('keep-traces')), onDesk = id === 'desktop', place = spots[river ? 'river' : 'city'], udid = simulator(name), began = new Date(), stamp = began.toISOString().replace(/[:.]/g, '-');
  const folder = join(own, 'rounds', `${stamp}-${id}${river ? '-river' : ''}-${build}`), notes = { format: 'lq-sim-round/1', command: ['node', relative(root, process.argv[1]), ...process.argv.slice(2)], device: id, build, base: base ?? null, place, began: began.toISOString(), tool: run('git', ['-C', root, 'rev-parse', 'HEAD']).trim(), source: {} };
  mkdirSync(join(own, 'rounds'), { recursive: true }); mkdirSync(folder);
  let mine = false, free = () => {}, code = 3, ended = false, returned = true;
  /** 견줄 판과 잴 판의 실행 파일을 회차 내내 열어 둔다. 다른 세션의 빌드 정리가 쓰는 중으로 보고 남긴다. */
  const held = [];
  async function finish() {
    if (ended) return; ended = true;
    for (const each of held) closeSync(each);
    // 맥 앱은 켠 쪽(tauri/scripts/mac-app.mjs)이 번호로 끈다.
    if (!onDesk) try { stop(name); } catch { /* 이미 꺼졌다. */ }
    if (mine) try { run('xcrun', ['simctl', 'shutdown', udid]); } catch (error) { returned = false; console.error('시뮬레이터를 끄지 못함', String(error.message).slice(0, 120)); }
    try { if (stillOn(run('ps', ['-axww', '-o', 'command=']), udid)) { returned = false; console.error('켠 앱이 아직 돌고 있어 빌드를 치우지 않음'); } } catch { returned = false; }
    Object.assign(notes, { ended: new Date().toISOString(), exit: code, files: await hashes(folder) });
    writeFileSync(join(folder, 'run.json'), JSON.stringify(notes, null, 1));
    console.log(folder);
    // 치우는 동안의 디스크 일이 다음 세션의 측정에 섞이지 않게 측정 잠금은 마지막에 푼다.
    if (tidy(code, returned)) cleanAfter(onDesk ? appOf(build) : trial.work, '회차 합격');
    free();
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { code = 130; notes.stopped = signal; finish().finally(() => process.exit(code)); });
  const loops = [], hear = line => { const loop = /"loopMs":([\d.]+)/.exec(line); if (loop) loops.push(Number(loop[1])); };
  const keep = (files, label) => { const to = join(folder, label + '.json'); if (!files.told) throw new Error('결과를 가져오지 못함 ' + label); copyFileSync(files.told, to); const report = JSON.parse(readFileSync(to)); if (!report.complete || report.problem || report.stopped) throw new Error(`끝내지 못한 회차 ${label}: ${report.problem ?? report.stopped ?? ''}`); return report; };
  const appOf = which => join(root, '.local-data/mac/apps', which, desktop({ cheat: true }).name + '.app');
  const open = (_, given, options) => {
    const all = { ...given, at: place, ...entryOf(value, given.build) };
    return onDesk ? runMacApp({ app: appOf(given.build), out: join(folder, 'app'), name: given.name, ...macRun(all) }, options) : launch(name, all, options);
  };
  const bare = async (label, which, given, { measureMemory = false } = {}) => {
    const { result: report, mem } = await withMemory(
      onLine => open(name, { name: label, build: which, scene: 'parts', ...given }, { wait: 1800, hear: onLine }).then(files => keep(files, label)),
      { enabled: measureMemory && onMac(name), hear },
    );
    return mem ? { report, memory: mem.summary(report) } : report;
  };
  /** 추적기를 붙여 돌린다. 맥·시뮬레이터의 CPU 는 `gpu` 프로세스에 붙이고, Metal System Trace 는 전체를 기록해 앱이 말한 번호로 고른다. 메모리만 웹 프로세스에 붙는다. */
  function traced(kind, label, which, given, seconds) {
    const asked = { build: which, kind, of: traceOfKind(name, kind), scene: 'parts', label, seconds, wait: 1800, folder };
    return runTraced({
      name, kind, label, folder, keepTraces,
      recordTrace: () => record(name, (key, usual) => asked[key] ?? usual, given, open),
      keepReport: keep,
      readTime: timeOf,
      readCpu: (trace, ids) => read(trace, 'time-profile', lines => samplesOf(lines, ids)),
      readGpu: trace => read(trace, 'metal-gpu-intervals', chipOf),
    });
  }
  const webOf = ({ samples }) => weighed(samples.webgl), chipTime = ({ chip }) => (from, to) => covered(chip.list, from, to);
  const drawn = (cpu, gpu) => { const by = rendererOf(cpu.samples, gpu.chip); if (by !== 'gpu') throw new Refused('WebGL 을 맥 GPU 로 그렸는지 확인되지 않아 배수를 쓰지 않음: ' + by); };
  /** 메모리 기록은 프레임의 값에 쓰지 않는다. 맥과 시뮬레이터(onMac)에서 시스템·샌드박스가 웹 프로세스에 붙는 것을 막으면 안 잰 까닭을 적고 이어 간다. */
  const memoryOf = (mark, which, given, seconds) => runMemoryTrace(name, () => traced('memory', mark + 'memory', which, given, seconds), notes);
  /** 판 하나의 네 회차. 첫 바퀴는 판정에 넣지 않고 따로 적는다. */
  async function four(which, mark) {
    const given = { rounds: laps + 1 }, seconds = (laps + 1) * 18 + 10, { report: none, memory: physMemory } = await bare(mark + 'bare', which, given, { measureMemory: true }), cpu = await traced('cpu', mark + 'cpu', which, given, seconds), gpu = await traced('gpu', mark + 'gpu', which, given, seconds), memory = await memoryOf(mark, which, given, seconds);
    drawn(cpu, gpu);
    if (![none, cpu.report, gpu.report].every(({ picture }) => String(picture) === String(pictureOf(id)))) throw new Refused('회차 가운데 그림 크기가 달라짐');
    if (![none, cpu.report, gpu.report].every(({ scene }) => scene.place === place)) throw new Refused('정한 자리에서 달리지 않음: ' + none.scene.place);
    const of = (each, took, n) => { const span = plain(each.report)[n]; return span ? perFrame(each.report, each.time, took, [span]) : { parts: {} }; };
    const lap = n => sectionsOf(none, of(cpu, webOf(cpu), n), of(gpu, chipTime(gpu), n), n), rest = plain(none).slice(1);
    const judged = each => plain(each).slice(1), redraw = { main: redrawMain(judged(none)), webgl: redrawTook(judged(cpu.report), cpu.time, webOf(cpu)), gpu: redrawTook(judged(gpu.report), gpu.time, chipTime(gpu)) };
    return { redraw, shade: shadesOf(rest, none.scene.legs.at(-1)[1]), sections: Array.from({ length: laps }, (_, i) => lap(i + 1)), first: lap(0), split: splitOf(rest.map(span => span.shares)), spread: spread(rest.flatMap(span => span.gaps)), work95: Math.max(...rest.map(span => spread(span.busies).p95)), mixing: lapValue(gpu.report, gpu.time, mixing(gpu.owners))(plain(gpu.report)[1]), meter: plain(none).every(({ done }) => done.meter), picture: none.picture, memory: physMemory, tracing: [['추적기 없음', none], ['Time Profiler', cpu.report], ['Metal System Trace', gpu.report], ['Allocations+Leaks', memory?.report]].filter(([, report]) => report).map(([called, report]) => ({ name: called, cpu: cpuOf(report) })) };
  }
  /** 항목을 하나씩 끄며 세 번 돌려 항목마다 메인, WebGL, GPU 의 몫을 푼다. */
  async function items(which, mark) {
    if (wanted === 'none') return {};
    const ids = wanted.split(',').map(each => { const found = switchOf(each); if (!found) throw new Refused('없는 항목 ' + each); return found.id; }), given = { items: ids.join(','), mix: 0, extra: 0 }, seconds = Math.ceil(ids.length * 2 * 1.5 * 18 + 60);
    const none = await bare(mark + 'items-bare', which, given), cpu = await traced('cpu', mark + 'items-cpu', which, given, seconds), gpu = await traced('gpu', mark + 'items-gpu', which, given, seconds);
    drawn(cpu, gpu);
    const known = ids.filter(each => [none, cpu.report, gpu.report].every(({ rows }) => !rows.find(row => row.id === each)?.absent)), main = costsOf(none.spans, known, span => span.cpu), gl = costsOf(cpu.report.spans, known, lapValue(cpu.report, cpu.time, webOf(cpu))), chip = costsOf(gpu.report.spans, known, lapValue(gpu.report, gpu.time, chipTime(gpu)));
    const reports = [none, cpu.report, gpu.report], counts = countsOf(reports, known);
    return { ...dry(reports, river), ...Object.fromEntries([...known, 'floor'].map(each => [each, partOf(id, { main: main[each], webgl: gl[each], gpu: chip[each] })]).filter(([, part]) => part).map(([each, part]) => [each, { ...part, ...counts[each] }])) };
  }
  try {
    free = await holdGpu('LQ-sim-round');
    const busy = busyWith(run('ps', ['-axo', 'pid=,command=']), [process.pid, process.ppid]), others = othersOn(JSON.parse(run('xcrun', ['simctl', 'list', 'devices', '-j'])).devices, udid);
    if (busy.length) throw new Refused('다른 무거운 일이 돌고 있음: ' + busy.slice(0, 3).join(' / '));
    if (others.length) throw new Refused('다른 시뮬레이터가 켜져 있음: ' + others.join(', '));
    if (onDesk && existsSync(join(root, '.local-data/tauri/no-windows'))) throw new Refused('지금은 앱 창을 띄우지 않음(.local-data/tauri/no-windows)');
    for (const which of onDesk ? [base, build].filter(Boolean) : []) { if (!existsSync(appOf(which))) throw new Refused('맥 치트 앱이 없음 ' + relative(root, appOf(which))); held.push(openSync(join(appOf(which), 'Contents/MacOS', main))); }
    if (!onDesk) { mine = boot(udid); install(name); }
    const webAt = which => onDesk ? join(appOf(which), 'Contents/Resources/web') : join(web(trial), which);
    for (const which of [base, build].filter(Boolean)) { const from = join(webAt(which), 'source.json'); notes.source[which] = existsSync(from) ? JSON.parse(readFileSync(from)) : null; }
    notes.app = { executable: await sha(onDesk ? join(appOf(build), 'Contents/MacOS', main) : join(built('simulator', trial), trial.target)) };
    for (const which of [base, build].filter(Boolean)) notes.app[which] = await printOf(onDesk ? plainCode(webAt(which)) : packedCode(web(trial), which));
    // 미리 보기: 짧은 바퀴를 Metal 로 기록해 그림 크기, FPS 표시, 스크립트 속도, 그린 곳을 본다.
    const look = await traced('gpu', 'look', build, lookSpec.given, lookSpec.seconds); loops.push(...(readLoops(look.files) ?? []));
    const why = reasons(id, { machine: notes.machine = machine(), loopMs: loops[0] ?? Infinity, picture: look.report.picture, meter: plain(look.report)[0]?.done.meter, renderer: rendererOf({ soft: 0, gpuProcess: 1 }, lit(look) ? look.chip : undefined) });
    if (why.length) throw new Refused(why.join(' / '));
    const whole = async (which, mark) => { const taken = await four(which, mark); return { taken, verdict: onDesk ? macVerdict(taken.sections, { memory: taken.memory }) : verdictOf(id, taken.sections, withShade(await items(which, mark), taken.shade), { river, redraw: taken.redraw, memory: taken.memory }) }; };
    const before = base ? await whole(base, 'base-') : undefined, { taken: now, verdict } = await whole(build, ''), { final, check, sheet, raw } = conclude(id, { river, place, host: notes.machine }, now, verdict), lines = [sheet];
    if (before) lines.push('', '견준 판 ' + base, onDesk ? macAdded(before.verdict, verdict) : addedOf(id, before.verdict, verdict));
    if (value('long') && final.pass) {
      const { report: long, memory: longMem } = await bare('long', build, { rounds: longLaps }, { measureMemory: true }), extra = longReportBlock(id, long, longMem);
      lines.push(...extra.lines);
      if (extra.longMemory) raw.longMemory = extra.longMemory;
    }
    writeFileSync(join(folder, check.replace('/', '-') + '.json'), JSON.stringify(raw, null, 1));
    writeFileSync(join(folder, 'sheet.md'), lines.join('\n') + '\n'); console.log(lines.join('\n'));
    code = final.code;
  } catch (error) {
    code = 3; notes.refused = error.message; console.error((error instanceof Refused ? '재지 않음: ' : '회차 실패: ') + error.message);
  } finally { await finish(); }
  return code;
}
/** 앱이 적은 줄에서 시작할 때 돈 셈의 ms 를 읽는다. */
function readLoops(files) { try { return [...readFileSync(files.app, 'utf8').matchAll(/\\?"loopMs\\?":([\d.]+)/g)].map(([, ms]) => Number(ms)); } catch { return undefined; } }
/** 폴더째 담은 판(맥 앱)의 스크립트와 스타일: [이름, 자리]. */
export function plainCode(folder) {
  const code = join(folder, 'game-map/assets');
  if (!existsSync(code)) throw new Refused('판의 스크립트 폴더가 없음 ' + code);
  return readdirSync(code).filter(file => /\.(?:js|css)$/.test(file)).map(file => [file, join(code, file)]);
}
/** 여러 판을 한 묶음에 담은 시험판(pack.mjs)의 스크립트와 스타일: [이름, 자리]. 판의 표에서 주소를 찾아, 내용으로 이름 지은 파일에 잇는다. */
export function packedCode(folder, which) {
  const told = path => { if (!existsSync(path)) throw new Refused('묶음에 자료가 없음 ' + path); return JSON.parse(readFileSync(path, 'utf8')); };
  if (!told(join(folder, 'builds.json')).includes(which)) throw new Refused('묶음에 담지 않은 판 ' + which);
  return Object.entries(told(join(folder, 'builds', which + '.json'))).flatMap(([at, file]) => {
    const [, name, kind] = /^\/game-map\/assets\/([^/]+(\.(?:js|css)))$/.exec(at) ?? [];
    if (!name) return [];
    if (!/^[0-9a-f]{24}\.\w+$/.test(file) || !file.endsWith(kind)) throw new Refused(`판 ${which}의 표가 잘못된 파일을 가리킴 ${at} → ${file}`);
    const path = join(folder, 'files', file);
    if (!existsSync(path)) throw new Refused(`판 ${which}의 파일이 묶음에 없음 ${at} → ${file}`);
    return [[name, path, file.slice(0, 24)]];
  });
}
/** 스크립트와 스타일의 이름과 내용으로 낸 판의 지문. 담은 꼴이 달라도 이름과 내용이 같으면 같다. 이름에 적힌 해시(`named`)가 있으면 내용과 맞는지도 본다. */
export async function printOf(files) {
  if (!files.length) throw new Refused('판에 스크립트와 스타일이 하나도 없음');
  const found = new Map(files.map(([name, path, named]) => [name, { path, named }])), sum = createHash('sha256');
  for (const name of [...found.keys()].sort()) {
    const { path, named } = found.get(name), own = await sha(path);
    if (named && !own.startsWith(named)) throw new Refused(`묶음의 파일이 제 이름과 내용이 다름 ${name} → ${path}`);
    sum.update(name + ' ' + own + '\n');
  }
  return sum.digest('hex');
}
async function sha(path) { const hash = createHash('sha256'); for await (const chunk of createReadStream(path)) hash.update(chunk); return hash.digest('hex'); }
async function hashes(folder) {
  const out = [];
  for (const each of readdirSync(folder, { recursive: true }).sort()) {
    const path = join(folder, each); if (!statSync(path).isFile()) continue;
    out.push({ path: each, bytes: statSync(path).size, sha256: await sha(path) });
  }
  return out;
}
if (direct(import.meta)) {
  const { plain: [name], value } = options(process.argv.slice(2));
  if (!stands[name] || !value('build')) { console.error(`쓰는 법: round.mjs "${Object.keys(stands).join('" | "')}" --build=판 [--base=견줄 판] [--laps=4]`); process.exit(2); }
  process.exit(await round(name, value));
}
