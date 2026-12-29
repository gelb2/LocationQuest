// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험. 호위전차, 스킬 다섯, 부포 다섯 자리, 주포와 미사일, 6단계 웨이브, 주행, 파괴, 시점 변환, 메뉴와 단추를 한 전투에서 처음부터 끝까지 함께 돌리고, 가장 느린 구간을 방어선과 견준다.
import { lastLevel, SECONDARY_IDS, SLOT_IDS } from './gate.js';
import { nearer } from './gate/eye.js';
import { unread } from './gate/fps.js';
import { battleStats, endsOf, filledRows, judgeSections, openOverlap, openSpans, sliceStats, weighed } from './stress-judge.js';
import { menuSections, openMenus } from './stress-menus.js';
import { floorOf } from '../../../verification/test-gate/rules.mjs';
import { touch } from '../world-real/picture-size.js';

const full = 24;
/** 시점을 잇는 차례. `turn` 은 초당 도는 각이다. 한 바퀴 돌기까지 12초다. */
const wild = [
  { name: '탑뷰', seconds: 3, dist: 185, pitch: .95 }, { name: '낮고 가까이', seconds: 1.5, dist: 9, pitch: .08 },
  { name: '낮고 멀리', seconds: 1.5, dist: 185, pitch: .12 }, { name: '바로 위 가까이', seconds: 1.5, dist: 14, pitch: 1.4 },
  { name: '한 바퀴', seconds: 4.5, dist: 40, pitch: .36, turn: Math.PI * 2 / 4.5 },
];
const views = { 극단: wild, 탑뷰: [{ name: '탑뷰', seconds: 12, dist: 185, pitch: .95 }], 기본: [{ name: '기본', seconds: 12, dist: 34, pitch: .36 }] };
/** 이 기기의 방어선. 값은 배포 관문의 표 하나에서 읽는다. */
const floor = floorOf(touch ? 'ios-device' : 'tauri');
const gunSection = '건카메라가 비춘 동안';

/** 하나씩 빼는 것. `off` 로 빼고 `on` 으로 되돌린다. */
const lessParts = gate => ({
  smoke: { name: '연기·불길·폭발 그리기 뺌', off: () => gate.hide('effects'), on: () => gate.hide(), again: gate.hideMore },
  words: { name: 'HUD 숨김', off: () => gate.words(false), on: () => gate.words(true) },
  escorts: { name: '호위전차 없음', off: act => { act.skip.escort = true; gate.dismiss(); }, on: act => { act.skip.escort = false; }, ready: () => gate.escorts.every(unit => unit.live) },
  shadows: { name: '그림자 새로 그리기 없음', off: () => gate.shadows(false), on: () => gate.shadows(true) },
  guns: { name: '부포 없음', off: act => { act.skip.guns = true; act.mount(); }, on: act => { act.skip.guns = false; act.mount(); } },
  strikes: { name: '신의 지팡이·순항 미사일·정밀공습 없음', off: act => { act.skip.strikes = true; }, on: act => { act.skip.strikes = false; } },
  sound: { name: '소리 멈춤', off: () => gate.sound(false), on: () => gate.sound(true) },
  wrecks: { name: '부서진 적의 잔해 그리기 뺌', off: () => gate.hide('wrecks'), on: () => gate.hide(), again: gate.hideMore },
  enemies: { name: '적과 잔해 그리기 뺌', off: () => gate.hide('enemies'), on: () => gate.hide(), again: gate.hideMore },
});
export const partIds = ['smoke', 'words', 'escorts', 'shadows', 'guns', 'strikes', 'wrecks', 'enemies', 'sound'];

