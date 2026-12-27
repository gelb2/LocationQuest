// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험. 호위전차, 스킬 넷, 부포 다섯 자리, 주포와 미사일, 6단계 웨이브, 주행, 파괴, 시점 변환을 한 전투에서 처음부터 끝까지 함께 돌린다.
import { lastLevel, SECONDARY_IDS, SLOT_IDS } from './gate.js';
import { nearer } from './gate/eye.js';
import { endsOf, filledRows, openOverlap, sliceStats, weighed } from './stress-judge.js';

const full = 24;
/** 시점을 잇는 차례. `turn` 은 초당 도는 각이다. 한 바퀴 돌기까지 12초다. */
const wild = [
  { name: '탑뷰', seconds: 3, dist: 185, pitch: .95 }, { name: '낮고 가까이', seconds: 1.5, dist: 9, pitch: .08 },
  { name: '낮고 멀리', seconds: 1.5, dist: 185, pitch: .12 }, { name: '바로 위 가까이', seconds: 1.5, dist: 14, pitch: 1.4 },
  { name: '한 바퀴', seconds: 4.5, dist: 40, pitch: .36, turn: Math.PI * 2 / 4.5 },
];
export const views = { 극단: wild, 탑뷰: [{ name: '탑뷰', seconds: 60, dist: 185, pitch: .95 }], 기본: [{ name: '기본', seconds: 60, dist: 34, pitch: .36 }] };

/** 하나씩 빼는 것. `off` 로 빼고 `on` 으로 되돌린다. */
const lessParts = gate => ({
  smoke: { name: '연기·불길·폭발 그리기 뺌', off: () => gate.hide('effects'), on: () => gate.hide(), again: gate.hideMore },
  words: { name: 'HUD 숨김', off: () => gate.words(false), on: () => gate.words(true) },
  escorts: { name: '호위전차 없음', off: act => { act.skip.escort = true; gate.dismiss(); }, on: act => { act.skip.escort = false; }, ready: () => gate.escorts.every(unit => unit.live) },
  shadows: { name: '그림자 새로 그리기 없음', off: () => gate.shadows(false), on: () => gate.shadows(true) },
  guns: { name: '부포 없음', off: act => { act.skip.guns = true; act.mount(); }, on: act => { act.skip.guns = false; act.mount(); } },
  strikes: { name: '신의 지팡이·순항 미사일 없음', off: act => { act.skip.strikes = true; }, on: act => { act.skip.strikes = false; } },
  sound: { name: '소리 멈춤', off: () => gate.sound(false), on: () => gate.sound(true) },
  wrecks: { name: '부서진 적의 잔해 그리기 뺌', off: () => gate.hide('wrecks'), on: () => gate.hide(), again: gate.hideMore },
  enemies: { name: '적과 잔해 그리기 뺌', off: () => gate.hide('enemies'), on: () => gate.hide(), again: gate.hideMore },
});
export const partIds = ['smoke', 'words', 'escorts', 'shadows', 'guns', 'strikes', 'wrecks', 'enemies', 'sound'];

