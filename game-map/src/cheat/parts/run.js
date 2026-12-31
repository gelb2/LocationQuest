// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 항목을 하나씩, 둘씩, 셋씩 끄며 재고 회귀로 몫을 푼다. 재기만 하고 게임의 값은 바꾸지 않는다.
import { unread } from '../gate/fps.js';
import { analyse, capped, periodOf, solve, summed, wideOnes } from './fit.js';
import { overlaps, switchOf, thirteen } from './kinds.js';
import { laps, more } from './plan.js';
import { lapSeconds, legs, phaseNames } from './route.js';
import { openTrip } from './trip.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:run');
/** 재는 시점. 맨 앞은 달리면서 줌과 시선, 무기와 메뉴를 정한 초에 움직이는 한 바퀴(route.js)이고 나머지는 전차를 세워 둔다. 거리와 각은 극단시험의 시점과 같다. `still` 은 장면을 만든 뒤 전투를 멈추고 잰다. 그리기는 그대로이고 전투 계산만 빠진다. */
export const moving = '움직이는 전투';
export const partViews = { [moving]: { dist: 100, pitch: .6 }, 기본: { dist: 34, pitch: .36 }, 탑뷰: { dist: 185, pitch: .95 }, 가까이: { dist: 9, pitch: .36 }, '낮고 멀리': { dist: 185, pitch: .12 }, 멈춤: { dist: 185, pitch: .12, still: true } };
/** 조건의 기본값. `rounds` 를 주면 아무것도 끄지 않고 그 수만큼만 바퀴를 달린다(시뮬레이터 판정, ios/scripts/scaled.mjs). `mix` 가 거짓이면 하나씩만 끄고 둘씩, 셋씩 끄는 바퀴는 뺀다. `each` 는 한 구간을 재는 시간, `settle` 은 바꾼 뒤 버리는 시간, `extra` 는 신뢰구간이 넓은 항목을 더 재는 시간의 상한이다(초). */
export const partDefaults = { items: thirteen, view: moving, seed: 1, each: 2, settle: .6, extra: 120, fell: 40, level: 6, escort: true, foes: 0, wrecks: 110, pour: [], whole: true, adding: false, mix: true, rounds: 0 };
const heatLevels = ['보통', '조금', '높음', '위험'], tenth = value => Math.round(value * 10) / 10, cent = value => Math.round(value * 100) / 100;

/** 조건을 확인한다. 틀린 것의 까닭을 돌려준다. */
export function partFaults({ items, view, dist, pitch, each, pour, rounds }, pours) {
  const faults = items.filter(id => !switchOf(id)).map(id => '없는 스위치 ' + id);
  if (!faults.length) faults.push(...overlaps(items).map(pair => '같은 것을 두 번 끄는 항목 ' + pair.join('와 ')));
  if (!items.length && !rounds) faults.push('잴 항목이 없습니다');
  if (rounds && (items.length || view !== moving || dist)) faults.push('바퀴만 달릴 때는 항목과 시점을 주지 않습니다');
  if (!partViews[view] && !(dist > 0 && pitch > 0)) faults.push('없는 시점 ' + view);
  if (!(each >= .5)) faults.push('한 구간은 0.5초 이상입니다');
  faults.push(...pour.filter(name => !pours.includes(name)).map(name => '없는 이펙트 ' + name));
  return faults;
}

