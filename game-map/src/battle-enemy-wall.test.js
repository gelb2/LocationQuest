// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 건물에 닿은 적과 앞이 막힌 적이 비켜 가는지 본다. 도로와 이동은 지도 코드를 그대로 쓴다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { deckReach } from './battle/bridge-route.js';
import { packNetwork } from './battle/road-net.js';
import { roadSpawns } from './battle/road-spawn.js';

const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, tankRoot = {}, camera = {}, crushedWrecks = [], enemies = [], enemyGroup = {}, fleet = { heavy: [], light: [], air: [], jet: [] };
  export const foeOf = () => undefined, seesFoe = e => field.sees(e), FCS_SPECS = { main: { minRange: 14, maxRange: 148 } };
  export const addEnemyInstance = () => {}, planFighterJetSortie = () => {}, spawnFighterJetSortie = () => {}, spawnSprite = () => {};
`);
const { field, late, tankRoot, enemies } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    if (/\/battle\/roads(\/[\w-]+)?\.js$/.test(context.parentURL) && (id.includes('game-mode/src/') || id.endsWith('/scene.js'))) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireRoads } = await import('./battle/roads.js').finally(() => hook.deregister());

const house = (west, north, east, south) => ({ state: 'intact', baseY: 0, h: 20, box: [west, north, east, south] });
const gap = ({ box: [w, n, e, s] }, x, z) => Math.hypot(Math.max(0, w - x, x - e), Math.max(0, n - z, z - s));

/** 길목 `nodes` 와 이음 `links` 로 된 동네. 전차는 `tank` 에 서 있다. */
function town({ nodes, links, houses = [], tank, sees = () => false }) {
  enemies.length = 0;
  for (const name in field) delete field[name];
  Object.assign(tankRoot, { position: new THREE.Vector3(tank[0], 0, tank[1]), rotation: new THREE.Euler() });
  late.steeringPolicy = { maxFwd: 8.4 };
  Object.assign(field, {
    seed: 2, clock: 0, tick: 0, stats: { lost: 0, stuck: 0, retired: 0, noSpawn: 0 }, tour: { fight: true }, sees,
    tiles: new Map([[0, { id: 0, houses: [], offset: [0, 0], data: { mobility: { roads: [], bridges: [] }, surface: { water: [] } } }]]),
    travelYaw: () => 0, driven: () => true, ready2: () => true, deckAt: () => undefined, deckReach: (p, deckY, free) => deckReach(field, p, deckY, free), water: () => 0, height: () => 0, land: () => 0, note() {}, onFall() {},
    cellOf: () => houses, near: (x, z, r, out = []) => { out.length = 0; for (const b of houses) if (gap(b, x, z) <= (r ?? 40)) out.push(b); return out; }, gap,
  });
  const net = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  wireRoads({ frame: { half: 480 } }, { postMessage({ id }) { if (id) this.onmessage({ data: { id, out: { heavy: structuredClone(net), light: structuredClone(net), civil: structuredClone(net) } } }); } });
  field.refreshRoads();
}
let seq = 1;
function enemy(kind, x, z, yaw, more) {
  const e = { id: seq++, kind, speed: kind === 'heavy' ? 1.6 : 5.6, standoff: kind === 'heavy' ? 76 : 44, alive: true, hullRock: 0, root: { visible: true, position: new THREE.Vector3(x, 0, z), rotation: new THREE.Euler(0, yaw, 0) }, ...more };
  enemies.push(e);
  return e;
}
// 45m 안은 쏘려고 멈추는 거리다.
const toTank = ({ root: { position: p } }) => Math.hypot(p.x - tankRoot.position.x, p.z - tankRoot.position.z);
/** 길로 돌아와 전차 쪽으로 가고 있는지. 길은 x = 0 이고 전차는 z = 190 이다. */
function back({ root: { position: p } }) {
  assert.ok(Math.abs(p.x) < 4 && p.z > 30, `길 밖 ${p.x.toFixed(1)}, ${p.z.toFixed(1)} 에 있다`);
}
/** 중전차가 제자리에서 반 바퀴 도는 데 3.5초 걸리고, 게임은 8초 동안 못 가면 막힘으로 센다. `rate` 는 초당 걸음 수다. 휴대폰의 30과 데스크톱의 60에서 모두 빠져나와야 한다. */
function run(seconds, rate, each) {
  let still = 0, longest = 0;
  const marks = enemies.map(({ root: { position: p } }) => ({ x: p.x, z: p.z, at: field.clock }));
  for (let i = 0; i < seconds * rate; i++) {
    field.clock += 1 / rate; field.tick++;
    enemies.forEach((e, k) => {
      field.moveEnemy(e, 1 / rate, 0);
      const p = e.root.position, m = marks[k];
      assert.ok(field.cellOf().every(b => gap(b, p.x, p.z) > 0), '건물 안으로 들어갔다');
      if (Math.hypot(p.x - m.x, p.z - m.z) > 1.5) { m.x = p.x; m.z = p.z; m.at = field.clock; }
      if (toTank(e) > 45) longest = Math.max(longest, still = field.clock - m.at);
    });
    each?.();
  }
  return longest;
}

for (const rate of [30, 60]) for (const kind of ['heavy', 'light']) {
  test(`초당 ${rate}걸음: 벽을 보고 선 ${kind} 이 돌아서 길로 간다`, () => {
    town({ nodes: [[0, 0], [0, 200], [0, -200]], links: [0, 1, 200, 0, 2, 200], houses: [house(4, -60, 40, 60)], tank: [0, 190] });
    const e = enemy(kind, 3.9, 0, Math.PI / 2), longest = run(40, rate);
    back(e);
    assert.ok(longest < 7, `${longest.toFixed(1)}초 동안 못 움직였다`);
  });
  test(`초당 ${rate}걸음: 건물 너머의 길로 가는 ${kind} 이 건물을 돌아간다`, () => {
    town({ nodes: [[0, 0], [0, 200], [0, -200]], links: [0, 1, 200, 0, 2, 200], houses: [house(4, -14, 24, 14)], tank: [0, 190] });
    const e = enemy(kind, 26, 0, 0), longest = run(60, rate);
    back(e);
    assert.ok(longest < 7, `${longest.toFixed(1)}초 동안 못 움직였다`);
  });
  test(`초당 ${rate}걸음: ㄷ자 건물 안쪽의 ${kind} 이 빠져나온다`, () => {
    town({ nodes: [[0, 0], [0, 200], [0, -200]], links: [0, 1, 200, 0, 2, 200], houses: [house(4, -16, 8, 16), house(8, 12, 26, 16), house(8, -16, 26, -12)], tank: [0, 190] });
    const e = enemy(kind, 14, 3, -Math.PI / 2), longest = run(70, rate);
    back(e);
    assert.ok(longest < 7, `${longest.toFixed(1)}초 동안 못 움직였다`);
  });
}

// 4번: 148m 안에 있어도 건물에 가리면 주포가 닿지 않는다.
test('건물에 가려 4초가 지난 적은 148m 안에서도 추격 속도로 오고, 보이면 제 속도로 돌아온다', () => {
  let shown = false;
  town({ nodes: [[0, 0], [0, 200], [0, -200]], links: [0, 1, 200, 0, 2, 200], tank: [0, 190], sees: () => shown });
  const e = enemy('heavy', 0, 60, 0, { standoff: 20 });
  run(3, 30);
  assert.equal(e.pace, 1, '가린 지 3초');
  run(2, 30);
  assert.ok(Math.abs(e.pace * e.speed - 1.5 * 8.4) < 1e-9, `가린 지 5초에 ${(e.pace * e.speed).toFixed(1)}m/s`);
  shown = true;
  run(1, 30);
  assert.equal(e.pace, 1, '보인다');
  shown = false;
  run(3, 30);
  assert.equal(e.pace, 1, '다시 가린 지 3초');
});

// 5번: 줄지어 온 적이 앞에 멈춘 적의 차체 속으로 들어가지 않는다.
const apart = () => {
  let least = Infinity;
  for (const a of enemies) for (const b of enemies) if (a.id < b.id) least = Math.min(least, Math.hypot(a.root.position.x - b.root.position.x, a.root.position.z - b.root.position.z));
  return least;
};
const straight = { nodes: [[0, 0], [0, 200], [0, -200]], links: [0, 1, 200, 0, 2, 200], tank: [0, 190] };
for (const rate of [30, 60]) test(`초당 ${rate}걸음: 멈춰 쏘는 중전차 뒤의 장갑차들이 겹치지 않고 옆으로 비켜 앞으로 간다`, () => {
  let least = Infinity;
  town({ ...straight, sees: e => e.kind === 'heavy' });
  enemy('heavy', -2.2, 120, 0);
  const followers = [enemy('light', -1.4, 100, 0), enemy('light', -1.4, 88, 0)];
  run(60, rate, () => { least = Math.min(least, apart()); });
  assert.ok(least >= 4.4, `가장 가까울 때 ${least.toFixed(1)}m`);
  for (const e of followers) assert.ok(e.root.position.z > 130, `${e.root.position.z.toFixed(1)} 에서 섰다`);
});
test('비켜 갈 틈이 없는 골목에서는 앞차를 지나친 뒤에 멈춘다', () => {
  town({ ...straight, sees: e => e.kind === 'heavy' || e.root.position.z > 119, houses: [house(-40, 60, -4, 150), house(4, 60, 40, 150)] });
  const first = enemy('heavy', 0, 120, 0), next = enemy('light', 0, 100, 0);
  run(60, 30);
  assert.ok(first.root.position.z < 121 && next.root.position.z > 124, `${next.root.position.z.toFixed(1)} 에서 섰다`);
  assert.ok(apart() >= 4.4, `${apart().toFixed(1)}m 로 겹쳐 섰다`);
});
test('트인 길에서 다른 적에게 둘러싸이면 뚫고 지나가지 않고, 길이 나면 다시 간다', () => {
  town({ ...straight, tank: [0, 190] });
  const e = enemy('heavy', 0, 40, 0), around = [[0, 48], [5, 41], [-5, 41], [0, 32]].map(([x, z]) => enemy('light', x, z, 0, { stationary: true }));
  const apart = () => { for (const o of around) { const d = o.root.position.distanceTo(e.root.position); assert.ok(d > 4.4, `${d.toFixed(1)}m 까지 겹쳤다`); } };
  run(20, 30, apart);
  for (const o of around) o.stationary = false;
  run(40, 30, apart);
  assert.ok(e.root.position.z > 100, `${e.root.position.z.toFixed(1)} 에서 섰다`);
});
// 폭 20m 다리 앞에서 무작위로 흩어져 달리는 전차를 쫓는다. 두 씨앗에서 여덟 대가 서로 앞차로 보고 끝까지 서 있었다.
for (const start of [111866, 286084]) test(`넓은 길에 몰린 여덟 대가 서로 기다리며 묶이지 않고, 겹치지도 않는다 (${start})`, () => {
  let s = start;
  const random = () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; };
  const nodes = Array.from({ length: 60 }, (_, i) => [0, i * 40 - 200]), links = nodes.slice(1).flatMap((_, i) => [i, i + 1, 40]);
  town({ nodes, links, tank: [6 - random() * 12, 0], sees: () => true });
  Object.assign(field, { driven: () => false, water: (x, z) => z > 150 ? 1 : 0, deckAt: (x, z) => z > 150 && Math.abs(x) < 10 ? {} : undefined });
  const p = tankRoot.position, drive = () => { p.z += 8.4 / 20; if (field.tick % 10 === 0) field.refreshRoads(1); };
  const kinds = Array.from({ length: 8 }, () => { const heavy = random() < .65; return { kind: heavy ? 'heavy' : 'light', speed: heavy ? 1.3 + random() * .3 : 4.9 + random() * .7, standoff: heavy ? 82 : 48, yaw: (random() - .5) * 3 }; });
  while (p.z < 230) { field.clock += 1 / 20; field.tick++; drive(); }
  for (const { kind, yaw, ...more } of kinds) {
    let x, z;
    do { x = random() * 18 - 9; z = 20 + random() * 50; } while (enemies.some(({ root: { position: q } }) => Math.hypot(q.x - x, q.z - z) < 7));
    enemy(kind, x, z, yaw, more);
  }
  let least = Infinity;
  const longest = run(40, 20, () => { drive(); least = Math.min(least, apart()); });
  assert.ok(longest < 13, `${longest.toFixed(1)}초 동안 못 움직였다`);
  assert.ok(least >= 4.4, `가장 가까울 때 ${least.toFixed(1)}m`);
});
// 전차가 막 지나간 세 갈래 길목에서 두 줄이 한 길로 들어간다. 서로를 앞차로 보고 바짝 붙은 뒤에야 여럿이 함께 우회로를 잡아 14초와 20초 동안 묶였다.
const forks = [
  { from: [[1, .026], [-.577, .817]], cars: [[1.4, 14.1, -1.8], [1.4, 27.5, -1.5], [1.6, 39.9, -1.2], [1.3, 51.6, -.9], [1.3, -11.2, 19.7], [1.4, -19.4, 31.3], [1.6, -27.5, 42.8], [1.6, -35.1, 53.6]] },
  { from: [[.917, .4], [-.7, .714]], cars: [[1.5, 19.7, 6.2], [1.4, 30.4, 10.9], [1.5, 39.7, 14.9], [1.5, 50.5, 19.6], [5.4, -11.5, 13.8], [1.6, -18.2, 21.7], [1.4, -28.1, 31.9], [1.4, -38.2, 42.1]] },
];
forks.forEach(({ from, cars }, k) => test(`옆길에서 온 줄과 한 길로 합쳐지는 적들이 묶이지 않고, 겹치지도 않는다 (${k + 1})`, () => {
  const out = [Math.sin(4.3), Math.cos(4.3)], nodes = [[0, 0]], links = [];
  for (const [x, z] of [...from, out]) for (let i = 1; i <= 30; i++) { nodes.push([x * i * 40, z * i * 40]); links.push(i === 1 ? 0 : nodes.length - 2, nodes.length - 1, 40); }
  town({ nodes, links, tank: out.map(v => v * 180), sees: () => true });
  field.driven = () => false;
  for (const [speed, x, z] of cars) {
    const heavy = speed < 2, [a, b] = from.reduce((p, q) => p[0] * x + p[1] * z > q[0] * x + q[1] * z ? p : q);
    enemy(heavy ? 'heavy' : 'light', x, z, Math.atan2(-a, -b), { speed, standoff: heavy ? 82 : 48 });
  }
  const p = tankRoot.position;
  let least = Infinity;
  const longest = run(60, 20, () => { p.x += out[0] * 8.4 / 20; p.z += out[1] * 8.4 / 20; if (field.tick % 10 === 0) field.refreshRoads(1); least = Math.min(least, apart()); });
  assert.ok(longest < 9, `${longest.toFixed(1)}초 동안 못 움직였다`);
  assert.ok(least >= 4.4, `가장 가까울 때 ${least.toFixed(1)}m`);
}));
// 굽은 길목을 도는 앞차와 뒤차는 앞길의 방향이 다르다. 뒤차가 앞차를 옆길에서 온 적으로 보면 길목마다 줄이 선다.
test('굽은 길에서 앞차를 따라가는 적은 길목에서 기다리지 않는다', () => {
  const out = [Math.sin(1.9), Math.cos(1.9)], nodes = [[0, 0]], links = [];
  for (const [x, z] of [[0, -1], out]) for (let i = 1; i <= 30; i++) { nodes.push([x * i * 40, z * i * 40]); links.push(i === 1 ? 0 : nodes.length - 2, nodes.length - 1, 40); }
  town({ nodes, links, tank: out.map(v => v * 180), sees: () => true });
  field.driven = () => false;
  for (let k = 0; k < 6; k++) enemy('heavy', 0, -8 - k * 11, 0, { speed: 1.5, standoff: 82 });
  const p = tankRoot.position;
  let waits = 0;
  run(30, 20, () => { p.x += out[0] * 8.4 / 20; p.z += out[1] * 8.4 / 20; if (field.tick % 10 === 0) field.refreshRoads(1); waits += enemies.filter(e => e.nav?.gave).length; });
  assert.equal(waits, 0);
});
test('다리 위의 적은 바로 아래 땅에 선 적을 앞차로 보지 않는다', () => {
  town({ ...straight, tank: [0, 190] });
  Object.assign(field, { height: (x, z, y = 0) => y > 10 ? 20 : 0 });
  tankRoot.position.y = 20;
  const above = enemy('heavy', 0, 0, 0), below = enemy('heavy', 0, 24, 0, { stationary: true });
  above.root.position.y = 20;
  run(20, 30);
  assert.ok(above.root.position.z > 30 && Math.abs(above.root.position.x) < 4, `${above.root.position.x.toFixed(1)}, ${above.root.position.z.toFixed(1)} 까지 갔다`);
  assert.equal(above.nav.aside.length, 0, '아래에 선 적을 비켜 갔다');
  assert.equal(below.root.position.y, 0);
});
test('길 끝에 온 적들은 한 자리에 겹치지 않고 줄을 선다', () => {
  town(straight);
  for (let i = 0; i < 5; i++) enemy(i % 2 ? 'light' : 'heavy', -1.4, 120 - i * 14, 0);
  let least = Infinity;
  run(90, 30, () => { least = Math.min(least, apart()); });
  assert.ok(least >= 4.4, `가장 가까울 때 ${least.toFixed(1)}m`);
});

// 전차가 도로에서 떨어진 건물 사이에 서도 적이 도로 끝에 줄만 서지 않는다.
const block = [house(8, 80, 60, 84), house(8, 84, 12, 140), house(20, 100, 60, 104), house(20, 104, 24, 140), house(56, 84, 60, 140)];
const sight = e => Math.hypot(e.root.position.x - 40, e.root.position.z - 130) < 32;
for (const rate of [30, 60]) test(`초당 ${rate}걸음: 도로에서 떨어진 골목 안의 전차까지 중전차와 장갑차가 들어온다`, () => {
  town({ ...straight, houses: block, tank: [40, 130], sees: sight });
  // 남쪽은 트여 있다. 길은 x = 0 이고 전차는 40m 떨어져 있다.
  const all = [enemy('heavy', 0, 0, 0), enemy('light', 0, -20, 0), enemy('light', 0, -40, 0)];
  let least = Infinity;
  run(90, rate, () => { least = Math.min(least, apart()); });
  assert.ok(sight(all[0]) || sight(all[1]) || sight(all[2]), all.map(e => Math.round(toTank(e)) + 'm').join(', ') + ' 남기고 섰다');
  assert.ok(least >= 4.4, `가장 가까울 때 ${least.toFixed(1)}m`);
  // 앞에서 쏘던 적이 부서지면 다음 적이 온다.
  for (let i = 0; i < 2; i++) { enemies.splice(enemies.findIndex(sight), 1); run(40, rate); assert.ok(enemies.some(sight), `${i + 2}번째 적이 오지 않았다`); }
});
test('전차가 골목에서 옮겨 가면 새 자리로 다시 온다', () => {
  town({ ...straight, houses: block, tank: [40, 130], sees: () => false });
  const e = enemy('light', 0, 0, 0);
  run(60, 30);
  assert.ok(toTank(e) < 15, `${Math.round(toTank(e))}m 남기고 섰다`);
  tankRoot.position.set(40, 0, 60);
  run(60, 30);
  assert.ok(toTank(e) < 15, `옮긴 뒤 ${Math.round(toTank(e))}m 남기고 섰다`);
});
test('사방이 막힌 마당의 전차에는 다가가지 못하고 길 끝에 선다', () => {
  town({ ...straight, houses: [house(20, 80, 60, 84), house(20, 84, 24, 140), house(56, 84, 60, 140), house(20, 140, 60, 144)], tank: [40, 110], sees: () => false });
  const e = enemy('light', 0, 0, 0);
  run(60, 30);
  assert.ok(Math.abs(e.root.position.x) < 4 && Math.abs(e.root.position.z - 110) < 12, [e.root.position.x, e.root.position.z].map(Math.round).join());
});

// 다리가 갈라지는 곳에서는 오른쪽 차로가 상판 밖으로 나간다.
for (const [name, edge] of [['차로만 물 위로 나가는', () => -1], ['상판이 어긋나 길이 끊기는', z => z < 80 ? -3 : 2]]) for (const kind of ['heavy', 'light']) test(`${name} 다리에서 ${kind} 이 서지 않고 건넌다`, () => {
  town({ ...straight, tank: [0, 190] });
  const wet = z => z > 60 && z < 100, on = (x, z) => !wet(z) || x > edge(z) && x < edge(z) + 9;
  Object.assign(field, { water: (x, z) => wet(z) ? 1 : 0, deckAt: (x, z) => wet(z) && on(x, z) ? {} : undefined });
  const e = enemy(kind, 0, 20, 0), longest = run(60, 30, () => assert.ok(on(e.root.position.x, e.root.position.z), '물 위로 나갔다'));
  assert.ok(e.root.position.z > 130, `${e.root.position.z.toFixed(1)} 에서 섰다`);
  assert.ok(longest < 5, `${longest.toFixed(1)}초 동안 못 움직였다`);
});
// 전차가 도로망의 길에서 7m 옆을 달리면 자취와 도로가 나란하고 길이가 거의 같다. 전차가 도로를 비스듬히 오가 어느 쪽이 짧은지는 자꾸 바뀐다.
for (const kind of ['heavy', 'light']) test(`자취와 도로가 나란해도 ${kind} 이 둘 사이를 오가지 않는다`, () => {
  const nodes = Array.from({ length: 40 }, (_, i) => [0, i * 40 - 200]), links = nodes.slice(1).flatMap((_, i) => [i, i + 1, 40]);
  town({ nodes, links, tank: [-7, 0] });
  const p = tankRoot.position;
  const drive = () => { p.z += 8.4 / 30; p.x = -7 + 2 * Math.sin(p.z / 25); if (field.tick % 15 === 0) field.refreshRoads(); };
  while (p.z < 240) { field.clock += 1 / 30; field.tick++; drive(); }
  const e = enemy(kind, -2, 20, 0), q = e.root.position;
  let side = q.x < -4.5, turns = 0;
  run(60, 30, () => {
    drive();
    // 도로 차로는 -2 안팎, 자취는 -5보다 왼쪽이다.
    if (side ? q.x > -3 : q.x < -6) { side = !side; turns++; }
  });
  assert.ok(turns <= 1, `${turns}번 옮겼다`);
});
test('도로로 가던 적이 곁에 있는 자취의 첫머리로 되돌아가지 않는다', () => {
  // 전차는 도로를 따라가다 z = 100 에서 도로망이 없는 옆으로 빠져나갔다.
  town({ nodes: [[0, -200], [0, 0], [0, 200]], links: [0, 1, 200, 1, 2, 200], tank: [0, 0] });
  const p = tankRoot.position;
  for (; p.z < 100; p.z += 4) field.refreshRoads();
  for (; p.x < 300; p.x += 4) field.refreshRoads();
  field.clock += 1;
  for (const trailing of [undefined, false, true]) {
    const { points } = field.roadTo('heavy', { x: 0, y: 0, z: 15 }, trailing);
    assert.ok(points.every(([, z]) => z > 8), `앞서 고른 쪽 ${trailing}: ${JSON.stringify(points.slice(0, 4))}`);
  }
});
