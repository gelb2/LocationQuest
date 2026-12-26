// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 적의 길과 등장, 움직임(game-map/src/battle/roads.js)을 지어낸 동네에서 돌리고 걸음마다 적의 자리와 길, 셈한 수를 적는다.
// 길을 잇는 규칙과 웨이브는 게임 코드를 그대로 쓰고, 모형·장면만 대신한다. 다시 적기: node verification/battle-roads/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, tankRoot = { position: {} }, camera = {};
  export const foeOf = e => e.prey ?? e.foe, seesFoe = e => field.sees(e);
  export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } };
  export const crushedWrecks = [], enemies = [], enemyGroup = {};
  export const fleet = Object.fromEntries(['heavy', 'light', 'air', 'jet'].map(id => [id, ['KOR', 'USA', 'JPN'].map(country => ({ id: id + country, country }))]));
  export const made = { said: [], all: [], pool: () => true, count: 0 };
  export function addEnemyInstance({ kind, spec, x, y, z, rotY = 0, ...rest }) {
    made.said.push('세움 ' + kind + ' ' + spec.id + ' ' + [x, y, z, rotY].map(n => n?.toFixed(3)) + ' ' + Object.entries(rest).map(([k, v]) => k + '=' + (typeof v === 'number' ? v.toFixed(3) : v)).join());
    if (!made.pool()) return undefined;
    const e = made.enemy(kind, spec, x, y, z, rotY); e.id = made.count++;
    if (kind === 'air') Object.assign(e, { orbitAng: rest.orbitAng, orbitDist: rest.orbitDist, orbitSpd: rest.orbitSpd, anchorX: rest.anchorX, anchorZ: rest.anchorZ, orbitAlt: y });
    enemies.push(e); made.all.push(e);
    return e;
  }
  export const planFighterJetSortie = ({ angle, outside }, random, country) => { const a = angle + random() * .4, x = Math.sin(a) * 300, z = Math.cos(a) * 300; const out = outside(x, 90, z, 9); made.said.push('편대 자리 ' + a.toFixed(4) + ' ' + out + ' ' + country); return out && random() < .8 ? { x, y: 90, z, aimX: 0, aimZ: 0, dirX: -Math.sin(a), dirZ: -Math.cos(a), start: -160 } : undefined; };
  export const spawnFighterJetSortie = (n, { spec, site }) => { const e = addEnemyInstance({ kind: 'jet', spec, ...site }); if (e) Object.assign(e, { isJet: true, jetPhase: 'pass', jetProgress: site.start }); return e; };
  export const spawnSprite = ({ pos, vel, ...rest }) => made.said.push('먼지 ' + [pos.x, pos.y, pos.z, vel.x, vel.y, vel.z].map(n => n.toFixed(3)) + JSON.stringify(rest));