/** 전투 걸음마다 할 일을 시키고 센다. */
function openActs(gate, seen, feed) {
  const herd = { n: 0, foes: 0, wrecks: 0 };
  const counts = {}, next = {}, skip = {}, overlap = openOverlap(), lost = new Map(), decks = [];
  const add = (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; };
  let set = 0, last = { shots: {}, ally: 0, collapses: 0 }, guns = {}, at = gate.spot, most = 0, foes = 0, looks = 0, fed = 0;
  const due = (name, now, every) => { if (now < (next[name] ?? 0)) return false; next[name] = now + every; return true; };
  /** 다섯 자리에 다음 다섯 종을 끼운다. 자리마다 다른 종이 오도록 한 칸씩 민다. */
  function mount() {
    keepGuns();
    const five = SLOT_IDS.map((_, i) => SECONDARY_IDS[(set * SLOT_IDS.length + i + Math.floor(set / 2)) % SECONDARY_IDS.length]);
    if (skip.guns) { gate.only(); gate.watchGun(); return; }
    gate.mount(five);
    gate.watchGuns(five);
    guns = {};
    set++;
  }
  function keepGuns() { for (const [id, n] of Object.entries(seen().guns ?? {})) if (n > (guns[id] ?? 0)) { add(id, n - (guns[id] ?? 0)); guns[id] = n; } }
  /** 지난 걸음 뒤에 새로 일어난 일을 겹침 표에 적는다. */
  function read(now) {
    const { shots, ally, collapses } = seen();
    for (const [id, n] of Object.entries(seen().guns ?? {})) if (n > (guns[id] ?? 0)) { add(id, n - (guns[id] ?? 0)); guns[id] = n; overlap.mark('부포 ' + id, now + 1); }
    if ((shots.main ?? 0) > (last.shots.main ?? 0)) { add('main', shots.main - (last.shots.main ?? 0)); overlap.mark('주포', now + 1); }
    if ((shots.podMissile ?? 0) > (last.shots.podMissile ?? 0)) { add('pod', shots.podMissile - (last.shots.podMissile ?? 0)); overlap.mark('미사일포드', now + 1.5); }
    if (ally > last.ally) { add('escortFire', ally - last.ally); overlap.mark('호위전차 사격', now + 1); }
    if (collapses > last.collapses) { add('collapse', collapses - last.collapses); overlap.mark('건물 붕괴', now + 1.5); }
    last.shots.main = shots.main; last.shots.podMissile = shots.podMissile; last.ally = ally; last.collapses = collapses;
  }
  function strike(now) {
    if (!skip.escort && due('escort', now, gate.escorts.every(unit => unit.live) ? 4 : .5) && gate.push('escortDeploy')) { overlap.mark('호위전차 투입', now + 2); }
    if (due('spoof', now, .5) && gate.push('iffSpoof')) add('iffSpoof');
    if (gate.spoofLeft() > 0) overlap.mark('피아식별 반전', now);
    if (skip.strikes) return;
    if (due('salvo', now, 1.5) && gate.push('cruiseSalvo')) { add('cruiseSalvo'); overlap.mark('순항 미사일', now + 4); }
    if (due('rods', now, 2) && gate.push('rodsFromGod', n => gate.eye.tap(Math.random() * 1.1 - .55, n < 3 ? Math.random() * .9 - .55 : -.3 - Math.random() * .4))) { add('rodsFromGod'); overlap.mark('신의 지팡이', now + 6); }
  }
  function crowd(now) {
    const alive = gate.alive();
    most = Math.max(most, alive);
    if (due('feed', now, .25)) {
      // 상한까지 채운다. 한 종류가 자리나 모형이 없으면 다음 종류로 넘긴다. 세 종류가 잇따라 막히면 다음 차례로 미룬다.
      for (let blocked = feed ? 0 : 3; blocked < 3 && gate.alive() < full;) {
        const near = gate.close(58) < 4, kind = ['heavy', 'light', 'air'][fed++ % 3];
        if (gate.spawn(kind, 1, near && kind !== 'air' ? { near: 24, far: 54 } : { near: 30, far: 90 })) blocked = 0; else blocked++;
      }
      foes += gate.alive(); looks++;
      herd.n++; herd.foes += gate.alive(); herd.wrecks += gate.wrecks();
    }
    if (alive >= 20) { if (due('wave', now, 1)) add('wave'); overlap.mark('적 스무 기', now); }
    if (gate.jets()) { if (due('jet', now, 1)) add('jet'); overlap.mark('전투기', now); }
    if (gate.escorts.length && gate.escorts.every(unit => unit.live)) { if (due('escortAll', now, 1)) add('escortAll'); overlap.mark('호위전차 네 대', now); }
  }
  function ground(now) {
    if (due('deck', now, 12)) { const deck = gate.breakDeck(); if (deck?.down) { add('deck'); decks.push(deck); overlap.mark('다리·육교 끊김', now + 3); } }
    const [x, z] = gate.spot, step = Math.hypot(x - at[0], z - at[1]);
    if (step < 20) add('drive', step);
    at = [x, z];
    if (gate.speed > .5) overlap.mark('주행', now);
    if (due('lost', now, .25)) {
      const missing = gate.vanished(), now2 = new Set(missing.map(each => each.id));
      // 두 번 잇따라 보이지 않은 것만 적는다. 나온 첫 장의 한 번은 뺀다.
      for (const each of missing) { const row = lost.get(each.id) ?? { ...each, times: 0, open: 0 }; row.open++; if (row.open > 1) row.times++; lost.set(each.id, row); }
      for (const [id, row] of lost) if (!now2.has(id)) row.open = 0;
    }
  }
  return {
    counts, skip, mount, overlap,
    /** 앞서 부른 뒤로 선 적과 잔해의 평균 수. */
    herd() { const { n, foes, wrecks } = herd; herd.n = herd.foes = herd.wrecks = 0; return n ? { foes: +(foes / n).toFixed(1), wrecks: +(wrecks / n).toFixed(1) } : {}; },
    step(now) {
      if (due('guns', now, 6)) mount();
      read(now); strike(now); crowd(now); ground(now);
      overlap.step(now);
    },
    get found() { return { decks, vanished: [...lost.values()].filter(row => row.times), foes: { mean: looks ? +(foes / looks).toFixed(1) : null, most } }; },
  };
}

