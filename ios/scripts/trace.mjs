// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 앱을 켜고 판 하나를 돌리는 동안 Instruments 로 기록한다. 게임은 앱이 아니라 웹 화면의 두 프로세스(web 은 계산, gpu 는 그리기)에서 돌므로 앱이 말해 준 번호로 고른다.
// node ios/scripts/trace.mjs record <기기> --build=판 --kind=cpu | gpu | game | memory | activity [--of=web | gpu | all] [--seconds=50] [--from=load] [--fell=40] [--before=주소로 열 옛 판]
// node ios/scripts/trace.mjs hot <기록.trace> [--top=25]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { device, launch, simulator } from './device.mjs';
import { direct, entryOf, onMac, options, own, processes, run, trial } from './local.mjs';

/** 볼 것마다 Instruments 의 틀. 실기기에서는 시스템의 웹 프로세스에 붙지 않고 모든 프로세스를 함께 기록해 그 가운데 골라 읽는다. */
export const kinds = { cpu: 'Time Profiler', gpu: 'Metal System Trace', game: 'Game Performance', memory: 'Allocations', activity: 'Activity Monitor' };
export function command({ kind, of = 'web', seconds, out, target, sim, ids }) {
  const deviceArg = sim || target, all = (!sim && Boolean(target)) || of === 'all';
  return ['xctrace', 'record', '--template', kinds[kind], ...kind === 'memory' ? ['--instrument', 'Leaks'] : [], '--output', out, '--time-limit', seconds + 's', '--no-prompt', ...deviceArg ? ['--device', deviceArg] : [], ...all ? ['--all-processes'] : ['--attach', String(ids[of])]];
}

/** 판 하나를 돌리며 기록한다. 끝나면 기록과 결과 파일의 자리, 프로세스 번호를 돌려준다. `given` 은 앱에 더 줄 조건, `open` 은 앱이 켜고 말을 들려주는 함수다. */
export async function record(name, value, given = {}, open = launch, { spawnTrace = spawn, graceMs, killGraceMs = 2000 } = {}) {
  const build = value('build'), kind = value('kind', 'cpu'), of = value('of', 'web'), seconds = Number(value('seconds', 50)), label = value('label', [build, kind, of].join('-')), folder = value('folder', join(own, 'traces')), out = join(folder, `${name.replace(/[^\w-]+/g, '-')}-${label}.trace`);
  if (!build || !kinds[kind]) throw new Error('판과 볼 것이 필요합니다. --build=판 --kind=' + Object.keys(kinds).join('|'));
  mkdirSync(folder, { recursive: true }); rmSync(out, { recursive: true, force: true });
  const sim = of === 'all' ? undefined : simulator(name), target = onMac(name) ? undefined : device(name), waitAfterOpen = graceMs ?? (seconds + Math.max(900, seconds * 2)) * 1000;
  let ids, tracing, said = '', done, exited = false;
  const terminate = async () => {
    if (!tracing || exited) return;
    const waitExit = ms => new Promise(resolve => {
      if (exited) return resolve(true);
      const timer = setTimeout(() => resolve(false), ms);
      done.then(() => { clearTimeout(timer); resolve(true); });
    });
    try { tracing.kill('SIGTERM'); } catch { /* 이미 종료됨 */ }
    if (await waitExit(killGraceMs)) return;
    try { tracing.kill('SIGKILL'); } catch { /* 이미 종료됨 */ }
    await waitExit(killGraceMs);
  };
  // 첫 구간 `열림` 은 전투가 열리고 장면을 세운 때다. 극단시험에는 구간이 없어 첫 보고 때 시작한다. --from=load 면 페이지가 열린 때부터 기록해 로딩을 담는다.
  // 바퀴를 도는 기여도 분해(parts)는 준비가 끝나고 첫 바퀴를 떠날 때 시작한다.
  const begin = line => value('from') === 'load' || (value('scene') === 'parts' ? /^\[구간\]/ : /^\[(?:구간|보고)\]/).test(line);
  let files, openOk = false;
  try {
    files = await open(name, { name: 'trace-' + label, build, scene: value('scene', 'pair'), seconds: Number(value('play', seconds + 10)), settle: Number(value('settle', 3)), fell: Number(value('fell', 0)), ...entryOf(value, build), ...given }, {
      wait: Number(value('wait', seconds + 400)),
      hear(line) {
        if (!/^\[(?:보고|log|warn)\]/.test(line)) console.log(line.slice(0, 200));
        ids = processes(line) ?? ids;
        if (tracing || !ids?.[of === 'all' ? 'app' : of] || !begin(line)) return;
        console.log('기록 시작', kinds[kind], target || of === 'all' ? '모든 프로세스' : of);
        tracing = spawnTrace('xcrun', command({ kind, of, seconds, out, target, sim, ids }), { stdio: ['ignore', 'pipe', 'pipe'] });
        for (const pipe of [tracing.stdout, tracing.stderr]) pipe?.on('data', text => { said += text; });
        done = new Promise(finish => {
          const settle = code => { if (exited) return; exited = true; finish(code); };
          tracing.on('error', error => { said += (said ? '\n' : '') + error.message; settle(1); });
          tracing.on('exit', code => settle(code));
        });
      },
    });
    openOk = true;
  } finally {
    if (!openOk) {
      await terminate();
      rmSync(out, { recursive: true, force: true });
    }
  }
  let code;
  if (done) {
    let timer;
    const raced = await Promise.race([
      done.then(status => ({ timedOut: false, status })),
      new Promise(resolve => { timer = setTimeout(() => resolve({ timedOut: true }), waitAfterOpen); }),
    ]);
    clearTimeout(timer);
    if (raced.timedOut) {
      said += (said ? '\n' : '') + `기록 종료 대기 시간 초과(${waitAfterOpen}ms)`;
      await terminate();
      code = 1;
    } else {
      code = raced.status;
    }
  }
  writeFileSync(out + '.txt', said || '기록을 시작하지 못함');
  if (code !== 0 || !existsSync(out)) { rmSync(out, { recursive: true, force: true }); console.error('기록 실패', code, said); process.exitCode = 1; return undefined; }
  console.log(out);
  return { trace: out, ids, files };
}

