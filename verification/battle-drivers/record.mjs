// 정본: [민간 차량](../../design/BATTLE-CANON.md#민간-차량)
// 민간 차량의 운전(game-map/src/battle/drivers.js)을 바둑판 길에서 돌리고 1초마다 값을 적는다.
// 다시 적기: node verification/battle-drivers/record.mjs
// 길 묶음과 길 찾기는 실제 구현을 쓴다. 땅, 다리, 물은 정해 둔 식으로 답하고 눌린 차와 연기는 부른 차례와 값을 적는다.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { rules } from '../../game-map/src/battle/driving.js';
import { hooks } from '../../game-map/src/battle/hooks.js';
import { packNetwork, roadNetwork } from '../../game-map/src/battle/road-net.js';

export const read = text => new Map(text.trimEnd().split('\n').map(line => [line.slice(0, line.indexOf(' |')), line]));
const stubs = new Map(Object.entries({
  'field/hook': 'export const field = {}', 'enemies/assets': 'export const enemies = []',
  'tank/hull': 'export const tankRoot = { rotation: { y: 0 }, position: { x: 0, y: 0, z: 0 } }',
}));
const stub = key => 'data:text/javascript,' + encodeURIComponent(stubs.get(key));
const block = 90, size = 5, { hypot, sin } = Math;

/** 90m 바둑판 길. 길마다 오가는 차로가 이웃한 번호다. */
function streets(ox) {
  const routes = [], line = (from, to) => {
    const length = hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(length / 15), dx = (to[0] - from[0]) / length, dz = (to[1] - from[1]) / length;
    const points = Array.from({ length: n + 1 }, (_, i) => { const x = from[0] + dx * length * i / n - dz * 1.8, z = from[1] + dz * length * i / n + dx * 1.8; return { x, y: land(x + ox, z), z }; });
    routes.push({ points, marks: points.map((_, i) => length * i / n), length });
  };
  const far = block * (size - 1);
  for (let i = 0; i < size; i++) for (const [a, b] of [[[0, i * block], [far, i * block]], [[i * block, 0], [i * block, far]]]) { line(a, b); line(b, a); }
  return routes;
}
const land = (x, z) => sin(x / 60) + z / 80;
function network() {
  const nodes = [], links = [], step = 15, n = block / step * (size - 1), ids = new Map();
  const node = (x, z) => { const key = x + ',' + z; if (!ids.has(key)) ids.set(key, nodes.push([x, z]) - 1); return ids.get(key); };
  for (let i = 0; i < size; i++) for (let k = 0; k < n; k++) for (const across of [false, true]) {
    const at = d => across ? node(i * block, d) : node(d, i * block);
    links.push(at(k * step), at(k * step + step), step);
  }
  return roadNetwork(packNetwork({ nodes, links }));
}

// 땅 모듈(ground.js)은 화면을 열어야 불러올 수 있어, 운전이 쓰는 식 한 줄만 가져온다.
const clearedKey = readFileSync(new URL('../../game-map/src/battle/ground.js', import.meta.url), 'utf8').match(/^export (const clearedKey = .*)$/m)[1];

