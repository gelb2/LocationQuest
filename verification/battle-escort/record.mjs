// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
// 호위전차의 이동(game-mode/src/escort/move.js)을 난수를 고정한 스물한 장면에서 돌리고 5초마다 네 대의 자리와 판단을 적는다.
// 다시 적기: node verification/battle-escort/record.mjs
// 땅·물·다리·건물·길은 이 파일의 작은 동네가 대신한다. 물에 드는 규칙과 길 위의 자리는 게임의 함수를 쓴다.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import { packNetwork } from '../../game-map/src/battle/road-net.js';
import { configureEscortRoads } from '../../game-mode/src/escort/march/road-port.js';
import { createFord, fordPace, fordPhase, restFord, waterUnder } from '../../game-map/src/battle/ford.js';
import { crossing } from '../../game-map/src/battle/navigation-graph.js';
import { nearbyRoadSpawns, roadSpawns } from '../../game-map/src/battle/road-spawn.js';
import { createMarch } from '../../game-mode/src/escort/move.js';

configureEscortRoads({ createFord, restFord, fordPace, waterUnder, nearbyRoadSpawns, crossing });

const dt = 1 / 30, seats = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/**
 * 한 장면. `drive(초)` 는 우리 전차의 [빠르기, 방향], `river` 는 강이 흐르는 z 의 [처음, 끝], `bridge` 는 다리가 놓인 x, `breaks` 는 그 다리가 끊기는 초,
 * `block` 은 건물을 놓을 [x, z, 반너비] 목록, `blind` 는 화면 밖인 초의 [처음, 끝], `roads` 는 길을 받는 초, `lose` 와 `drop` 은 부서지거나 떨어지는 때, `start` 는 네 대가 처음 선 자리, `edge` 는 땅을 받은 반지름, `tough` 는 건물을 미는 초, `cliff` 는 땅이 2.2m 올라서는 x, `jump` 는 우리 전차를 옮기는 [초, x, z] 다.
 */