`);
const mode = await import(stub);
const { camera, crushedWrecks, enemies, field, late, made, tankRoot } = mode;
const hook = registerHooks({
  resolve(id, context, next) {
    return /\/battle\/roads(\.js|\/)/.test(context.parentURL ?? '') && (id.includes('game-mode/src/') || /(^|\/)scene\.js$/.test(id)) ? { shortCircuit: true, url: stub } : next(id, context);
  },
});
const { wireRoads } = await import('../../game-map/src/battle/roads.js').finally(() => hook.deregister());
const { deckReach } = await import('../../game-map/src/battle/bridge-route.js');
const { packNetwork } = await import('../../game-map/src/battle/road-net.js');
const { roadSpawns } = await import('../../game-map/src/battle/road-spawn.js');
const { createFord } = await import('../../game-map/src/battle/ford.js');

const roller = seed => { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; };
const hash = lines => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12);
const n3 = n => typeof n === 'number' ? Number.isFinite(n) ? +n.toFixed(3) : String(n) : n;
const plain = v => JSON.stringify(v, (key, each) => n3(each) ?? null);

// 60m 마다 길이 있는 바둑판 동네. 남쪽에 강이 흐르고 다리 하나와 고가 하나가 있다.
const block = 60, half = 6;
const river = z => z > 210 && z < 270;
function network(widths, broken) {
  const nodes = [], links = [], index = new Map();
  for (let i = -widths; i <= widths; i++) for (let j = -widths; j <= widths; j++) { index.set(i + ',' + j, nodes.length); nodes.push([i * block, j * block]); }
  const link = (a, b) => { if (a === undefined || b === undefined || broken.has(a + '-' + b)) return; links.push(a, b, Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1])); };
  for (let i = -widths; i <= widths; i++) for (let j = -widths; j <= widths; j++) {
    link(index.get(i + ',' + j), index.get(i + 1 + ',' + j));
    if (j !== 3 || i === 0) link(index.get(i + ',' + j), index.get(i + ',' + (j + 1)));
  }
  const under = new Uint8Array(links.length / 3); under[5] = 1;
  const first = nodes.length;
  for (let k = 0; k < 8; k++) { nodes.push([-200 + k * 50, -90, 8]); if (k) links.push(first + k - 1, first + k, 50); }
  links.push(index.get('-3,-1'), first, 36);
  const above = new Float64Array(links.length / 3).fill(NaN), all = new Uint8Array(links.length / 3); all.set(under);
  return packNetwork({ nodes, links, under: all, spawns: roadSpawns(nodes, links, above) });
}

async function session(seed, each) {
  const roll = roller(seed), pick = list => list[Math.floor(roll() * list.length)], chance = part => roll() < part;
  const houses = new Map(), traced = seed % 3 === 0, posted = [];
  const house = (i, j) => {
    const id = i + ',' + j;
    if (houses.has(id)) return houses.get(id);
    const x = i * block + 30, z = j * block + 30, half = Math.abs(i * 7 + j) % 9 === 4 ? 27 : 18;
    houses.set(id, { x, z, w: 36, d: 36, baseY: 0, h: Math.abs(i * 5 + j * 3) % 8 === 3 ? 60 + Math.abs(i * 31 + j * 17) % 140 : 8 + Math.abs(i * 13 + j * 7) % 40, state: 'intact', half, box: [x - half, z - half, x + half, z + half], isDeck: false, ring: [[-18, -18], [18, -18], [18, 18], [-18, 18]].map(([a, b]) => [i * block + 30 + a, j * block + 30 + b]) });
    return houses.get(id);
  };
  // 물어본 건물만 만들므로, 건물마다 난수를 쓰는 장면은 늘 같은 건물을 같은 차례로 돈다. 그래야 덜 묻게 고쳐도 기록이 밀리지 않는다.
  const town = () => { const all = []; for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) all.push(house(i, j)); return all; };
  const around = (x, z, reach) => { const out = []; for (let i = Math.floor((x - reach - 48) / block); i <= Math.floor((x + reach - 12) / block); i++) for (let j = Math.floor((z - reach - 48) / block); j <= Math.floor((z + reach - 12) / block); j++) { const b = house(i, j); if (!river(b.z) && gap(b, x, z) <= reach) out.push(b); } return out; };
  const gap = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.half), Math.max(0, Math.abs(z - b.z) - b.half));
  let heading = 0, driven = false, ready = true, bridge = true, deaf = false, reasons = () => undefined, jumpy = 0;
  const deck = { deckY: 2 }, high = { deckY: 8, topAt: () => 8 };
  const land = (x, z) => river(z) ? -4 : Math.sin(x / 70) * 1.5 + jumpy * (Math.floor(x / 9) % 2);
  for (const key of Object.keys(field)) delete field[key];
  enemies.length = crushedWrecks.length = made.said.length = made.all.length = 0; made.count = 0;
  Object.assign(made, { pool: () => true, enemy(kind, spec, x, y, z, rotY) { const root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = rotY; return { kind, spec, alive: true, maxHp: 10, hp: 10, aimY: 1.5, radius: 4, hullRock: 0, root, shadowMesh: chance(.7) ? new THREE.Group() : undefined }; } });
  Object.assign(late, { camShake: 0, enemyFireEnabled: true, steeringPolicy: { maxFwd: 8.4 } });
  Object.assign(tankRoot.position, { x: 0, y: 0, z: 0 });
  for (const key of Object.keys(camera)) delete camera[key];
  const lens = new THREE.PerspectiveCamera(55, 1.6, .5, 900);
  Object.assign(camera, { projectionMatrix: lens.projectionMatrix, matrixWorldInverse: lens.matrixWorldInverse, position: lens.position });
  const tile = (id, x, z) => ({ id, offset: [x, z], houses: Array.from({ length: id === 0 ? 1700 : 30 }, (_, k) => ({ x: x + k % 40 * 10 - 200, z: z + Math.floor(k / 40) * 10, state: k % 9 ? 'intact' : 'ruined', ring: [[k, k], [k + 5, k], [k, k + 5]] })),
    decks: [{ deck: true, spans: [{ state: 'intact', ring: [[1, 1]] }, { state: 'ruined', ring: [[2, 2], [3, 3]] }] }, { strip: { foot: true }, spans: [{ x: 0, z: 0 }] },
      { strip: {}, spans: [0, 1, 2, 3].map(k => ({ x: x + k * 20, z, d: 11, state: k === 2 ? 'collapsing' : 'intact', rows: [0, 1].map(r => ({ l: [x + (k + r) * 20, z - 5], r: [x + (k + r) * 20, z + 5], y: 3 - k })) })) }],
    data: { mobility: { roads: [{ role: 'carriageway', widthM: 10, centerlines: [[[-300, 0], [0, 0], [300, 0], [1500, 0], [1600, 0], [200, 90], [100, 90]]], ring: [[0, 0], [9, 0], [9, 9]] }, { role: 'lane', widthM: 6, centerlines: [[[0, -50], [0, 50]]] }, { role: 'lane', widthM: 3, centerlines: [[[0, 0], [1, 1]]] }, { role: 'sidewalk', widthM: 8, centerlines: [[[0, 0], [1, 1]]] }, { role: 'lane', widthM: 9 }],
      bridges: [{ id: 'b' + id, deckY: 2, widthM: 12, ring: [[-8, 200], [8, 200], [8, 280], [-8, 280]], endpoints: [[0, 200], [0, 280]] }, { id: 's', stones: true, ring: [[0, 0]] }, { id: 'far', deckY: 1, widthM: 9, ring: [[4000, 4000], [4010, 4000], [4010, 4010]] }] },
      surface: { water: [{ role: 'surface', ring: [[-400, 210], [400, 210], [400, 270]] }, { role: 'stream', wide: true, ring: [[0, 0], [1, 1], [2, 0]] }, { role: 'stream', ring: [[5, 5]] }] } } });
  Object.assign(field, {
    seed: seed * 7, clock: 0, tick: 0, stats: { retired: 0, noSpawn: 0, stuck: 0, lost: 0 }, tour: { fight: true },
    tiles: new Map([[0, tile(0, 0, 0)], [1, tile(1, 960, 0)], [2, tile(2, 5000, 0)], [3, { id: 3, offset: [0, 0] }]]),
    travelYaw: () => heading, driven: () => driven, ready2: (x, z) => ready || Math.hypot(x, z) < 130,
    deckAt(x, z, y = Infinity) { const found = Math.abs(z + 90) < 6 && x > -200 && x < 150 && y > 5 ? high : bridge && river(z) && Math.abs(x) < 8 && y > 1 ? deck : undefined; if (found) field.deckTop = found.deckY; return found; },
    deckReach: (p, deckY, free) => deckReach(field, p, deckY, free),
    height: (x, z, y = Infinity) => field.deckAt(x, z, y)?.deckY ?? land(x, z), land, water: (x, z) => river(z) && Math.abs(x) < 300 ? 1 : 0, waterDepth: (x, z) => river(z) ? 4 : -1, waterY: () => 0,
    waterBody: (x, z) => river(z) ? 1 : 0, cellOf: (x, z) => around(x, z, 12), near: (x, z, reach) => around(x, z, reach), gap,
    march: (from, way, reach) => { for (let t = 0; t < reach; t += 3) if (field.cellOf(from.x + way.x * t, from.z + way.z * t).some(b => b.state === 'intact' && gap(b, from.x + way.x * t, from.z + way.z * t) === 0 && from.y + way.y * t < b.h)) return t; return Infinity; },
    onSpawn: (e, wave, group) => made.said.push(`나옴 ${e.id} ${wave} ${group} ${n3(e.hp)} ${n3(e.mainFireCd)}`), onFall: name => made.said.push('떨어짐 ' + name), note: (text, p) => made.said.push(text + ' ' + n3(p.x) + ',' + n3(p.z)),
    sees: e => e.id % 4 !== 1, unitAvailability: spec => reasons(spec), prioritizeUnits: list => made.said.push('차례 ' + list.map(({ spec }) => spec.id)),
    spoofing: () => false,
    spawnTrace: traced ? { cost: name => made.said.push('잼 ' + name), fail: () => made.said.push('잼 실패'), spawn: (spec, wave, group) => made.said.push(`잼 ${spec.id} ${wave} ${group}`) } : undefined,
  });
  globalThis.document = { body: { hasAttribute: () => false } };
  const broken = new Set();
  const worker = () => ({ postMessage(message) {
    posted.push(plain(message));
    if (!message.id || deaf) return;
    const { id } = message, out = { heavy: network(7, broken), light: network(8, broken) };
    const answer = () => this.onmessage?.({ data: { id, out } });
    if (chance(.5)) answer(); else later.push(answer);
  } });
  const later = [];
  wireRoads({ frame: { half: 480 } }, worker(), seed % 4 ? undefined : { wave: 3 }, seed % 2 ? () => { made.said.push('다시 엶'); return worker(); } : undefined);
  const near = new THREE.Vector3(), label = `판 ${seed}`;
  const tell = name => {
    const said = made.said.splice(0), sent = posted.splice(0), kinds = {};
    for (const e of enemies) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    const rows = enemies.map(e => { field.velocity(e, near); return [e.id, e.kind, e.alive, e.root.visible, e.shadowMesh?.visible, ...e.root.position.toArray().map(n3), ...e.root.rotation.toArray().slice(0, 3).map(n3), n3(near.x), n3(near.z), n3(e.pace), n3(e.fall), n3(e.hullRock), e.stuck, e.lost, e.roof && n3(e.roof), n3(e.orbitTight), n3(e.orbitDist), n3(e.anchorX), n3(e.anchorZ), e.nav && plain([e.nav.path, e.nav.i, e.nav.at, e.nav.wait, e.nav.pass, e.nav.none]), field.attacking(e), e.waveLevel?.difficulty].join('|'); }), gone = made.all.filter(e => !enemies.includes(e)).map(e => [e.id, e.root.visible, e.shadowMesh?.visible, field.attacking(e)].join());
    each(`${label} · ${name} | 적 ${plain(kinds)} ${hash(rows)} 앞 ${rows[0]?.split('|').slice(0, 8).join(' ') ?? '없음'} | 거둔 적 ${gone.length} ${hash(gone)} | 웨이브 ${field.waves.number}-${field.waves.group} 길 ${field.roadsTurn ?? 0} ${field.roadsReady()} ${field.gatheringRoads()} 자리 ${field.hasRoom()} | 셈 ${plain(field.stats)} | 한 일 ${said.length} ${hash(said)} ${said.at(-1)?.slice(0, 60) ?? ''} | 보냄 ${sent.length} ${hash(sent)}`);
  };
  const look = () => { lens.position.set(tankRoot.position.x - Math.sin(heading) * 14, 9, tankRoot.position.z - Math.cos(heading) * 14); lens.rotation.set(0, heading + Math.PI + (roll() - .5) * .3, 0); lens.updateMatrixWorld(true); };
  function step(count, drive = 0) {
    for (let i = 0; i < count; i++) {
      field.clock += 1 / 30; field.tick++;
      const p = tankRoot.position; p.x += Math.sin(heading) * drive / 30; p.z += Math.cos(heading) * drive / 30; p.y = field.height(p.x, p.z, p.y + .5);
      if (i % 5 === 0) look();
      if (later.length && chance(.2)) later.shift()();
      field.refreshRoads(pick([1, 2, 5])); field.prepareSpawns(); field.advanceWave(true);
      if (i % 6 === 0) field.assignAttackers();
      for (const e of enemies) if (e.alive && !e.isJet) field.moveEnemy(e, 1 / 30, field.clock * 1000); else if (e.isJet) { e.jetProgress += 4; if (e.jetProgress > 60) e.jetPhase = 'cooldown'; }
    }
  }
  const ask = (kind, at) => { const way = field.roadTo(kind, at); return way && plain([way.metres, way.points]); };
  const acts = {
    달림: () => step(pick([20, 60]), 8), 섬: () => step(pick([20, 90])), 오래: () => step(240, pick([0, 6])), 돌림: () => { heading = roll() * 6 - 3; step(6, 5); }, 잡음: () => { for (const e of enemies) if (chance(.6)) { e.alive = false; if (chance(.4)) crushedWrecks.push({ root: e.root }); } step(10); },
    '모두 잡음': () => { for (const e of enemies) e.alive = false; step(130); }, 손조종: () => { driven = !driven; step(10); }, '길 닫음': () => { field.closeRoads(); step(20); },
    '건물 섬': () => { for (const b of town()) if (chance(.3)) b.state = pick(['intact', 'ruined', 'collapsing']); field.closeRoads(); step(20, 3); },
    '다리 끊김': () => { bridge = !bridge; broken.add(pick([10, 40, 90, 130]) + '-' + pick([11, 41, 91, 131])); field.closeRoads(); step(20); },
    '귀먹음': () => { deaf = true; field.closeRoads(); step(30); field.clock += 46; step(20); deaf = false; step(20); }, 재투입: () => { Object.assign(tankRoot.position, { x: pick([-900, 0, 300, 2000]), z: pick([0, -300, 180]) }); field.redeployRoads(); step(30); if (Math.abs(tankRoot.position.x) > 400) { tankRoot.position.x = tankRoot.position.z = 0; field.redeployRoads(); step(30); } },
    '처음부터': () => { field.restartWaves(); step(40); }, '웨이브 부름': () => { field.tour.fight = false; step(10); field.advanceWave(false); field.spawnWave(); for (let i = 0; i < 40; i++) { field.clock += 1 / 30; field.prepareSpawns(); field.advanceWave(false); } field.tour.fight = true; },
    '모형 없음': () => { const why = pick(['model', 'pool', 'tile']); reasons = spec => spec.id.startsWith(pick(['heavy', 'air', 'jet', 'light'])) ? why : undefined; step(60); reasons = () => undefined; for (const kind of ['heavy', 'light', 'air', 'jet']) field.unitPrepared(kind + 'USA'); step(30); },
    '사본 없음': () => { made.pool = () => chance(.3); step(60); made.pool = () => true; step(20); }, '조각 없음': () => { ready = false; step(90); ready = true; }, '조각 내려감': () => { field.closeRoads(); field.refreshRoads(1); const { houses: held } = field.tiles.get(1); delete field.tiles.get(1).houses; field.refreshRoads(40); field.tiles.get(1).houses = held; step(10); },
    편대: () => { made.said.push('온 수 ' + field.callJets({ id: 'jetX', country: 'USA' }, pick([1, 3]), roll)); step(20); }, '편대 거둠': () => { for (const e of enemies) if (e.called) e.jetPhase = 'cooldown'; field.recallJets(); step(5); },
    '미끼': () => { for (const e of enemies) if (chance(.3)) e.prey = chance(.5) ? { root: enemies[0].root } : undefined; field.spoofing = () => chance(.5); step(30); }, '사격 멈춤': () => { late.enemyFireEnabled = !late.enemyFireEnabled; field.assignAttackers(); step(5); }, 센웨이브: () => { step(300, 2); },
    '높은 동네': () => { const old = new Map(); for (const e of enemies) if (chance(.5)) e.alive = false; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const b = house(i, j); old.set(b, b.h); b.h = 150 + Math.abs(i * 31 + j * 17) % 60; } step(200, 2); for (const [b, h] of old) b.h = h; },
    '지붕 바뀜': () => { for (const e of enemies) e.alive = false; for (let i = 0; i < 90; i++) { if (i % 4 === 0) for (const b of town()) b.h = chance(.1) ? pick([12, 60, 110]) : b.h; step(1); } },
    '부르다 처음부터': () => { field.tour.fight = false; field.spawnWave(); field.restartWaves(); for (let i = 0; i < 20; i++) { field.clock += 1 / 30; field.prepareSpawns(); field.advanceWave(false); } field.tour.fight = true; },
    '편대 돌아감': () => { for (const e of enemies) if (e.isJet) { e.called = true; e.jetProgress = -50; e.prey = undefined; e.root.visible = true; } field.spoofing = () => false; field.assignAttackers(); for (const e of enemies) if (e.isJet) e.jetPhase = 'cooldown'; field.recallJets(); },
    '돌아보고 편대': () => { heading += Math.PI; look(); made.said.push('온 수 ' + field.callJets({ id: 'jetY', country: 'KOR' }, 2, roll)); },
    '깔리고 가림': () => { for (const e of enemies) { e.crushing = chance(.3); e.root.visible = chance(.7); if (e.isJet) { e.root.position.set(tankRoot.position.x + pick([20, 60]), 40, tankRoot.position.z + 30); e.jetProgress = pick([-90, -20, 40]); } } field.assignAttackers(); made.said.push('쏘는 적 ' + enemies.filter(field.attacking).map(e => e.id)); for (const e of enemies) e.crushing = false; },
    '앞의 잔해': () => { const rest = enemies.filter(e => e.alive && !e.isJet && e.kind !== 'air'); for (const e of rest.slice(0, 2)) { const o = rest.at(-1); if (o !== e) { o.root.position.copy(e.root.position).add({ x: Math.sin(e.root.rotation.y) * 7, y: 0, z: Math.cos(e.root.rotation.y) * 7 }); o.stationary = true; if (chance(.5)) o.alive = false; } } for (let i = 0; i < 20; i++) { field.clock += 1 / 30; for (const e of enemies) if (e.alive && !e.isJet) field.moveEnemy(e, 1 / 30, field.clock * 1000); } step(40); },
    '먼 길 찾기': () => { const p = tankRoot.position, x = p.x; p.x = pick([800, -700]); made.said.push('먼 길 ' + plain(field.roadEntry('heavy')) + plain(field.roadEntry('light'))); p.x = x; },
    '다리 건넘': () => { bridge = true; Object.assign(tankRoot.position, { x: 0, y: 0, z: 180 }); heading = 0; for (let i = 0; i < 6; i++) step(60, 9); if (chance(.5)) bridge = false; field.closeRoads(); step(10); for (const z of [190, 200, 240, 262]) made.said.push('건넌 길 ' + ask('heavy', new THREE.Vector3(3, 2, z))); acts.물음(); bridge = true; },
    '고가 싸움': () => { Object.assign(tankRoot.position, { x: pick([-150, 100]), y: 8, z: -90 }); heading = Math.PI / 2; for (const e of enemies) e.alive = false; field.closeRoads(); step(150); },
    '조각 늦음': () => { for (const e of enemies) e.alive = false; field.restartWaves(); ready = false; for (let i = 0; i < 30; i++) { heading += .6; step(3); } ready = true; },
    '실험실': () => { document.body.hasAttribute = () => true; step(10); document.body.hasAttribute = () => false; }, 울퉁불퉁: () => { jumpy = jumpy ? 0 : 3; step(40, 4); }, '선 적': () => { for (const e of enemies) if (chance(.15)) e.stationary = !e.stationary; step(20); },
    '적 옮김': () => { for (const e of enemies) if (!e.isJet && chance(.5)) { e.root.position.set(tankRoot.position.x + pick([-60, 60, 120, 0]), pick([0, 8.2, 20, 70]), tankRoot.position.z + pick([-120, -90, 60, 240])); if (e.nav) e.nav.at = -99; } step(80); },
    호위: () => { const e = { ...made.enemy('heavy', { id: 'escort' }, tankRoot.position.x + 6, 0, pick([200, 0]), 0), id: 900, escort: true, ford: createFord(), feet: [[2, 2], [-2, 2], [2, -2], [-2, -2]], speed: 6, nav: null }; if (chance(.5)) e.ford.ahead = 1; for (let i = 0; i < 90; i++) { e.root.position.z += .5; field.seat(e, 1 / 30); } made.said.push('호위 ' + plain([...e.root.position.toArray(), ...e.root.rotation.toArray().slice(0, 3), e.fall, e.ford])); },
    물음: () => { const { x, z } = tankRoot.position; for (const kind of ['heavy', 'light', 'air']) made.said.push('물음 ' + kind + ' ' + [ask(kind, new THREE.Vector3(x + 130, 0, z + 60)), ask(kind, new THREE.Vector3(x + 3, 0, z - 20)), ask(kind, new THREE.Vector3(0, 8, -90)), ask(kind, new THREE.Vector3(9000, 0, 0)), plain(field.routeTo(kind, 30)), plain(field.routeTo(kind, 226)), plain(field.roadEntry(kind)), plain(field.reached(kind)?.cost?.slice(0, 9))]);
      made.said.push('차로 ' + plain(field.lanePath([[0, 0], [0, .1], [40, 0], [40, 55]], pick([1.4, 2.2]))) + field.unseen(new THREE.Vector3(x, 1, z + 40), 3) + field.unseen(new THREE.Vector3(x, 1, z - 200), 3)); },
    '고가로': () => { Object.assign(tankRoot.position, { x: -20, y: 8, z: -90 }); heading = Math.PI / 2; step(30, 3); acts.물음(); }, '다리로': () => { Object.assign(tankRoot.position, { x: 0, y: 2, z: 230 }); heading = 0; step(30, 3); acts.물음(); }, '물로': () => { Object.assign(tankRoot.position, { x: 90, y: -4, z: 240 }); step(20); Object.assign(tankRoot.position, { x: 0, y: 0, z: 0 }); step(20); },
  };
  step(1); tell('처음');
  const names = Object.keys(acts);
  for (let i = 0; i < 60; i++) { const name = i === 0 ? '센웨이브' : pick(names); acts[name](); tell(name); }
  delete globalThis.document;
}

export async function sessions() {
  const out = [], { random } = Math;
  Math.random = roller(99);
  try { for (let seed = 1; seed <= 12; seed++) await session(seed, line => out.push(line)); }
  finally { Math.random = random; }
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