const letters = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }, plain = text => text?.replace(/&(lt|gt|amp|quot|apos);/g, (_, name) => letters[name]);
/** 한 줄(`<row>`)의 태그를 나무로 만든다. 같은 값은 처음에 `id` 로 적히고 그다음부터 `ref` 로만 적히므로 `kept` 에 모아 둔다. */
export function tree(row, kept) {
  const top = { children: [] }, open = [top];
  for (const [, close, name, attributes, single, words] of row.matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>([^<]*)/g)) {
    if (close) { open.pop(); continue; }
    const of = key => new RegExp(`(?:^|\\s)${key}="([^"]*)"`).exec(attributes)?.[1], node = kept.get(of('ref')) ?? { name, label: plain(of('name') ?? of('fmt')) ?? '?', words: words.trim(), children: [] };
    if (of('id')) kept.set(of('id'), node);
    open.at(-1).children.push(node);
    if (!single) open.push(node);
  }
  return top;
}
export const find = (node, name) => { for (const child of node.children) { const found = child.name === name ? child : find(child, name); if (found) return found; } return undefined; };
/** Time Profiler 의 표본(XML)을 프로세스마다 함수별 시간으로 더한다. `self` 는 그 함수 자신, `total` 은 그 함수가 부른 것까지의 시간(ns)이다. */
export function hot(xml) {
  const kept = new Map(), out = new Map();
  for (const [, row] of xml.matchAll(/<row>([\s\S]*?)<\/row>/g)) {
    const whole = tree(row, kept), name = find(whole, 'process')?.label ?? '?', weight = Number(find(whole, 'weight')?.words ?? 0);
    // 같은 Time Profiler라도 Xcode 판에 따라 호출 목록에 붙이는 이름이 다르다.
    const stack = find(whole, 'tagged-backtrace') ?? find(whole, 'backtrace');
    const frames = (stack?.children ?? []).filter(child => child.name === 'frame').map(child => child.label);
    if (!out.has(name)) out.set(name, { all: 0, self: new Map(), total: new Map() });
    const sum = out.get(name), add = (map, key) => map.set(key, (map.get(key) ?? 0) + weight);
    sum.all += weight;
    if (frames.length) add(sum.self, frames[0]);
    for (const frame of new Set(frames)) add(sum.total, frame);
  }
  return out;
}
/** 앱과 웹 프로세스만 추려 오래 걸린 함수 차례로 적는다. 엔진이 돌리며 만든 자바스크립트 기계어에는 이름이 없을 수 있다. */
function tell(path, top) {
  const xml = path + '.xml', ms = time => (time / 1e6).toFixed(0);
  run('xcrun', ['xctrace', 'export', '--input', path, '--xpath', '/trace-toc/run[@number="1"]/data/table[@schema="time-profile"]', '--output', xml]);
  const all = [...hot(readFileSync(xml, 'utf8'))].sort((a, b) => b[1].all - a[1].all), ours = all.filter(([name]) => /WebKit|WebContent/.test(name) || name.startsWith(trial.target)), lines = [basename(path)];
  rmSync(xml);
  for (const [name, { all: whole, self, total }] of ours.length ? ours : all.slice(0, 4)) {
    lines.push('', `${name}: ${ms(whole)}ms`, '| 함수 | 자신 ms | 부른 것까지 ms |', '| --- | --- | --- |');
    for (const [each, time] of [...self].sort((a, b) => b[1] - a[1]).slice(0, top)) lines.push(`| ${each.replaceAll('|', '\\|').slice(0, 110)} | ${ms(time)} (${(100 * time / whole).toFixed(1)}%) | ${ms(total.get(each))} |`);
  }
  console.log(lines.join('\n'));
}
if (direct(import.meta)) {
  const [task, ...rest] = process.argv.slice(2), { all, plain: [name], value } = options(rest);
  if (all.product !== undefined || all.channel !== undefined) {
    console.error('iOS 추적은 SB 치트에서 실행합니다.');
    process.exit(2);
  }
  if (task === 'record' && name) await record(name, value);
  else if (task === 'hot' && name) tell(name, Number(value('top', 25)));
  else { console.error('쓸 수 있는 것: record <기기>, hot <기록.trace>'); process.exit(2); }
  process.exit();
}