function play({ name, seed, seconds, drive, at = [0, 0], river, bridge, breaks = Infinity, block = [], blind = [0, 0], roads = 0, detour = 300, fight = () => false, hill = 0, lose = () => false, drop = () => false, start, edge = 900, tough = 3, cliff, jump }) {
  let s = seed, draws = 0, clock = 0;
  const native = Math.random, out = [];
  Math.random = () => { draws++; return (s = s * 48271 % 2147483647) / 2147483647; };
  let hash = createHash('sha256'), told = {};
  const say = (what, ...a) => { told[what] = (told[what] ?? 0) + 1; hash.update(JSON.stringify([what, a])); };
  const inRiver = z => river && z > river[0] && z < river[1];
  const deck = (x, z) => river && bridge !== undefined && clock < breaks && Math.abs(x - bridge) < 7 && z > river[0] - 12 && z < river[1] + 12;
  const ground = (x, z) => inRiver(z) ? -4 : hill * Math.max(0, Math.min(1, (z - 60) / 8)) + (x > cliff ? 2.2 : 0);
  const houses = block.map(([x, z, half], id) => ({ id, x, z, half, baseY: ground(x, z), h: 14, hp: tough, state: 'intact' }));
  const nodes = [[0, -400], [0, 0], [0, 150], [detour, 150], [detour, 400], [0, 400], [-60, 0]], links = [0, 1, 400, 1, 2, 150, 2, 3, 300, 3, 4, 250, 4, 5, 300, 1, 6, 60], road = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  const tank = { position: { x: at[0], y: 0, z: at[1] }, rotation: { y: 0 } };
  const field = {
    clock: 0, ford: createFord(), get networks() { return clock >= roads ? { heavy: road, light: road } : undefined; }, roadsReady: () => clock >= roads,
    ready2: (x, z) => Math.hypot(x, z) < edge, water: (x, z) => inRiver(z) ? 1 : 0, waterBody: (x, z) => inRiver(z) ? 1 : 0,
    deckAt: (x, z, y) => deck(x, z) && y > -1.6 ? { y: 1 } : undefined,
    height(x, z, y) { return field.deckAt(x, z, y) ? 1 : ground(x, z); },
    gap: (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.half), Math.max(0, Math.abs(z - b.z) - b.half)),
    touch: (b, x, z) => [Math.max(b.x - b.half, Math.min(b.x + b.half, x)), Math.max(b.z - b.half, Math.min(b.z + b.half, z))],
    near(x, z, r, found) { found.length = 0; for (const b of houses) if (field.gap(b, x, z) < r) found.push(b); return found; },
    unseen: p => clock > blind[0] && clock < blind[1] && Math.hypot(p.x - tank.position.x, p.z - tank.position.z) > 25,
    roadTo(kind, p) {
      say('길 찾기', kind, p.x, p.z);
      if (clock < roads || kind === 'heavy' && p.x < 0) return;
      const { x, z } = tank.position, over = river && (p.z < river[0]) !== (z < river[0]);
      const points = over && !deck(0, river[0]) ? [[0, p.z], [detour, 150], [detour, 400], [0, 400], [x, z]] : [[0, p.z], [0, z], [x, z]];
      return { points, metres: points.reduce((sum, q, i) => i ? sum + Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) : 0, 0) };
    },
    lanePath: points => points,
    seat(unit, dt) {
      const p = unit.root.position, wet = !field.deckAt(p.x, p.z, p.y + .5) && inRiver(p.z);
      unit.fall = Boolean(unit.fallUntil > clock);
      unit.ford.phase = fordPhase(unit.ford.phase, wet, dt); unit.ford.wet = Boolean(wet);
      p.y = field.height(p.x, p.z, p.y + .5);
    },
    breakInto(b, dt, dir, contact) { say('민다', b.id, dir.x, dir.z, contact.x, contact.y, contact.z); b.hp -= dt; if (b.hp > 0) return false; b.state = 'fallen'; return true; },
  };
  const foe = (id, kind, x, z) => ({ id, kind, alive: true, root: { visible: true, position: { x, y: ground(x, z), z } } });
  const enemies = [foe(0, 'ground', at[0] + 12, at[1] + 30), foe(1, 'air', at[0], at[1] + 20), foe(2, 'ground', at[0] - 15, at[1] + 70)];
  const units = seats.map(([x, z], id) => ({
    id, live: true, post: { x, z }, root: { position: new Vector3(start?.[id][0] ?? at[0] + x * 18, start?.[id][2] ?? 0, start?.[id][1] ?? at[1] + z * 18), rotation: { y: 0 } }, guns: [{ target: undefined }], ford: createFord(), shape: { roll: (l, r) => say('궤도', l, r) },
    speed: 0, way: 'wait', goalX: 0, goalZ: 0, step: 0, thinkAt: 0, forceUntil: 0, roadAt: 0, roadX: 0, roadZ: 0, road: null, lostFor: 0, reformAt: 0, markAt: 0, markX: 0, markZ: 0, roadLong: 0, wade: false, ashore: false, chasing: false, shapeOf: null, swung: 0, vx: 0, vz: 0, pushing: -9, reach: 16, aside: 0, gait: 1,
  }));
  const march = createMarch({ field, tank, enemies, units, policy: { maxFwd: 9 } });
  const row = label => {
    const n = v => v.toFixed(1), ways = units.map(u => `${u.way}${u.ashore ? '+' : ''}${u.ford.phase > 0 ? '~' : ''}(${n(u.root.position.x)},${n(u.root.position.z)} ${n(u.speed)})`).join(' ');
    out.push(`${name} ${label} | ${hash.digest('hex').slice(0, 12)} 난수 ${draws} 전차(${n(tank.position.x)},${n(tank.position.z)}) ${ways} ${Object.entries(told).map(([key, count]) => key + count).join(' ')}`);
    hash = createHash('sha256'); told = {};
  };
  try {
    for (let frame = 1; frame <= seconds * 30; frame++) {
      field.clock = clock = frame * dt;
      const [speed, yaw] = drive(clock), p = tank.position;
      tank.rotation.y = yaw; p.x += Math.sin(yaw) * speed * dt; p.z += Math.cos(yaw) * speed * dt;
      if (frame === jump?.[0] * 30) { p.x = jump[1]; p.z = jump[2]; }
      p.y = field.height(p.x, p.z, p.y + .5);
      field.ford.phase = fordPhase(field.ford.phase, waterUnder(field, [], p.x, p.z, p.y, yaw) > 0, dt);
      for (const unit of units) {
        unit.guns[0].target = fight(clock) && unit.id === 1 ? enemies[0] : undefined;
        if (lose(clock, unit.id) && unit.live) { unit.live = false; }
        if (drop(clock, unit.id)) unit.fallUntil = clock + 1;
      }
      march.track(dt);
      for (const unit of units) {
        if (unit.live) march.step(unit, dt);
        else if (frame % 15 === 0) { const seat = { at: new Vector3(), heading: 0 }, ok = march.stand(unit, seat); say('설 자리', unit.id, ok, seat.at.x, seat.at.y, seat.at.z, seat.heading); if (ok && clock > 20) { unit.root.position.copy(seat.at); unit.root.rotation.y = seat.heading; unit.live = true; unit.way = 'wait'; } }
        const { x, y, z } = unit.root.position;
        hash.update([x, y, z, unit.root.rotation.y, unit.speed, unit.way, unit.goalX, unit.goalZ, unit.step, unit.wade, unit.ashore, unit.coast, unit.swung, unit.vx, unit.vz, unit.forceUntil, unit.lostFor, unit.pushing, unit.ford.phase, unit.ford.ahead, unit.roadAt].join());
      }
      for (const { root } of enemies) hash.update(root.position.x + ',' + root.position.z);
      if (frame % 150 === 0) row(`${frame / 30}초`);
      if (frame === seconds * 24) { march.reset(); row('다시 시작'); }
    }
  } finally { Math.random = native; }
  return out;
}