/** `told(report)` 는 10초마다 구간 사이에서 부른다. 재는 동안에는 글을 만들지 않는다. `device()` 는 앱이 넣어 준 열과 전원의 상태다. */
export async function measureParts(gate, wanted, { told = () => {}, device = () => undefined, pours, build = {} }) {
  const options = { ...partDefaults, ...wanted.rounds && { items: [] }, ...wanted }, faults = partFaults(options, pours), { canvas } = gate, began = performance.now(), clock = () => tenth((performance.now() - began) / 1000);
  const { dist, pitch, still = Boolean(options.still) } = { ...partViews[options.view], ...options.dist && { dist: options.dist, pitch: options.pitch ?? partViews[options.view]?.pitch } }, address = new URLSearchParams(location.search);
  const report = {
    ...unread, format: 'lq-frame-parts/1', complete: false, commit: build.commit ?? null, build: build.name ?? null, at: new Date().toISOString(),
    device: { name: build.device ?? null, agent: navigator.userAgent, window: [innerWidth, innerHeight], ratio: devicePixelRatio, cores: navigator.hardwareConcurrency, page: location.pathname + location.search },
    scene: { view: options.view, dist, pitch, still, ...options.view === moving && { legs }, fell: 0, level: options.level, escort: options.escort, foes: options.foes || (options.view === moving ? 20 : 0), ...options.view === moving && { wrecks: options.wrecks }, pour: options.pour, place: address.get('at'), clock: address.get('clock') },
    seed: { page: address.get('seed'), plan: options.seed }, picture: [canvas.width, canvas.height], options: { each: options.each, settle: options.settle, extra: options.extra },
    baseline: null, rows: [], fit: null, heat: { first: null, last: null, list: [] }, spans: [],
  };
  if (faults.length) { Object.assign(report, { complete: true, problem: faults.join(', ') }); told(report); return report; }
  const before = { cheats: { ...gate.on }, held: gate.held, view: gate.view }, failures = gate.errors.length, switches = gate.switches.open();
  const roams = options.view === moving && !options.dist, crowd = options.foes || (roams ? 20 : 0), beside = ['wrecks', 'foes'], took = roams ? lapSeconds + 1.4 : options.each + options.settle;
  let period = 1000 / 60, last = 0, halted = false, trip, went = 0, asked = 0;
  const items = options.items.map(switchOf).map(({ id, no, name }) => ({ id, no, name, hidden: 0 }));

  /** FPS 표시 위의 한 줄. 구간이 바뀔 때만 고친다. */
  const mark = (lap, off = [], view = options.view, away = dist) => gate.fps.label({ lap, view, dist: away, off: off.map(id => switchOf(id)).map(({ no, name }) => no + ' ' + name.replace(/ \([^)]*\)$/, '')) });
  /** 벽시계로 `length` 초를 보낸다. 시점을 붙들고, 정한 수보다 적은 적을 채운다. */
  function spend(length, done = () => false) {
    // 멈춘 전투에는 걸음이 오지 않으므로 벽시계로만 기다린다. 시점은 멈추기 전에 자리를 잡았다.
    if (halted) return gate.rest(length);
    const end = performance.now() + length * 1000;
    let next = 0;
    return gate.until(() => {
      gate.look(dist, pitch);
      const now = performance.now();
      if (crowd && now > next) { next = now + 500; if (gate.alive() < crowd) gate.spawn(['heavy', 'light', 'air'][Math.floor(now / 500) % 3], 1); }
      return now >= end || done();
    }, length * 3 + 5);
  }
  function heatNow() {
    const now = device();
    if (!now?.heat) return undefined;
    const kept = report.heat.list.at(-1);
    if (kept?.heat !== now.heat) report.heat.list.push({ at: clock(), heat: now.heat });
    report.heat.first ??= now.heat; report.heat.last = now.heat; report.device.lowPower = now.lowPower; report.device.maxFps = now.maxFps;
    return now.heat;
  }
  /** 끌 것을 정하고 한 바퀴를 달린다. 빠진 것이 있거나 셰이더를 새로 엮은 바퀴는 버리고 두 번까지 다시 달린다. */
  async function ride(plan) {
    const hud = plan.off.some(id => switchOf(id).acts?.includes('hud'));
    for (let tries = 0; ; tries++) {
      switches.set(plan.off); went++;
      const programs = gate.programs().length, heat = heatNow(), at = clock();
      switches.counts();
      const { began: left, ended: end, taken, cut, shares, shade, done, faults, foes, wrecks } = await trip.lap((name, away) => mark(`${went}/${asked}바퀴`, plan.off, name, away), { hud }), counts = switches.counts(), made = gate.programs().length - programs;
      if (made > 0) faults.push('셰이더 ' + made + '개를 새로 엮음');
      if (faults.length) { (report.thrown ??= []).push({ at, left: Math.round(left), end: Math.round(end), off: plan.off, faults, done }); if (tries < 2) { asked++; continue; } }
      const { size } = taken, gapList = Array.from(taken.gaps.subarray(0, size), tenth), busyList = Array.from(taken.busies.subarray(0, size), tenth);
      return { ...plan, ...faults.length && { kind: '버림', was: plan.kind }, at, left: Math.round(left), ...summed(gapList, busyList), ...cut.whole, phases: cut.phases, bins: cut.bins, shares, shade, done, foes, wrecks, heat, heatAfter: heatNow(), heatLevel: heat ? heatLevels.indexOf(heat) : undefined, counts, gaps: gapList, busies: busyList };
    }
  }
  /** 끌 것을 정하고, 바뀐 직후를 버린 뒤 잰다. 그동안 셰이더를 새로 엮었으면 그 구간을 버리고 다시 잰다. */
  let lingering = false;
  async function measure(plan) {
    if (trip) return ride(plan);
    mark(plan.lap, plan.off);
    // 이미 뜬 것이 사라지기를 기다리는 항목은, 끈 뒤에도 다시 켠 뒤에도 4초를 더 버린다.
    const slow = plan.off.some(id => switchOf(id).slow), wait = slow || lingering ? 4 : 0;
    lingering = slow;
    for (let tries = 0; ; tries++) {
      switches.set(plan.off);
      await spend(options.settle + wait);
      const programs = gate.programs().length, at = clock(), heat = heatNow();
      switches.counts();
      gate.startFrames();
      await spend(options.each);
      const { gaps, busies, calls, triangles, size } = gate.stopFrames(), counts = switches.counts(), made = gate.programs().length - programs;
      if (made > 0 && tries < 2) continue;
      const gapList = Array.from(gaps.subarray(0, size), tenth), busyList = Array.from(busies.subarray(0, size), tenth), average = list => size ? list.subarray(0, size).reduce((sum, n) => sum + n, 0) / size : null;
      const span = { ...plan, at, ...summed(gapList, busyList), calls: size ? Math.round(average(calls)) : null, triangles: size ? Math.round(average(triangles)) : null, foes: gate.alive(), wrecks: gate.wrecks(), heat, heatAfter: heatNow(), heatLevel: heat ? heatLevels.indexOf(heat) : undefined, counts, gaps: gapList, busies: busyList };
      if (made > 0) span.compiled = made;
      return span;
    }
  }
  const sum = table => Object.values(table).reduce((all, n) => all + n, 0);
  /** 한 장에서 빠지거나 멈춘 수. 가림과 건카메라는 멈춘 수를 직접 셀 수 없어, 켰을 때 그리던 수에서 줄어든 수를 센다. */
  function missedOf(id, now) {
    const { acts = [] } = switchOf(id), less = ['cover', 'gun'].filter(name => acts.includes(name)).reduce((all, name) => all + Math.max(0, (report.plain.seen[name] ?? 0) - (now.seen[name] ?? 0)), 0);
    return cent(sum(now.hide) + sum(now.acts) + sum(now.cheap) + less + (acts.includes('farPaint') && now.farOff ? 1 : 0));
  }
  function solveNow() {
    period = periodOf(report.spans.map(span => span.gaps));
    for (const span of report.spans) span.capped = capped(span.gaps, period);
    // 빠진 수는 그 항목 하나만 끈 구간에서 센다. 재는 동안 한 번도 나오지 않은 것은 0ms 가 아니라 끄지 못한 것이다.
    for (const item of items) {
      const own = report.spans.filter(span => ['one', 'more'].includes(span.kind) && span.off[0] === item.id);
      if (!own.length) continue;
      item.hidden = cent(own.reduce((all, span) => all + missedOf(item.id, span.counts), 0) / own.length);
      if (item.hidden) delete item.state; else item.state = '끄지 못함';
    }
    Object.assign(report, { period: tenth(period), ...analyse(report.spans, items, trip ? beside : []) }, gate.fps.told());
    if (!trip) return;
    // 계산 나누기: 모두 켠 바퀴에서 일마다 한 장에 든 ms. `기다림` 은 그 장의 스크립트가 모두 끝난 때까지에서 걸음과 그리기를 뺀 값이다. 휴대폰에서는 WebKit 이 앞선 그리기 명령을 기다리는 시간이 여기에 든다.
    const plain = report.spans.filter(span => span.kind === 'base' && span.shares), average = pick => cent(plain.reduce((all, span) => all + (pick(span) ?? 0), 0) / Math.max(1, plain.length));
    report.shares = Object.fromEntries([...new Set(plain.flatMap(span => Object.keys(span.shares)))].map(name => [name, average(span => span.shares[name])]).toSorted((a, b) => b[1] - a[1]));
    report.waits = { script: average(span => span.script), counted: average(span => span.cpu), wait: average(span => span.script - span.cpu) };
    // 시점 구간마다 따로 푼다. 바퀴마다 같은 초의 값이라 시점과 사건의 차이가 들어 있지 않다.
    const ids = items.filter(item => !item.state).map(({ id }) => id), near = part => part && { ms: cent(part.value), low: cent(part.low), high: cent(part.high) };
    report.phases = Object.fromEntries(phaseNames.map(name => {
      const spans = report.spans.filter(span => span.phases).map(span => ({ ...span, ...span.phases[name] })), lit = spans.filter(span => span.kind === 'base'), [ms, cpu] = ['mean', 'cpu'].map(key => solve(spans, ids, key, [], key === 'mean', beside)), average = key => cent(lit.reduce((all, span) => all + span[key], 0) / Math.max(1, lit.length));
      return [name, { mean: average('mean'), cpu: average('cpu'), calls: average('calls'), triangles: average('triangles'), rows: ids.map(id => ({ id, fit: near(ms.parts?.[id]), cpu: near(cpu.parts?.[id]) })) }];
    }));
  }
  function tell(always) { if (always || performance.now() - last > 10000) { last = performance.now(); report.tookS = clock(); told(report); } }
  async function through(plans) { for (const plan of plans) { report.now = plan.off.length ? '끔 ' + plan.off.join(' ') : '모두 켬'; tell(!report.spans.length); report.spans.push(await measure(plan)); } }

  /** 셰이더를 미리 엮고, 끄면 실제로 빠지는 것이 있는지 센다. 빠지는 것이 없는 항목은 재지 않고 까닭을 적는다. */
  async function rehearse() {
    switches.look();
    switches.ready(items.map(({ id }) => id));
    switches.counts();
    await spend(1);
    report.plain = switches.counts();
    for (const item of items) {
      const missing = switches.missing(item.id);
      if (missing) { item.state = missing === true ? '이 판에는 없음' : missing; continue; }
      mark('준비', [item.id]);
      switches.set([item.id]);
      await spend(.3); switches.counts();
      // 가끔 나오는 이펙트는 나올 때까지 3초를 더 본다.
      for (let i = 0; i < 8 && !item.hidden; i++) { await spend(.4); item.hidden = missedOf(item.id, switches.counts()); }
      if (!item.hidden) item.state = '끄지 못함';
    }
    switches.set([]);
    report.unsorted = switches.strays;
    await spend(1);
  }
  try {
    await gate.fps.ready();
    mark('준비');
    switches.set([]);
    gate.unlock();
    gate.hold(true); gate.mainAuto(true);
    gate.cheats({ gauge: options.escort || before.cheats.gauge, harmless: options.escort || before.cheats.harmless });
    gate.waves(options.level);
    report.now = '장면 준비'; tell(true);
    await spend(6);
    if (options.escort) { gate.strike('escortDeploy'); await spend(25, () => gate.escorts.length > 0 && gate.escorts.every(unit => unit.live)); report.scene.escorts = gate.escorts.filter(unit => unit.live).length; }
    if (options.fell) { const falling = gate.fell(options.fell); await spend(45, falling.again); report.scene.fell = falling.down; await spend(6); }
    report.scene.pour = gate.pour(options.pour);
    await spend(3);
    if (still) { gate.halt(true); halted = true; await spend(2); }
    report.now = '미리 켜고 끄기'; tell(true);
    await rehearse();
    const ids = items.filter(item => !item.state).map(({ id }) => id);
    if (!ids.length && !options.rounds) throw new Error('끌 수 있는 항목이 없습니다');
    if (roams) {
      gate.cheats({ arsenal: true }); gate.hold(false);
      trip = openTrip(gate, { foes: crowd, wrecks: options.wrecks });
      // 잔해가 극단시험만큼 쌓일 때까지 세 바퀴를 재지 않고 달린다.
      report.warm = [];
      for (let i = 0; i < 3; i++) { const { done, faults, foes, wrecks } = await trip.lap((name, away) => mark(`준비 ${i + 1}/3`, [], name, away)); report.warm.push({ done, faults, foes, wrecks }); tell(true); }
      // 한 번도 제대로 돌지 못하면 남은 바퀴도 모두 버려진다. 긴 회차를 다 쓰지 않고 여기서 멈춘다.
      if (report.warm.every(({ faults }) => faults.length)) throw new Error('준비 바퀴 셋이 모두 어긋났다: ' + report.warm.at(-1).faults.join(', '));
    }
    // 바퀴는 길어서 모두 켠 바퀴를 넷마다 끼우고, 항목이 많으면 섞는 묶음을 줄인다.
    const many = ids.length > 6, both = options.rounds ? [Array.from({ length: options.rounds }, () => ({ kind: 'base', off: [], lap: 1 }))] : laps(ids, options.seed, { whole: options.whole, adding: options.adding, ...!options.mix && { pairs: 0, triples: 0 }, ...roams && { every: 4, ...many && options.mix && { pairs: Math.ceil(ids.length / 2), triples: Math.ceil(ids.length / 3) } } });
    asked = both.flat().length;
    for (const half of both) { await through(half); solveNow(); tell(true); }
    const until = performance.now() + options.extra * 1000;
    for (let round = 1; ; round++) {
      const wide = wideOnes(report), one = took * 1000;
      if (!wide.length || performance.now() + one * 2 > until) { report.wide = wide; break; }
      // 남은 시간 안에 드는 만큼만, 넓은 것부터 잰다.
      const next = more(wide.slice(0, Math.max(1, Math.floor((until - performance.now()) / one * .75))), options.seed, round);
      asked += next.length;
      await through(next);
      solveNow();
    }
  } catch (error) { report.stopped = (String(error) + '\n' + (error?.stack ?? '')).slice(0, 600); } finally {
    gate.stopFrames();
    if (halted) gate.halt(false);
    if (trip) { gate.switches.open().set([]); try { trip.close(); } catch (error) { report.stopped ??= String(error); } }
    gate.switches.close(); gate.pour();
    gate.look(before.view.dist, before.view.pitch); gate.cheats(before.cheats); gate.hold(before.held);
    if (report.spans.length) solveNow();
    Object.assign(report, gate.fps.done());
    try { report.shaders = gate.shaderWords(); } catch (error) { report.shaders = { none: String(error) }; }
    delete report.now;
    report.errors = gate.errors.slice(failures);
    report.complete = true;
    tell(true);
  }
  return report;
}