/** 시점을 차례대로 옮긴다. 지금 어느 시점인지를 장마다 적는다. */
function openViews(gate, acts) {
  let list = wild, i = 0, left = 0, yaw, was;
  const frames = [];
  return {
    frames,
    use(name) { list = views[name] ?? wild; i = 0; left = list[0].seconds; },
    step(now, dt) {
      left -= dt;
      if (left <= 0) { i = (i + 1) % list.length; left = list[i].seconds; if (list.length > 1) acts.counts.view = (acts.counts.view ?? 0) + 1; }
      const view = list[i], goal = gate.eye.goal;
      yaw = view.turn ? (yaw ?? goal.yaw) + view.turn * dt : undefined;
      const { dist, pitch } = nearer(goal, view, dt);
      if (yaw !== undefined || Math.abs(goal.dist - view.dist) > .5 || Math.abs(goal.pitch - view.pitch) > .01) { gate.eye.aim(dist, pitch, yaw ?? goal.yaw); if (list.length > 1) acts.overlap.mark('시점 변환', now + .1); }
      if (view.name !== was) { frames.push([gate.frames, view.name]); was = view.name; }
    },
  };
}

/** 화면을 숨겼다가 돌아온다. 앱은 웹 화면을 떼었다가 붙이고, 그런 길이 없는 브라우저는 알림만 보낸다. */
async function hideOnce(gate, seconds) {
  const host = globalThis.lqStressHide, began = performance.now(), clock = gate.clockNow;
  let hidden = false, back = false;
  const look = () => { if (document.hidden) hidden = true; else back = true; gate.skipFrame(); };
  document.addEventListener('visibilitychange', look);
  try {
    if (host) await host(seconds);
    else {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(done => setTimeout(done, seconds * 1000));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
    await gate.until(() => false, .5);
  } finally { document.removeEventListener('visibilitychange', look); gate.skipFrame(); }
  return { way: host ? '화면을 떼었다 붙임' : '알림만 보냄', hidden, back, away: Math.round(performance.now() - began), clock: +(gate.clockNow - clock).toFixed(1) };
}

/** `seconds` 초를 돌린다. `parts` 를 주면 그 뒤에 하나씩 뺀 구간을 `each` 초씩 잰다. `feed` 를 끄면 적을 더 채우지 않고 6단계 웨이브만 받는다. `told(report)` 는 10초마다 부른다. */
export async function stress(gate, { seconds = 60, view = '극단', parts = [], each = 25, partView = '탑뷰', hide = true, feed = true, told = () => {} } = {}) {
  const { canvas } = gate, began = Date.now(), requests = [], stock = new Set();
  const report = {
    name: '극단시험', complete: false, at: new Date().toISOString(), view, feed, asked: seconds, windows: [], parts: [],
    device: { agent: navigator.userAgent, window: [innerWidth, innerHeight], screen: [screen.width, screen.height], ratio: devicePixelRatio, canvas: [canvas.width, canvas.height], cores: navigator.hardwareConcurrency, page: location.pathname + location.search },
  };
  const deployed = gate.stats.escort.sent, before = { cheats: { ...gate.on }, held: gate.held }, failures = gate.errors.length, stopped = gate.stats.errors.length;
  const watcher = new PerformanceObserver(list => { for (const { name, startTime } of list.getEntries()) if (!/^(?:blob|data):/.test(name)) requests.push({ at: +(startTime / 1000).toFixed(1), path: name.replace(/^\w+:\/\/[^/]+/, '').slice(0, 160) }); });
  gate.begin();
  const acts = openActs(gate, () => gate.tally, feed), look = openViews(gate, acts), extra = lessParts(gate);
  let phase = '준비', clock = 0, stamp;
  /** 게임의 걸음마다 돌린다. 시간은 벽시계로 재서 느린 기기에서도 같은 길이다. */
  function run(length, done = () => false) {
    const end = performance.now() + length * 1000;
    stamp = performance.now();
    return gate.until(() => {
      const now = performance.now(), dt = Math.min(.1, (now - stamp) / 1000);
      stamp = now; clock += dt;
      acts.step(clock);
      if (phase !== '준비') look.step(clock, dt);
      return now >= end || done();
    }, length * 3 + 5);
  }
  const taken = (from, to = gate.frames) => sliceStats(gate.taken, from, to);
  function rowsNow() { acts.counts.escortDeploy = gate.stats.escort.sent - deployed; Object.assign(report, filledRows(acts.counts), { overlap: acts.overlap.result, ...acts.found }); }
  try {
    gate.unlock();
    gate.cheats({ arsenal: true, scrap: true, gauge: true, harmless: false });
    gate.hold(false); gate.drive();
    gate.mainAuto(true);
    gate.waves(lastLevel);
    report.crowded = await run(25, () => gate.alive() >= 18 && gate.escorts.every(unit => unit.live));
    report.preparedS = +((Date.now() - began) / 1000).toFixed(1);
    for (const [id] of gate.programs()) stock.add(id);
    const held = gate.memory(), stats = gate.stats, gone = stats.escort.lost, fallen = stats.buildings;
    watcher.observe({ type: 'resource', buffered: false });
    report.sound = gate.audible();
    phase = '극단'; look.use(view);
    gate.startFrames();
    const start = gate.frames;
    let from = start;
    for (let past = 0; past < seconds - .5; past += 10) {
      if (hide && !report.hide && past >= seconds * .4) {
        gate.eye.letGo();
        report.hide = await hideOnce(gate, 3);
        if (report.hide.hidden && report.hide.back) acts.counts.hide = 1;
        stamp = performance.now();
        from = gate.frames;
      }
      acts.herd();
      await run(Math.min(10, seconds - past));
      report.windows.push({ from: past, ...taken(from), memory: gate.memory(), sound: gate.audible(), ...acts.herd(), escorts: gate.escorts.filter(unit => unit.live).length });
      from = gate.frames;
      rowsNow(); told(report);
    }
    const end = gate.frames, data = gate.taken, { first, last } = endsOf(data.gaps, start, end);
    report.total = taken(start, end);
    report.first30 = taken(...first); report.last30 = taken(...last);
    report.byView = Object.entries(Object.groupBy(look.frames.map(([at, name], i, all) => ({ name, from: at, to: all[i + 1]?.[0] ?? end })), row => row.name)).map(([name, spans]) => ({ name, ...joined(data, spans) }));
    const now = gate.memory();
    report.made = { geometries: now.geometries - held.geometries, textures: now.textures - held.textures, programs: gate.programs().filter(([id]) => !stock.has(id)).map(([, name]) => name) };
    report.escort = { sent: stats.escort.sent - deployed, lost: stats.escort.lost - gone }; report.buildings = stats.buildings - fallen;
    rowsNow();
    if (parts.length) { look.use(partView); phase = '나눠 보기'; await divide(); }
  } catch (error) {
    report.stopped = String(error?.stack ?? error).slice(0, 600);
  } finally {
    watcher.disconnect();
    gate.stopFrames();
    gate.eye.letGo(); gate.hide(); gate.shadows(true); gate.words(true); gate.sound(true);
    report.requests = requests;
    report.errors = [...gate.errors.slice(failures), ...gate.stats.errors.slice(stopped)];
    report.tookS = +((Date.now() - began) / 1000).toFixed(1);
    report.passed = !report.stopped && !report.errors.length && !report.missing?.length && !requests.length && !report.made?.programs.length && !report.vanished?.length;
    report.complete = true;
    gate.watchGun(); gate.cheats(before.cheats); gate.restore(); gate.hold(before.held);
    told(report);
  }
  return report;

  /** 그대로인 구간 사이에 하나씩 뺀 구간을 끼워 잰다. 바꾼 뒤 2초는 뺀다. */
  async function divide() {
    const order = parts.flatMap((id, i) => i % 2 ? [id] : ['base', id]);
    if (order.at(-1) !== 'base') order.push('base');
    for (const id of order) {
      const part = extra[id];
      part?.off(acts);
      await run(2);
      part?.again?.();
      // 카메라가 옮겨 가는 장을 빼려고 새 구간의 첫 장부터 센다.
      const from = gate.frames;
      acts.herd();
      for (let left = each; left > 0; left -= .5) { await run(Math.min(.5, left)); part?.again?.(); }
      report.parts.push({ id, name: part?.name ?? '그대로', frame: taken(from), ...acts.herd() });
      part?.on(acts);
      if (part?.ready) await run(15, part.ready);
      report.weighed = weighed(report.parts);
      told(report);
    }
  }
}
/** 떨어진 구간들을 이어 한 번에 셈한다. */
function joined({ gaps, works, draws, calls, triangles }, spans) {
  const pick = list => Float64Array.from(spans.flatMap(({ from, to }) => [...list.subarray(from, to)])), data = { gaps: pick(gaps), works: pick(works), draws: pick(draws), calls: pick(calls), triangles: pick(triangles) };
  return sliceStats(data, 0, data.gaps.length);
}