const turnBy = (list, t) => { let last = list[0]; for (const each of list) if (t >= each[0]) last = each; return [last[1], last[2] * Math.PI / 180]; };
const town = []; for (let x = -3; x <= 3; x++) for (let z = 0; z < 7; z++) if (x) town.push([x * 26, z * 26, 7]);
// 집, 강, 다리, 절벽과 길을 씨앗마다 다르게 놓은 동네.
function wild(seed) {
  let s = seed;
  const dice = () => (s = s * 16807 % 2147483647) / 2147483647, block = [], legs = [[0, 6, 0]], river = dice() < .7 ? [120, 150 + 60 * dice()] : undefined;
  for (let i = 0; i < 26; i++) { const x = -110 + 220 * dice(), z = -20 + 420 * dice(); if (Math.hypot(x, z) > 16 && !(river && z > river[0] - 12 && z < river[1] + 12)) block.push([x, z, 4 + 8 * dice()]); }
  for (let t = 4; t < 60; t += 3 + 5 * dice()) legs.push([t, dice() < .25 ? 0 : 4 + 14 * dice(), 90 * Math.round(4 * dice()) * (dice() < .4 ? 1 : 0) + 25 * (dice() - .5)]);
  const gone = 10 + 30 * dice(), lost = Math.floor(4 * dice());
  return { name: `동네 ${seed}`, seed, seconds: 60, drive: t => turnBy(legs, t), block, river, bridge: 0, breaks: dice() < .5 ? 60 * dice() : undefined, detour: 60 + 240 * dice(), cliff: dice() < .6 ? 30 * dice() : undefined, tough: 1 + 8 * dice(),
    blind: [15, 15 + 40 * dice()], roads: 12 * dice(), fight: t => t % 20 > 8, lose: (t, id) => t > gone && t < gone + .1 && id === lost, jump: dice() < .5 ? [Math.round(20 + 20 * dice()), 40 * dice(), 380 * dice()] : undefined };
}
export const scenes = () => [
  ...[101, 211, 307, 401, 503, 601, 701, 809, 907, 1009, 1103, 1201].map(wild),
  { name: '거리', seed: 5, seconds: 60, drive: t => turnBy([[0, 0, 0], [6, 8, 0], [22, 0, 0], [30, 8, 90], [36, 3, 180], [50, 0, 180]], t), block: town, fight: t => t > 24 && t < 48 },
  { name: '다리', seed: 13, seconds: 70, drive: t => turnBy([[0, 9, 0], [36, 0, 0], [46, 9, 180], [60, 0, 180]], t), river: [120, 200], bridge: 0, breaks: 24, fight: t => t > 40 },
  { name: '도하', seed: 17, seconds: 60, drive: t => turnBy([[0, 8, 0], [44, 0, 0]], t), at: [60, 0], river: [70, 150], bridge: 0, detour: 90, hill: 2 },
  { name: '갇힘', seed: 23, seconds: 80, drive: t => turnBy([[0, 0, 0], [3, 14, 0], [28, 0, 0], [40, 6, 270], [55, 0, 270]], t), block: [[0, 45, 16], [36, 45, 16], [-36, 45, 16], [72, 45, 16], [-72, 45, 16]], blind: [25, 60], roads: 12, hill: 5 },
  { name: '잃음', seed: 31, seconds: 60, drive: t => turnBy([[0, 3, 0], [15, 0, 0], [30, 7, 200], [50, 0, 200]], t), at: [100, -40], block: [[118, -20, 6], [82, -20, 6]], roads: 10, fight: t => t > 5, lose: (t, id) => t > 8 && t < 8.1 && id > 1 || t > 34 && t < 34.1 && id === 0, drop: (t, id) => t > 3 && t < 3.1 && id === 2 },
  { name: '다리 밑', seed: 37, seconds: 60, drive: t => turnBy([[0, 9, 0], [28, 0, 0], [40, 9, 180], [52, 0, 180]], t), at: [0, 90], river: [120, 200], bridge: 0, start: [[14, 150, -4], [3, 165, -4], [-16, 160, -4], [0, 175, -4]] },
  { name: '강 건너', seed: 53, seconds: 70, drive: t => turnBy([[0, 12, 0], [30, 0, 0], [45, 12, 0], [60, 0, 0]], t), at: [0, 60], river: [120, 200], bridge: 0, block: [[14, 40, 8], [-14, 40, 8], [0, 22, 8]], start: [[0, 40], [-60, 20], [60, 20], [0, 5]], tough: 9, breaks: 9, lose: (t, id) => t > 38 && t < 38.1 && id > 1 },
  { name: '놓침', seed: 61, seconds: 60, drive: t => turnBy([[0, 24, 0], [16, 0, 0], [30, 14, 90], [45, 0, 90]], t), block: [[0, 34, 9], [20, 34, 9], [-20, 34, 9], [40, 34, 9], [-40, 34, 9], [60, 34, 9], [-60, 34, 9]], tough: 900, blind: [8, 40], roads: 0, start: [[0, 12], [18, 10], [-18, 10], [0, -10]] },
  { name: '끝자락', seed: 71, seconds: 50, drive: t => turnBy([[0, 10, 0], [20, 0, 0], [26, 6, 90], [40, 0, 0]], t), at: [30, 100], edge: 300, lose: (t, id) => t > 22 && t < 22.1 && id < 3 },
].flatMap(play).join('\n') + '\n';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), scenes());
