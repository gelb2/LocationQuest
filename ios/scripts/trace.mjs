// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 앱을 켜고 판 하나를 재는 동안 Instruments 로 기록한다. 게임은 앱이 아니라 WebContent(계산)와 GPU 프로세스(그리기)에서 돌므로 그 둘의 번호를 앱에서 받아 고른다.
// node ios/scripts/trace.mjs record <기기> --build=판 --kind=cpu|memory|gpu|game [--of=web|gpu|all] [--seconds=60] [--from=0]
// node ios/scripts/trace.mjs hot <기록.trace> [--top=25]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { device, launch, simulator } from './device.mjs';
import { direct, options, own, run } from './local.mjs';

/** 볼 것마다 Instruments 의 틀. `all` 이면 기기의 모든 프로세스를 함께 기록한다. 실기기에서는 시스템의 웹 프로세스에 붙을 수 없어 all 만 된다. */
export const kinds = {
  cpu: { template: 'Time Profiler', all: true },
  gpu: { template: 'Metal System Trace', all: true },
  game: { template: 'Game Performance', all: true },
  memory: { template: 'Allocations', all: false },
  activity: { template: 'Activity Monitor', all: true },
};
/** 앱이 말한 `프로세스` 줄에서 번호를 읽는다. */
export const processes = line => Object.fromEntries([...line.matchAll(/\b(app|web|gpu)=(\d+)/g)].map(([, name, id]) => [name, Number(id)]));
export function command({ kind, of = 'web', seconds, out, target, ids }) {
  const { template, all } = kinds[kind], whole = of === 'all' || (all && target);
  return ['xctrace', 'record', '--template', template, '--output', out, '--time-limit', seconds + 's', '--no-prompt', ...target ? ['--device', target] : [], ...whole ? ['--all-processes'] : ['--attach', String(ids[of])]];
}

async function record(name, value) {
  const build = value('build'), kind = value('kind', 'cpu'), of = value('of', 'web'), seconds = Number(value('seconds', 60)), label = value('label', `${build}-${kind}-${of}`), folder = join(own, 'traces'), out = join(folder, `${name.replace(/[: ]/g, '-')}-${label}.trace`);
  mkdirSync(folder, { recursive: true }); rmSync(out, { recursive: true, force: true });
  // 시뮬레이터의 프로세스는 맥의 프로세스라 맥에서 붙는다.
  const target = simulator(name) ? undefined : device(name);
  let ids, tracing;
  const files = await launch(name, { name: 'trace-' + label, build, scene: 'pair', seconds: Number(value('play', seconds + 5)), settle: Number(value('settle', 12)), fell: Number(value('fell', 0)) }, {
    wait: 400,
    hear(line) {
      if (/^\[(?:프로세스|죽음|열기 실패|error|끝)\]/.test(line)) console.log(line.slice(0, 200));
      if (/^\[프로세스\]/.test(line)) ids = processes(line);
      // 첫 보고는 전투가 열리고 장면을 세운 때 온다. 그때부터 기록한다. --from=load 면 페이지가 열릴 때부터다.
      if (!tracing && ids && (value('from') === 'load' || /^\[보고\]/.test(line))) {
        const args = command({ kind, of, seconds, out, target, ids });
        console.log('기록 시작', args.slice(2, 6).join(' '));
        tracing = spawn('xcrun', args, { stdio: ['ignore', 'pipe', 'pipe'] });
        tracing.said = ''; for (const pipe of [tracing.stdout, tracing.stderr]) pipe.on('data', text => { tracing.said += text; });
        tracing.done = new Promise(done => tracing.on('exit', done));
      }
    },
  });
  const code = await tracing?.done;
  writeFileSync(out + '.txt', tracing?.said ?? '기록을 시작하지 못함');
  console.log('나온 값', code, existsSync(out) ? out : tracing?.said);
  console.log(files);
}