export async function scenes() {
  const alias = registerHooks({ resolve(id, ctx, next) {
    const key = /\/battle\/driv[-\w]*\.js$/.test(ctx.parentURL) && id.startsWith('../../../game-mode/src/') && id.slice('../../../game-mode/src/'.length, -3);
    if (id === './ground.js') return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export ' + clearedKey) };
    return key && stubs.has(key) ? { shortCircuit: true, url: stub(key) } : next(id, ctx);
  } });
  const { wireDrivers } = await import('../../game-map/src/battle/drivers.js').finally(() => alias.deregister());
  const { field } = await import(stub('field/hook')), { tankRoot } = await import(stub('tank/hull')), { enemies } = await import(stub('enemies/assets'));
  const out = [], civil = network(), { charge } = rules;

  for (const [name, seed, brave] of [['낮은 용기', 3, charge], ['높은 용기', 8, .5]]) {
    rules.charge = brave;
    const calls = [], say = kind => (...values) => { calls.push([kind, values.map(v => typeof v === 'number' ? v : { ...v })]); };
    const things = [], { position } = tankRoot;
    for (const key of Object.keys(field)) delete field[key];
    enemies.length = 0;
    Object.assign(position, { x: -60, y: 0, z: 2 });
    Object.assign(field, {
      seed, clock: 0, networks: { civil }, tiles: new Map(), squad: undefined, height: land,
      ready2: (x, z) => x > -90 && x < 460 && z > -50 && z < 420, water: (x, z) => z > 200 && z < 235 && x > 300 ? 1 : 0, deckAt: (x, z) => things.some(b => b.isDeck && b.state === 'intact' && field.gap(b, x, z) === 0),
      cellOf: (x, z) => things.filter(b => hypot(b.x - x, b.z - z) < 40), gap: (b, x, z) => Math.max(0, Math.abs(x - b.x) - b.w, Math.abs(z - b.z) - b.d),
      under: (x, z, more = .3) => Math.abs(x - position.x) < 6.2 + more && Math.abs(z - position.z) < 7.5 + more,
      flattenCar: (c, how) => { say('눌린 차')(c.x, c.z, c.yaw, how); return { id: calls.length }; }, pressWreck: say('밟은 차체'), puff: say('연기'),
    });
    wireDrivers();
    field.startDrivers();
    // 길 사이의 건물, 셋째 세로길의 다리(물 위), 잔해가 남은 무너진 집, 가운데 가로길의 분리대.
    for (let i = 0; i < size - 1; i++) for (let k = 0; k < size - 1; k++) things.push({ x: i * block + 45, z: k * block + 45, w: 33, d: 33, state: 'intact' });
    const deck = { isDeck: true, state: 'intact', x: 360, z: 217, w: 7, d: 20, deckY: land(360, 217) };
    things.push(deck);
    const tiles = [0, 1].map(k => ({ id: 'c' + k, offset: [0, 0], data: { street: { fences: !k ? [{ role: 'weir', path: [[0, 0], [9, 9]] }, { role: 'wall' }] : [{ role: 'median', path: [[20, 180], [70, 180], [160, 180]] }] } } }));
    const crews = tiles.map((tile, k) => {
      const routes = streets(0), cars = Array.from({ length: 38 }, (_, i) => ({ route: routes[(i * 7 + k * 3) % routes.length], start: i * 61 + k * 23, speed: 8 + i % 5, color: i % 4 }));
      tile.traffic = { routes, cars, kindOf: i => ['sedan', 'suv', 'truck'][i % 3] };
      return hooks.drive(tile, k * 3);
    });
    const model = { position: { set: (...v) => { model.at = v; } }, rotation: { set: (...v) => { model.turn = v; } } };
    let time = 0;
    const mark = label => {
      const all = field.drivers.all(), states = {};
      for (const c of all) states[c.gone ? '사라짐' : c.state] = (states[c.gone ? '사라짐' : c.state] ?? 0) + 1;
      const hash = createHash('sha256').update(JSON.stringify([all.map(c => [c.name, c.x, c.y, c.z, c.yaw, c.pitch, c.v, c.gear, c.steer, c.state, c.timer, c.way, c.at, c.whim, c.gone]), field.drivers.wrecks, calls, field.drivers.searched()]));
      hash.update(JSON.stringify(crews.map(crew => crew.list.map((_, i) => crew.pose(i, model) && [model.at, model.turn]))));
      const seen = {};
      for (const [call] of calls) seen[call] = (seen[call] ?? 0) + 1;
      out.push(`${name} ${label} ${time.toFixed(0)}초 | ${hash.digest('hex').slice(0, 12)} ${Object.entries(states).sort().map(([k, n]) => k + n).join(' ')} 가까움 ${field.drivers.active().length} 부름 ${Object.entries(seen).map(([k, n]) => k + n).join(' ')}`);
    };
    function run(label, seconds, each = () => {}) {
      for (let i = 1; i <= seconds * 60; i++) {
        time += 1 / 60; field.clock = time;
        each(i / 60);
        field.updateDrivers(1 / 60);
        if (i % 60 === 0) mark(label);
      }
    }
    mark('처음');
    // 전차가 첫 가로길을 따라 들어와 가운데 세로길로 꺾는다.
    run('전차가 다가옴', 14, () => { position.x += 6 / 60; });
    run('길을 막고 섬', 12);
    enemies.push({ alive: true, kind: 'heavy', root: { parent: {}, visible: true, position: { x: 180, z: 60 } } }, { alive: true, kind: 'air', root: { parent: {}, visible: true, position: { x: 90, z: 90 } } });
    field.squad = { units: [{ live: true, root: { position: { x: 90, z: 175 } } }, { live: false }] };
    run('폭발과 적', 14, t => {
      enemies[0].root.position.z += 3 / 60;
      if (Math.abs(t - 1) < .001) field.shock(100, 100, .6);
      if (Math.abs(t - 3) < .001) { const c = field.drivers.active().find(each => each.away > 40); field.shock(c.x + 1, c.z, 1); }
      if (Math.abs(t - 4) < .001) field.shock(0, 0, .3);
      if (Math.abs(t - 5) < .001) Object.assign(things[5], { state: 'broken', rubbleMesh: {}, w: 48, cleared: new Set(['x']) });
    });
    // 다리가 끊기고 그 위의 차가 떨어진다.
    const on = field.drivers.all().filter(c => !c.gone).slice(0, 3);
    on.forEach((c, i) => { c.x = 360; c.z = 205 + i * 9; c.y = land(360, 217); });
    run('다리가 끊김', 10, t => { if (t < .02) { deck.state = 'broken'; on.forEach((c, i) => { c.x = 360; c.z = 205 + i * 9; c.y = deck.deckY; c.state = i ? 'panic' : 'halt'; c.whimFor = 1; }); } });
    run('전차가 달려듦', 14, () => { position.z += 7 / 60; });
    for (const w of field.drivers.wrecks.filter(each => each.burnt).slice(0, 2)) { Object.assign(position, { x: w.x, z: w.z }); run('차체를 밟음', 1); }
    field.closeDrivers(tiles[1]); crews.pop(); mark('조각 닫기');
    run('분리대가 사라진 길', 8, t => { if (t < .02) field.shock(90, 180, .6); });
    tiles[1].traffic = { routes: streets(0), cars: [], kindOf: () => 'sedan' };
    crews.push(hooks.drive(tiles[1])); mark('조각 다시 열기');
    Object.assign(position, { x: 0, z: 0 });
    field.restoreDrivers(); mark('되살리기');
    run('되살린 뒤', 4);
  }
  rules.charge = charge;
  return out.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await scenes());
