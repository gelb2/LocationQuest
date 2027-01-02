// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 민간 차량의 운전. 길 선에 탄 차는 앞차와의 간격으로 속도를 정하고(IDM), 길에서 풀린 차는 방향마다 위험과 관심을 적어 고른다(컨텍스트 스티어링). 우회로는 A* 로 찾는다.
// 1/30초 고정 간격으로 셈하고 난수는 차 번호와 씨앗에서만 뽑아, 같은 씨앗이면 같은 자리에 선다.
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { driverActs } from './driver-acts.js';
import { go } from './driver-car.js';
import { driverDetour } from './driver-detour.js';
import { lanesOf } from './driver-lanes.js';
import { driverMotion, ride } from './driver-motion.js';
import { driverSight } from './driver-sight.js';
import { driverWrecks } from './driver-wrecks.js';
import { hooks } from './hooks.js';
import { randomOf, rules, wrap } from './driving.js';

const { hypot, max } = Math;

export function wireDrivers() {
  const crews = new Map(), { seed } = field, wrecks = driverWrecks(), sight = driverSight(), route = driverDetour(sight, wrecks.list);
  const actions = driverActs(sight, driverMotion(sight), route, wrecks);
  let active = [], shocks = [], tick = 0, left = 0, tankWas;

  // 전투가 화면에 있는 동안만 운전한다. 투입할 때마다 번호가 하나 오르고, 탐색에서는 지도가 시각으로 차를 옮긴다.
  let shift = 0;
  /** 조각 하나의 차들. 지도의 차(world-real/traffic.js)가 `seconds` 에 있던 자리에서 이어받는다. 씨앗을 고정한 검사는 늘 같은 자리에서 시작한다. */
  function muster({ tile, lanes, routes, cars, kindOf, seconds }) {
    const at = field.seeded ? 0 : seconds;
    return cars.map((car, i) => {
      // 탐색의 교통(world-real/traffic-flow.js)이 세운 자리와 속도를 잇는다. 아직 달리지 않았거나 씨앗을 고정한 검사는 시각으로 구한다.
      // 길 밖에서 들어갈 자리를 기다리던 차(`off`)는 태우지 않는다. 길의 처음에 세우면 다른 차와 겹친다.
      const ridden = !field.seeded && car.s !== undefined;
      const name = tile.id + ':' + i, c = { name, tile, kind: kindOf(i), color: car.color, paint: car.paint, lane: lanes[routes.indexOf(car.route)], s: ridden ? car.s : (car.start + at * car.speed) % car.route.length, want: car.speed, v: ridden ? car.v : car.speed, part: 1, random: randomOf(name, seed), state: 'drive', timer: 0, jam: 0, seen: Infinity, seenV: 0, pass: 0, off: [0, 0, 0], x: 0, z: 0, y: 0, yaw: 0, pitch: 0, steer: 0, gear: 1, gone: ridden && car.off ? true : wrecks.isGone(tile, i), index: i };
      ride(c, 0); c.was = [c.x, c.y, c.z, c.yaw, c.pitch];
      return c;
    });
  }
  const drive = (tile, seconds = 0) => {
    const crew = crewOf(tile);
    crew.seconds = seconds;
    if (crew.shift !== shift) { crew.shift = shift; crew.list = muster(crew); }
    return crew;
  };
  const crewOf = tile => { const known = crews.get(tile.id); return known?.cars === tile.traffic.cars ? known : hire(tile); };
  /** 조각의 길과 울타리를 읽어 둔다. 차는 투입한 뒤 처음 물을 때 태운다. */
  function hire(tile) {
    const { routes, cars, kindOf } = tile.traffic, [ox, oz] = tile.offset;
    crews.get(tile.id)?.unfence();
    const crew = { tile, lanes: lanesOf(tile.offset, routes), routes, cars, kindOf, seconds: 0, shift: 0, list: [], unfence: sight.fence(tile) };
    crews.set(tile.id, crew);
    /** 두 걸음 사이의 자리. 사라진 차는 거짓이다. */
    crew.pose = (i, model) => {
      const c = crew.list[i], t = left / rules.step;
      if (c.gone) return false;
      const [x, y, z, yaw, pitch] = c.was;
      model.position.set(x + (c.x - x) * t - ox, y + (c.y - y) * t, z + (c.z - z) * t - oz);
      model.rotation.set(0, yaw + wrap(c.yaw - yaw) * t, pitch + (c.pitch - pitch) * t, 'YZX');
      return true;
    };
    return crew;
  }
  function advance() {
    tick++;
    const { x: tx, z: tz } = tankRoot.position, dt = rules.step, all = [];
    let tankSpeed = tankWas ? [(tx - tankWas[0]) / dt, (tz - tankWas[1]) / dt] : [0, 0];
    if (hypot(...tankSpeed) > 40) tankSpeed = [0, 0];
    tankWas = [tx, tz];
    for (const crew of crews.values()) if (crew.shift === shift) for (const c of crew.list) if (!c.gone) { c.away = hypot(c.x - tx, c.z - tz); if (c.away < 700) all.push(c); }
    active = all.filter(c => c.away < rules.far || c.state !== 'drive');
    const blocks = [{ x: tx, z: tz, r: 9, stand: rules.tankStand }];
    for (const e of enemies) if (e.kind !== 'air' && e.root.parent && e.root.visible) blocks.push({ x: e.root.position.x, y: e.root.position.y, z: e.root.position.z, r: 5, stand: rules.enemyStand, body: 5.5, enemy: e.alive });
    if (field.squad) for (const u of field.squad.units) if (u.live) blocks.push({ x: u.root.position.x, y: u.root.position.y, z: u.root.position.z, r: 5, stand: rules.enemyStand, body: 5.5, enemy: true });
    for (const w of wrecks.list) if (hypot(w.x - tx, w.z - tz) < 320) blocks.push({ x: w.x, z: w.z, r: 2.6, stand: 5, body: 2.8 });
    sight.watch(active, blocks);
    actions.begin(active, tankSpeed);
    const loud = shocks; shocks = [];
    for (const c of all) {
      c.was = [c.x, c.y, c.z, c.yaw, c.pitch];
      const close = c.away < rules.far || c.state !== 'drive';
      if (close && c.state !== 'fall') {
        if (c.away < 9 && field.under(c.x, c.z, 1.1, c.y)) { if (c.state === 'charge') wrecks.burst(c, true); else wrecks.crushed(c, true); continue; }
        if (sight.trodden(c)) { wrecks.crushed(c, false); continue; }
        const blow = loud.find(s => s.scale >= .9 && hypot(s.x - c.x, s.z - c.z) < 5);
        if (blow) { wrecks.burst(c, false); continue; }
        const scare = loud.find(s => hypot(s.x - c.x, s.z - c.z) < rules.shock);
        if (scare) actions.alarm(c, scare.x, scare.z);
        else if (c.away < rules.scared && c.state !== 'panic') actions.alarm(c, tx, tz);
        for (const b of field.cellOf(c.x, c.z)) if (b.isDeck && b.state !== 'intact' && c.y > b.deckY - 2.5 && field.gap(b, c.x, c.z) === 0) { c.drop = 0; go(c, 'fall'); break; }
      }
      actions.acts[c.state](c, dt, tick, close);
      c.was ??= [c.x, c.y, c.z, c.yaw, c.pitch];
    }
    wrecks.step(tx, tz);
  }
  const cost = { last: 0, most: 0, sum: 0, n: 0 };
  Object.assign(field, {
    /** 폭발과 붕괴를 차들에 알린다. */
    shock(x, z, scale) { if (scale >= .5) shocks.push({ x, z, scale }); },
    updateDrivers(dt) {
      const began = performance.now();
      left += dt;
      while (left >= rules.step) { left -= rules.step; advance(); }
      cost.last = performance.now() - began; cost.most = max(cost.most, cost.last); cost.sum += cost.last; cost.n++;
    },
    /** 투입할 때 부른다. 조각마다 지금 보이는 자리에서 이어받는다. */
    startDrivers() { hooks.drive = drive; shift++; shocks.length = 0; left = 0; tankWas = undefined; },
    /** 탐색으로 나갈 때 부른다. */
    restDrivers() { hooks.drive = undefined; },
    /** 조각의 차가 섰다. 투입하는 순간 몰리지 않게 길과 울타리를 미리 읽어 둔다. */
    joinDrivers(tile) { crewOf(tile); },
    closeDrivers(tile) { crews.get(tile.id)?.unfence(); crews.delete(tile.id); },
    restoreDrivers() { wrecks.reset(); shocks = []; tick = 0; left = 0; tankWas = undefined; for (const crew of crews.values()) if (crew.shift === shift) crew.list = muster(crew); },
    drivers: { cost, rules, all: () => [...crews.values()].flatMap(({ list }) => list), active: () => active, go, alarm: actions.alarm, wrecks: wrecks.list, searched: route.searched },
  });
}