/** 전투 걸음마다 할 일을 시키고 센다. */
function openActs(gate, seen, feed) {
  const herd = { n: 0, foes: 0, wrecks: 0 };
  const counts = {}, faults = {}, quiet = {}, next = {}, skip = {}, overlap = openOverlap(), lost = new Map(), decks = [];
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
  /** 스킬 단추를 누른다. 게임이 거절하는 때(앞선 강하가 끝나지 않음)가 있어, 듣지 않은 누름은 까닭과 수만 적는다. 한 번도 듣지 않은 행은 실패다. */
  function push(name, tap) {
    const { done, why } = gate.push(name, tap);
    if (why) { quiet[name] ??= {}; quiet[name][why] = (quiet[name][why] ?? 0) + 1; }
    return done;
  }
  function strike(now) {
    if (gate.spoofLeft() > 0) overlap.mark('피아식별 반전', now);
    if (skip.press) return;
    if (!skip.escort && due('escort', now, gate.escorts.every(unit => unit.live) ? 4 : .5) && !gate.escorts.some(unit => unit.state === 'drop') && push('escortDeploy')) { overlap.mark('호위전차 투입', now + 2); }
    if (due('spoof', now, .5) && push('iffSpoof')) add('iffSpoof');
    if (skip.strikes) return;
    if (due('salvo', now, 1.5) && push('cruiseSalvo')) { add('cruiseSalvo'); overlap.mark('순항 미사일', now + 4); }
    if (due('rods', now, 2) && push('rodsFromGod', n => gate.eye.tap(Math.random() * 1.1 - .55, n < 3 ? Math.random() * .9 - .55 : -.3 - Math.random() * .4))) { add('rodsFromGod'); overlap.mark('신의 지팡이', now + 6); }
    if (due('precision', now, 3) && push('precisionStrike', n => gate.eye.tap(Math.random() * 1.1 - .55, n < 3 ? Math.random() * .9 - .55 : -.3 - Math.random() * .4))) { add('precisionStrike'); overlap.mark('정밀공습', now + 7); }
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
    if (gate.gunCamera) { if (due('gunCamera', now, 1)) add('gunCamera'); overlap.mark('건카메라', now); }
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
    counts, skip, mount, overlap, faults,
    /** 단추를 누른 결과. `why` 가 있으면 그 행은 실패다. */
    pressed(id, why) { if (why) faults[id] ??= why; else add(id); },
    /** 도구를 편 동안 스킬 단추 다섯이 모두 누를 수 있게 보이는지 본다. */
    checkKeys() { for (const [name, why] of gate.lostKeys()) faults[name] ??= why; },
    /** 다음 걸음에 스킬 다섯을 모두 누른다. */
    hurry() { for (const name of ['escort', 'spoof', 'salvo', 'rods', 'precision']) next[name] = 0; },
    get notes() { return Object.fromEntries(Object.entries(quiet).map(([name, all]) => [name, Object.entries(all).map(([why, n]) => `${why} ${n}번`).join(', ')])); },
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

/** 시점을 차례대로 옮긴다. */
function openViews(gate, acts) {
  let list = wild, i = 0, left = 0, yaw, many = true;
  const turn = next => { i = next; left = list[i].seconds; }, moved = () => { acts.counts.view = (acts.counts.view ?? 0) + 1; };
  return {
    /** 이름의 시점들을 시간에 맞춰 되풀이한다. */
    use(name) { list = views[name] ?? wild; many = list.length > 1; turn(0); },
    /** 시점 하나에 머문다. `among` 은 시점이 여럿인 차례인지다. */
    stay(view, among) { if (among && view !== list[i]) moved(); list = [view]; many = among; turn(0); },
    step(now, dt) {
      left -= dt;
      if (left <= 0 && list.length > 1) { turn((i + 1) % list.length); moved(); }
      const view = list[i], goal = gate.eye.goal;
      yaw = view.turn ? (yaw ?? goal.yaw) + view.turn * dt : undefined;
      const { dist, pitch } = nearer(goal, view, dt);
      if (yaw !== undefined || Math.abs(goal.dist - view.dist) > .5 || Math.abs(goal.pitch - view.pitch) > .01) { gate.eye.aim(dist, pitch, yaw ?? goal.yaw); if (many) acts.overlap.mark('시점 변환', now + .1); }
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

/** 적어도 `seconds` 초를 돌리고, 장이 모자란 구간이 있으면 더 돌린다. `parts` 를 주면 그 뒤에 하나씩 뺀 구간을 `each` 초씩 잰다. `feed` 를 끄면 적을 더 채우지 않고 6단계 웨이브만 받는다. `told(report)` 는 10초마다 부른다. */
export async function stress(gate, { seconds = 60, view = '극단', parts = [], each = 25, partView = '탑뷰', hide = true, feed = true, told = () => {} } = {}) {
  const { canvas } = gate, began = Date.now(), requests = [], stock = new Set();
  const report = {
    ...unread, name: '극단시험', slowest: null, floor, complete: false, at: new Date().toISOString(), view, feed, asked: seconds, windows: [], parts: [],
    device: { agent: navigator.userAgent, window: [innerWidth, innerHeight], screen: [screen.width, screen.height], ratio: devicePixelRatio, canvas: [canvas.width, canvas.height], cores: navigator.hardwareConcurrency, page: location.pathname + location.search },
  };
  const deployed = gate.stats.escort.sent, before = { cheats: { ...gate.on }, held: gate.held }, failures = gate.errors.length, stopped = gate.stats.errors.length;
  // `/__app/` 는 시험 앱에 결과를 넘기는 길이다(ios/host/start.js).
  const watcher = new PerformanceObserver(list => { for (const { name, startTime } of list.getEntries()) if (!/^(?:blob|data):|\/__app\//.test(name)) requests.push({ at: +(startTime / 1000).toFixed(1), path: name.replace(/^\w+:\/\/[^/]+/, '').slice(0, 160) }); });
  gate.begin();
  const acts = openActs(gate, () => gate.tally, feed), look = openViews(gate, acts), extra = lessParts(gate), sections = openSpans(() => gate.frames);
  const asked = [...(views[view] ?? wild).map(({ name }) => ({ name, kind: '시점' })), { name: gunSection, kind: '화면' }, ...menuSections];
  // 단추를 누르는 동안에는 시점을 옮기지 않는다. 메뉴 밖을 짚으면 메뉴가 닫힌다.
  let moving = false, clock = 0, stamp;
  const menus = openMenus({ gate, acts, sections, run });
  /** FPS 표시 위의 한 줄. 구간이 바뀔 때만 고친다. */
  const mark = ({ name, dist }, lap, less) => gate.fps.label({ lap, view: name, dist, name: less });
  /** 게임의 걸음마다 돌린다. 시간은 벽시계로 재서 느린 기기에서도 같은 길이다. */
  function run(length, done = () => false) {
    const end = performance.now() + length * 1000;
    stamp = performance.now();
    return gate.until(() => {
      const now = performance.now(), dt = Math.min(.1, (now - stamp) / 1000);
      stamp = now; clock += dt;
      acts.step(clock);
      if (moving) look.step(clock, dt);
      if (moving && gate.gunCamera) sections.begin(gunSection, '화면'); else sections.end(gunSection);
      return now >= end || done();
    }, length * 3 + 5);
  }
  const taken = (from, to = gate.frames) => sliceStats(gate.taken, from, to), fought = (from, to = gate.frames) => battleStats(gate.taken, sections.spans, from, to);
  function rowsNow() {
    acts.counts.escortDeploy = gate.stats.escort.sent - deployed;
    Object.assign(report, judgeSections(gate.taken, sections.spans, floor, asked), filledRows(acts.counts, undefined, acts), gate.fps.told(), { overlap: acts.overlap.result, ...acts.found });
  }
  try {
    gate.unlock();
    await gate.fps.ready();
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
    gate.startFrames();
    const start = gate.frames;
    await laps(start);
    const end = gate.frames, data = gate.taken, { first, last } = endsOf(data.gaps, start, end);
    report.total = fought(start, end);
    report.first30 = fought(...first); report.last30 = fought(...last);
    const now = gate.memory();
    report.made = { geometries: now.geometries - held.geometries, textures: now.textures - held.textures, programs: gate.programs().filter(([id]) => !stock.has(id)).map(([, name]) => name) };
    report.escort = { sent: stats.escort.sent - deployed, lost: stats.escort.lost - gone }; report.buildings = stats.buildings - fallen;
    rowsNow();
    if (parts.length) { look.use(partView); moving = true; await divide(); }
  } catch (error) {
    report.stopped = String(error?.stack ?? error).slice(0, 600);
  } finally {
    try { gate.shutDoors(); } catch (error) { report.stopped ??= String(error); }
    watcher.disconnect();
    gate.stopFrames();
    gate.eye.letGo(); gate.hide(); gate.shadows(true); gate.words(true); gate.sound(true);
    report.requests = requests;
    Object.assign(report, gate.fps.done());
    report.errors = [...gate.errors.slice(failures), ...gate.stats.errors.slice(stopped)];
    report.tookS = +((Date.now() - began) / 1000).toFixed(1);
    report.passed = Boolean(report.sections?.length) && report.sections.every(each => each.verdict === '통과') && !report.stopped && !report.problem && !report.errors.length && !report.missing?.length && !requests.length && !report.made?.programs.length && !report.vanished?.length;
    report.complete = true;
    gate.watchGun(); gate.cheats(before.cheats); gate.restore(); gate.hold(before.held);
    told(report);
  }
  return report;

  /** 시점을 차례로 돌고, 바퀴마다 첫 시점에서 단추를 모두 누른다. 구간마다 여러 바퀴의 장이 모일 때까지 돌린다. */
  async function laps(start) {
    const list = views[view] ?? wild, began = performance.now(), past = () => (performance.now() - began) / 1000;
    let from = start, opened = 0, turns = 0;
    /** 10초가 지났으면 그동안의 값을 남긴다. 셈하고 넘기는 데 든 장은 세지 않는다. */
    function cut(now) {
      if (!now && past() - opened < 10) return;
      if (gate.frames > from) report.windows.push({ from: Math.round(opened), ...fought(from), memory: gate.memory(), sound: gate.audible(), ...acts.herd(), escorts: gate.escorts.filter(unit => unit.live).length });
      rowsNow(); told(report);
      gate.skipFrame();
      from = gate.frames; opened = past();
    }
    acts.herd();
    const more = () => past() < seconds - .5 || (sections.thin.length > 0 && past() < seconds * 2 + 60);
    for (let i = 0; more(); i = (i + 1) % list.length) {
      if (hide && !report.hide && past() >= seconds * .4) {
        cut(true);
        gate.eye.letGo();
        report.hide = await hideOnce(gate, 3);
        if (report.hide.hidden && report.hide.back) acts.counts.hide = 1;
        from = gate.frames; opened = past();
      }
      const lap = Math.floor(turns++ / list.length) + 1;
      mark(list[i], lap);
      sections.begin(list[i].name, '시점');
      look.stay(list[i], list.length > 1);
      moving = true;
      await run(list[i].seconds);
      moving = false;
      sections.end(list[i].name); sections.end(gunSection);
      cut();
      if (!i) { mark({ ...list[i], name: '단추 누르기' }, lap); await menus(); cut(); }
    }
    report.lasted = +past().toFixed(1);
    cut(true);
  }

  /** 그대로인 구간 사이에 하나씩 뺀 구간을 끼워 잰다. 바꾼 뒤 2초는 뺀다. */
  async function divide() {
    const order = parts.flatMap((id, i) => i % 2 ? [id] : ['base', id]);
    if (order.at(-1) !== 'base') order.push('base');
    for (const [i, id] of order.entries()) {
      const part = extra[id];
      mark((views[partView] ?? wild)[0], `${i + 1}/${order.length}번째`, part?.name);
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