/** Time Profiler 의 표본을 XML 로 꺼내 프로세스마다 함수별 시간을 더한다. 첫 이름은 그 함수 자신에서 보낸 시간(self), 둘째는 그 함수가 부른 것까지(total)다. */
export function hot(xml) {
  const kept = new Map(), text = tag => { const id = /\bid="(\d+)"/.exec(tag)?.[1], ref = /\bref="(\d+)"/.exec(tag)?.[1]; return { id, ref }; };
  const out = new Map();
  for (const [, row] of xml.matchAll(/<row>([\s\S]*?)<\/row>/g)) {
    // 같은 값은 처음에 id 로 적고 그다음부터 ref 로만 적는다.
    const frames = [], opened = [];
    let process_, weight = 0, stack;
    for (const [tag, close, name, attributes, self] of row.matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
      if (close) { if (name === 'backtrace') stack = undefined; opened.pop(); continue; }
      const { id, ref } = text(attributes), label = /\bname="([^"]*)"/.exec(attributes)?.[1] ?? /\bfmt="([^"]*)"/.exec(attributes)?.[1];
      let value = ref ? kept.get(ref) : { name, label };
      if (name === 'backtrace' && !ref) { value.frames = []; stack = value.frames; }
      if (id) kept.set(id, value);
      if (name === 'frame' && stack) stack.push(value?.label ?? '?');
      if (name === 'backtrace' && value?.frames) frames.splice(0, frames.length, value.frames);
      if (name === 'process' && opened.at(-1) !== 'thread-ignored') process_ ??= value?.label;
      if (name === 'thread') { process_ ??= value?.process; if (id && !self) value.pending = true; }
      if (name === 'process' && opened.at(-1) === 'thread') { const owner = [...kept.values()].findLast(each => each?.pending); if (owner) { owner.process = value?.label; owner.pending = false; } }
      if (name === 'weight') { weight = Number(/<weight[^>]*>(\d+)/.exec(row.slice(row.indexOf(tag)))?.[1] ?? value?.number ?? 0); if (id) value.number = weight; else weight = value?.number ?? weight; }
      if (!self) opened.push(name);
    }
    const list = frames[0] ?? [], key = process_ ?? '?', sum = out.get(key) ?? { all: 0, self: new Map(), total: new Map() };
    out.set(key, sum); sum.all += weight;
    if (list.length) sum.self.set(list[0], (sum.self.get(list[0]) ?? 0) + weight);
    for (const each of new Set(list)) sum.total.set(each, (sum.total.get(each) ?? 0) + weight);
  }
  return out;
}
function tell(path, top) {
  const xml = path + '.samples.xml';
  if (!existsSync(xml)) run('xcrun', ['xctrace', 'export', '--input', path, '--xpath', '/trace-toc/run[@number="1"]/data/table[@schema="time-profile"]', '--output', xml]);
  const found = [...hot(readFileSync(xml, 'utf8'))].sort((a, b) => b[1].all - a[1].all).slice(0, 4), lines = [basename(path)];
  for (const [name, { all, self, total }] of found) {
    lines.push('', `${name}: 표본 ${(all / 1e6).toFixed(0)}ms`, '| 함수 | 자신 ms | 부른 것까지 ms |', '| --- | --- | --- |');
    for (const [each, time] of [...self].sort((a, b) => b[1] - a[1]).slice(0, top)) lines.push(`| ${each.slice(0, 110)} | ${(time / 1e6).toFixed(0)} (${(100 * time / all).toFixed(1)}%) | ${((total.get(each) ?? 0) / 1e6).toFixed(0)} |`);
  }
  console.log(lines.join('\n'));
}
if (direct(import.meta)) {
  const [task, ...rest] = process.argv.slice(2), { plain: [name], value } = options(rest);
  if (task === 'record') await record(name, value);
  else if (task === 'hot') tell(name, Number(value('top', 25)));
  else { console.error('쓸 수 있는 것: record <기기>, hot <기록.trace>'); process.exit(2); }
  process.exit();
}
