// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 브라우저 없는 전투 모의가 함께 쓰는 웨이브와 적. 땅과 전차는 부르는 쪽이 준다(route-waves-sim.mjs, ../drive/waves.mjs).
// 실제 모듈: roads.js 와 roads/, waves.js, road-spawn.js, road-net.js, roads-worker.js. 모형·화면·적의 사격은 흉내만 낸다.
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../../game-map/', import.meta.url);
const load = path => import(new URL(path, root));

/**
 * `ground` 는 `field`, `late`, `tankRoot`, `enemies`, `crushedWrecks` 를 내보내는 모듈 글이다.
 * `time` 이면 본 스레드에서 도는 몫의 CPU 시간(ms)을 틱마다 재서 결과의 `time` 에 적는다. tree 는 전차까지의 길 나무, move 는 적의 주행 전체, prepare 는 등장 자리 잡기다. move 와 prepare 는 그 안에서 만든 tree 를 포함한다.
 * `silent` 뒤의 첫 도로 요청에는 답하지 않는다. `keep` 이면 다시 쓰는 적의 값을 비우지 않는다.
 */
export async function waveStage({ ground, dt, seed, killEvery, silent = Infinity, keep = false, time = false }) {
  const stub = 'data:text/javascript,' + encodeURIComponent(`
    import * as THREE from '${import.meta.resolve('three')}';
${ground}
    export const camera = new THREE.PerspectiveCamera(55, 1.6, .5, 1400);
    export const fleet = {};
    export const foeOf = () => undefined, seesFoe = e => field.sees(e);
    export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } }, enemyGroup = {};
    // 거둔 적 객체. 기종마다 마지막에 돌아온 것을 먼저 쓴다(battle/unit-copy.js).
    export const returned = new Map(), renew = { count: 0 };
    export const release = e => { if (!returned.has(e.spec.id)) returned.set(e.spec.id, []); returned.get(e.spec.id).push(e); };
    let seq = 1;
    function make({ kind, spec, x, y, z, rotY = 0, ...rest }) {
      const old = returned.get(spec.id)?.pop(), e = old ?? { root: { position: new THREE.Vector3(), rotation: new THREE.Euler() } };
      if (old) renew.count++;
      renew.state(e, x, z);
      Object.assign(e, { id: seq++, kind, spec, alive: true, hp: 1, maxHp: 1, aimY: 1.5, radius: kind === 'heavy' ? 4 : 3, hullRock: 0, stationary: false }, rest);
      e.root.position.set(x, y ?? 0, z); e.root.rotation.set(0, rotY, 0); e.root.visible = true;
      enemies.push(e);
      return e;
    }
    export function addEnemyInstance(at) {
      if (field.unitAvailability(at.spec)) return;
      const e = make(at);
      if (at.kind === 'air') Object.assign(e, { orbitAlt: at.y, anchorX: at.anchorX, anchorZ: at.anchorZ });
      return e;
    }
    export function planFighterJetSortie({ angle }) { return { x: tankRoot.position.x + Math.sin(angle) * 260, y: 60, z: tankRoot.position.z + Math.cos(angle) * 260, angle }; }
    export function spawnFighterJetSortie(_delay, { spec, site }) {
      if (field.unitAvailability(spec)) return;
      return make({ kind: 'air', spec, x: site.x, y: site.y, z: site.z, isJet: true, born: field.clock });
    }
    export const spawnSprite = () => {};
  `);
  const stage = await import(stub);
  const { field, camera, tankRoot, enemies, release } = stage;
  registerHooks({
    resolve(id, context, next) {
      // 땅을 만드는 코드가 roads.js 와 roads/ 의 모듈을 이미 읽었을 수 있어, 모의의 것은 `?waves` 를 붙여 따로 읽는다.
      if (/\/battle\/roads(\/[\w-]+)?\.js\?waves$/.test(context.parentURL)) {
        if (/game-mode\/src\/(field|late|enemies\/(assets|meshes|jets|units)|effects|tank|escort)|\/scene\.js$/.test(id)) return { shortCircuit: true, url: stub };
        const url = id.startsWith('.') && new URL(id, context.parentURL);
        if (url && url.pathname.includes('/battle/roads/')) return { shortCircuit: true, url: url.href + '?waves' };
      }
      // 다시 쓰는 적을 비우는 코드가 읽는 시각도 이 모의의 것이다.
      if (context.parentURL?.endsWith('/enemies/station.js') && id.endsWith('/field/hook.js')) return { shortCircuit: true, url: stub };
      // 그리지 않으므로 셰이더를 고치는 three 대신 원본을 준다. 지도 모듈이 먼저 고친 뒤에는 같은 자리를 다시 고치지 못한다.
      if (id.endsWith('/compat/three.js')) return { shortCircuit: true, url: import.meta.resolve('three') };
      return next(id, context);
    },
  });
  const { wireRoads } = await load('src/battle/roads.js?waves');
  stage.renew.state = keep ? () => {} : (await load('../game-mode/src/enemies/station.js')).renewState;
  let swallowed = false;

  // 도로 작업 스레드. 같은 자료를 다시 받는 일이 거의 없어 답을 쌓아 두지 않는다.
  let held = [], answer;
  globalThis.onmessage = null;
  globalThis.postMessage = data => { answer = data; };
  await load('src/battle/roads-worker.js');
  const workerStats = { asked: 0, built: 0, errors: [] };
  const openWorker = () => (held = [], {
    postMessage(data) {
      if (data.part) { held.push(structuredClone(data)); return; }
      if (!data.id) return;
      workerStats.asked++;
      if (!swallowed && field.clock >= silent) { swallowed = true; held = []; return; }
      let out;
      try {
        for (const part of held) globalThis.onmessage({ data: part });
        globalThis.onmessage({ data });
        out = answer.out; answer = undefined; workerStats.built++;
      } catch (error) { workerStats.errors.push({ clock: Math.round(field.clock), error: String(error.stack).slice(0, 600) }); }
      held = [];
      if (out) this.onmessage({ data: { id: data.id, out } });
    },
  });

  // 우리 전차에서 적이 보이는지. 간격과 높이는 게임(battle/field.js 의 sees)과 같다.
  const eye = new camera.position.constructor(), way = new camera.position.constructor();
  function sees(e) {
    if (e.isJet) return true;
    if (e.seenAt === undefined || field.tick - e.seenAt >= 8) {
      e.seenAt = field.tick + e.id % 3;
      eye.copy(tankRoot.position); eye.y += 5.2;
      way.copy(e.root.position); way.y += e.aimY + 1.1; way.sub(eye);
      const reach = way.length();
      e.seen = field.march(eye, way.divideScalar(reach || 1), reach - 1.5) === Infinity;
    }
    return e.seen;
  }
  const capacity = { heavy: 7, light: 7, air: 8, jet: 7 };
  const kindOf = new Map();
  // 기종 목록은 Vite 전용 문법이라 기체 파일을 직접 읽어 대신한다.
  const fleet = { heavy: [], light: [], air: [], jet: [] };
  const heavy = /t-90|leopard|m1a2|k2|type-10|type-99|leclerc|challenger/, jet = /kf-21|f-22|f-2$|j-20|su-57|typhoon|rafale|tornado/, air = /ah-64|ka-52|lah|ah-1s|z-10|tiger-had|tiger-uht/;
  for (const file of fs.readdirSync(new URL('../../game-mode/src/enemies/units/', import.meta.url))) if (file.endsWith('.json')) {
    const id = file.slice(0, -5), kind = air.test(id) ? 'air' : jet.test(id) ? 'jet' : heavy.test(id) ? 'heavy' : 'light';
    const spec = { id, country: id.slice(0, 3) };
    fleet[kind].push(spec); kindOf.set(id, kind);
  }
  const wrecked = [];
  field.unitAvailability = spec => {
    let used = 0;
    for (const e of enemies) if (e.spec === spec) used++;
    for (const w of wrecked) if (w.spec === spec) used++;
    return used >= capacity[kindOf.get(spec.id)] ? 'pool' : undefined;
  };
  // 가야 하는데 1.5m 를 못 벗어난 지상 적의 시간. 8초가 넘으면 걸린 것으로 센다. 쏘려고 멈춘 적과 길 끝에 와서 줄을 선 적은 빼고, 앞차를 기다리는 시간은 넣는다.
  const jam = { seconds: 0, longest: 0, times: 0, ground: 0, overlap: 0, overlapLongest: 0, worst: [] }, marks = new Map(), pairs = new Map();
  function watchJams() {
    const live = enemies.filter(e => e.alive && side(e) === 'ground');
    jam.ground += live.length * dt;
    for (const e of live) {
      const p = e.root.position, d = Math.hypot(p.x - tankRoot.position.x, p.z - tankRoot.position.z), { nav } = e;
      let m = marks.get(e.id);
      if (!m) marks.set(e.id, m = { x: p.x, z: p.z, at: field.clock });
      const free = d <= (e.pace > 1 ? Math.min(45, e.standoff) : e.standoff) && sees(e) || nav?.none || nav?.parked || nav?.path && nav.i >= nav.path.length;
      if (free || Math.hypot(p.x - m.x, p.z - m.z) > 1.5) { m.x = p.x; m.z = p.z; m.at = field.clock; m.row = undefined; }
      const held = field.clock - m.at;
      if (held > 8) {
        if (!m.row) { jam.times++; jam.seconds += held; row.jammed += held - dt; jam.worst.push(m.row = { kind: e.kind, clock: Math.round(field.clock), at: [Math.round(p.x), Math.round(p.z)], away: Math.round(d) }); } else jam.seconds += dt;
        m.row.seconds = Math.round(held); m.row.wall = +Math.min(99, ...field.near(p.x, p.z).filter(b => !b.isDeck && b.state === 'intact').map(b => field.gap(b, p.x, p.z))).toFixed(1);
        row.jammed += dt; row.jamLongest = Math.max(row.jamLongest, held);
        jam.longest = Math.max(jam.longest, held);
      }
      for (const o of live) if (o.id < e.id && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < 4.5 && Math.abs(o.root.position.y - p.y) < 4) {
        const key = o.id + '-' + e.id, long = (pairs.get(key) ?? 0) + dt;
        pairs.set(key, long); jam.overlap += dt; row.overlap += dt; jam.overlapLongest = Math.max(jam.overlapLongest, long);
      }
    }
  }
  const side = e => e.kind === 'heavy' || e.kind === 'light' ? 'ground' : 'air';
  const fresh = () => ({ spawned: 0, killed: 0, retired: 0 });
  const rows = [];
  let row;
  function open(lap) { row = { lap, ground: fresh(), air: fresh(), seconds: 0, lastGround: field.clock, groundQuiet: 0, airQuiet: 0, lastAir: field.clock, jammed: 0, jamLongest: 0, overlap: 0 }; rows.push(row); }
  function count(e, name) {
    row[side(e)][name]++;
    if (name === 'spawned') row[side(e) === 'ground' ? 'lastGround' : 'lastAir'] = field.clock;
  }

  Object.assign(stage.fleet, fleet);
  globalThis.document = { body: { hasAttribute: () => false } };
  Object.assign(field, { seed, tour: { fight: true }, sees, travelYaw: () => tankRoot.rotation.y, onSpawn: () => count(enemies.at(-1), 'spawned') });

  // 맥이 바쁘면 벽시계에는 다른 프로그램에 밀린 시간이 섞인다. 게임 코드가 재는 시계도 이 스레드의 CPU 시간으로 바꾼다.
  const cpu = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
  const times = { tree: [], move: [], prepare: [], all: [] }, spent = { tree: 0, move: 0, prepare: 0 }, slow = [];
  function timed(name, call) { const run = field[call]; field[call] = (...args) => { const at = cpu(), out = run(...args); spent[name] += cpu() - at; return out; }; }
  /** 이번 틱에 쓴 시간을 적고 비운다. */
  function clockIn() {
    const all = spent.move + spent.prepare;
    times.all.push(all);
    if (all > 2) slow.push({ clock: +field.clock.toFixed(2), ms: +all.toFixed(2), ...Object.fromEntries(Object.entries(spent).map(([name, ms]) => [name, +ms.toFixed(2)])) });
    for (const name in spent) { if (spent[name]) times[name].push(spent[name]); spent[name] = 0; }
  }
  /** 한 번이라도 쓴 틱만 센다. */
  function summary(list) {
    list.sort((a, b) => a - b);
    const at = part => +(list[Math.min(list.length - 1, Math.floor(list.length * part))] ?? 0).toFixed(2);
    return { ticks: list.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1), over2: list.filter(ms => ms > 2).length };
  }

  let killAt = 0, viewYaw;
  /** 시점은 처음 방향을 유지한다. 길이 굽으면 카메라가 전차 뒤나 옆을 비춘다. */
  function look() {
    const p = tankRoot.position;
    viewYaw ??= tankRoot.rotation.y;
    camera.position.set(p.x - Math.sin(viewYaw) * 34, p.y + 20, p.z - Math.cos(viewYaw) * 34);
    camera.lookAt(p.x, p.y + 3, p.z);
    camera.updateMatrixWorld();
  }
  /** 적을 한 걸음 움직이고, 보이는 가장 가까운 적을 `killEvery` 초마다 하나씩 격파하고, 웨이브를 넘긴다. */
  function fight() {
    field.prepareSpawns();
    for (const e of enemies) if (e.alive) {
      if (e.isJet) {
        // 전투기는 지나간 뒤 떠난다.
        const p = e.root.position, t = tankRoot.position, a = field.clock * .6 + e.id;
        p.set(t.x + Math.sin(a) * 100, t.y + 40, t.z + Math.cos(a) * 100);
      } else field.moveEnemy(e, dt, field.clock * 1000);
    }
    if (field.clock >= killAt) {
      let near, best = Infinity;
      for (const e of enemies) if (e.alive) { const d = e.root.position.distanceTo(tankRoot.position); if (d < 148 && sees(e) && d < best) { best = d; near = e; } }
      if (near) { near.alive = false; count(near, 'killed'); wrecked.push({ spec: near.spec, until: field.clock + 10, e: near }); killAt = field.clock + killEvery; }
    }
    while (wrecked.length && wrecked[0].until < field.clock) release(wrecked.shift().e);
    const before = enemies.filter(e => e.alive);
    field.advanceWave(true);
    for (const e of before) if (!enemies.includes(e)) { count(e, 'retired'); release(e); }
    if (time) clockIn();
    watchJams();
    for (const [quiet, last] of [['groundQuiet', 'lastGround'], ['airQuiet', 'lastAir']]) row[quiet] = Math.max(row[quiet], field.clock - row[last]);
    return before;
  }
  /** 결과로 낼 값. */
  function report() {
    for (const r of rows) {
      for (const key of ['jammed', 'jamLongest', 'overlap']) r[key] = Math.round(r[key]);
      r.seconds = Math.round(r.seconds); r.groundQuiet = Math.round(r.groundQuiet); r.airQuiet = Math.round(r.airQuiet);
      delete r.lastGround; delete r.lastAir;
    }
    const alive = {};
    for (const e of enemies) alive[side(e)] = (alive[side(e)] ?? 0) + 1;
    return { alive, worker: { asked: workerStats.asked, built: workerStats.built, errors: workerStats.errors.slice(0, 3) }, rows, reused: stage.renew.count,
      jam: { ...jam, ...Object.fromEntries(['seconds', 'longest', 'ground', 'overlap', 'overlapLongest'].map(key => [key, Math.round(jam[key])])), worst: jam.worst.sort((a, b) => b.seconds - a.seconds).slice(0, 8) },
      ...time && { time: { ...Object.fromEntries(Object.entries(times).map(([name, list]) => [name, summary(list)])), slow: slow.sort((a, b) => b.ms - a.ms).slice(0, 12) } } };
  }
  return { field, tankRoot, enemies, side, rows, open, look, fight, report, start(half) {
    if (time) { performance.now = cpu; field.spawnTrace = { cost(name, at) { if (name in spent) spent[name] += cpu() - at; }, fail() {}, spawn() {} }; }
    wireRoads({ frame: { half } }, openWorker(), undefined, openWorker);
    if (time) { timed('move', 'moveEnemy'); timed('prepare', 'prepareSpawns'); }
  } };
}
