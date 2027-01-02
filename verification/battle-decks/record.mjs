// 정본: [다리 기둥 밀기](../../design/BATTLE-CANON.md#다리-기둥-밀기)
// 다리와 고가의 파괴(game-map/src/battle/decks.js)를 난수를 고정해 돌리고 걸음마다 값을 적는다.
// 다시 적기: node verification/battle-decks/record.mjs
// 2026-12-27에 조각 칸을 GPU에만 두며 다시 적었다. 로딩에서 만들었다 버리던 도형 224개가 없어져 난수의 차례가 896번 밀렸다. 그만큼 난수를 더 쓰게 하고 견주면 102줄이 모두 그 전과 같다.
// 2026-12-28에 다리의 연석을 옆면 묶음에 넣고, 그림자를 사라진 자리만 지우게 하며 다시 적었다. 연석 상자 셋을 따로 만들지 않아 난수가 28번, 칸이 끊길 때마다 36번 적게 쓰인다. 무너짐, 길 끊기, 먼지, 파편, 소리의 수는 102줄 모두 그 전과 같다.
// 2026-12-30에 조각 칸 저장소를 768개로 줄이며 다시 적었다. 준비 난수가 3,552번 줄고 저장소 넘김 구간의 디딤이 109에서 103으로 줄었지만 무너짐·길 끊기·먼지·파편·소리의 수는 같다.
// 2027-01-02에 외벽 칸을 작게 나눠 56칸을 늘리며 다시 적었다. 준비 난수가 672번 늘었고, 그 전 코드에 난수를 672번 더 쓰게 하고 견주면 102줄이 모두 같다.
// 다리·고가·교각의 그림, 칸 나누기, 메쉬 절단, 땅의 높이, 밀기는 실제 구현을 쓴다. 소리와 먼지는 부른 차례와 값을 적는다.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import han from '../../game-map/src/battle/han.json' with { type: 'json' };

export const read = text => new Map(text.trimEnd().split('\n').map(line => [line.slice(0, line.indexOf(' |')), line]));
const calls = globalThis.deckCalls = [];
const say = name => `(...a) => globalThis.deckCalls.push([${JSON.stringify(name)}, JSON.stringify(a)])`;
const stubs = new Map(Object.entries({
  'audio/index': `export const audio = { playBuildingCollapse: ${say('무너지는 소리')}, playBuildingChip: ${say('긁는 소리')} }`,
  'enemies/assets': 'export const crushedWrecks = [], enemies = []',
  'field/hook': 'export const field = {}',
  'late': 'export const late = { camShake: 0, steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 } }',
  'tank/hull': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } }',
  'world/buildings': `export const rubbleMat = {}, spawnBuildingDebris = ${say('파편')}, spawnFloorDust = ${say('먼지')}, collapseBuilding = () => { throw Error('기둥은 건물 붕괴를 타지 않는다') }`,
}));
const stub = key => 'data:text/javascript,' + encodeURIComponent(stubs.get(key));
const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
const road = (x0, z0, x1, z1, line) => ({ ring: rectangle(x0, z0, x1, z1), holes: [], role: 'service', widthM: Math.min(x1 - x0, z1 - z0), centerlines: [line] });
const manifest = { bounds: [0, 0, 0, 0], originWgs84: [127, 37] };
const mats = Object.fromEntries(['bridge', 'span', 'spanMetal', 'deck', 'footway', 'fallenDeck', 'fallenSpan', 'fallenFootway', 'darkMetal', 'laneWhite', 'laneYellow', 'laneBlue'].map(name => [name, new T.MeshBasicMaterial({ name })]));
// 끊긴 난간과 징검돌은 색이 같은 재질을 따로 쓴다. 기록에는 재질의 이름이 들어가므로 원래 이름으로 적는다.
Object.assign(mats, { fallenMetal: mats.darkMetal, stone: mats.bridge });

/** 물을 건너는 다리 하나(자료에 두 번 들어 있다), 한강 다리 하나, 돌다리 하나, 땅 위 육교 하나. */
function crossings() {
  const deck = (id, sourceId, z, more) => ({ id, sourceId, name: id, ring: rectangle(0, z - 6, 100, z + 6), holes: [], point: [50, z], widthM: 12, deckY: 10, crossesWater: true, role: 'official_deck_outline', ...more });
  const bridges = [deck('둑다리', '1', 0), deck('둑다리 둘째', '2', 0), deck('한강 다리', han[0], 60, { name: undefined }), deck('돌다리', '4', -60, { stones: true, endpoints: [[0, -60], [100, -60]] }), deck('육교', '5', -90, { crossesWater: false, role: 'footbridge', deckY: 7 })];
  return { manifest, mobility: { bridges, bikePaths: [], roads: [road(-80, -30, 180, 2, [[-80, -5], [180, -5]]), road(24, -80, 36, -50, [[30, -80], [30, -50]]), road(64, -20, 76, 20, [[70, -20], [70, 20]])] }, surface: { water: [{ ring: rectangle(10, -40, 90, 110), holes: [], role: 'surface' }] }, street: { roadSurfaces: [] }, elevation: { waterY: 0 } };
}
/** 굽은 고가 하나, 곧은 고가 하나, 굽은 고가 위를 지나는 고가 하나와 교각 넷. 교각 하나는 차도 한가운데 선다. */
function viaducts() {
  const point = (x, z, y = 1000) => [x * 100, (z - 4) * 100, x * 100, (z + 4) * 100, y, 0];
  const strips = [{ id: 7, kind: 'viaduct', lanes: 2, oneway: 0, from: 0, p: [point(0, 0), point(48, 0), point(96, 6, 1100), point(130, 14, 1200)] }, { id: 8, kind: 'bridge', name: '샛길', lanes: 2, oneway: 1, from: 0, p: [point(0, 80), point(70, 80)] }, { id: 9, kind: 'viaduct', name: '위층', lanes: 2, oneway: 0, from: 0, p: [point(10, 0, 2600), point(60, 0, 2600)] }];
  const piers = [[3200, 0, 820, 90, 800], [6500, 200, 870, 90, 800], [3500, 8000, 820, 90, 800], [1200, 8000, 820, 90, 800]];
  return { manifest, mobility: { bridges: [], roads: [road(8, 60, 16, 100, [[12, 60], [12, 100]])] }, surface: { water: [] }, street: { roadSurfaces: [] }, elevation: { waterY: 0 }, viaducts: { strips, piers } };
}

export async function scenes() {
  const native = Math.random;
  let start = 7, draws = 0;
  Math.random = () => { draws++; return (start = start * 48271 % 2147483647) / 2147483647; };
  const alias = registerHooks({ resolve(id, ctx, next) {
    const key = ctx.parentURL?.includes('/game-map/src/battle/') && id.startsWith('../../../game-mode/src/') && id.slice('../../../game-mode/src/'.length, -3);
    return key && stubs.has(key) ? { shortCircuit: true, url: stub(key) } : next(id, ctx);
  } });
  const at = path => import(new URL('../../game-map/src/' + path, import.meta.url).href);
  const { wireDecks } = await at('battle/decks.js'), { wireCrumble } = await at('battle/crumble.js'), { wireGround } = await at('battle/ground.js'), { stockPieces, mountPieces } = await at('battle/cut.js');
  alias.deregister();
  const { bridgeSteps } = await at('world-real/bridges.js'), { supportSteps } = await at('world-real/bridge-supports.js'), { viaductSteps } = await at('world-real/viaducts.js'), { ownership } = await at('world-real/geometry.js'), { drain } = await at('world-real/steps.js');
  const { field } = await import(stub('field/hook')), { late } = await import(stub('late')), { tankRoot } = await import(stub('tank/hull')), { crushedWrecks } = await import(stub('enemies/assets'));
  const out = [], host = new T.Group(), note = name => (...a) => { calls.push([name, JSON.stringify(a.map(v => v?.isDeck ? [v.part, v.state] : v?.isPier ? [v.x, v.z] : typeof v === 'function' ? v(50, 0) : v))]); };
  stockPieces();
  mountPieces(host, { defer() {} }, mats.bridge);
  Object.assign(field, { clock: 1, tick: 0, tiles: new Map(), shade: note('그림자'), puff: note('연기'), grain: note('알갱이'), crack: note('금'), onCollapse: note('무너짐'), closeRoads: note('길 막기'), clearStreet: note('거리 치우기'), beforeDamage: note('건물 맞음'), navigation: { cut: note('길 끊기') } });
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  // 땅은 동쪽으로 천천히 높아진다.
  field.land = (x, z) => x / 200 + z / 400;
  wireCrumble();
  wireDecks(null, { mats });
  let driven = true;
  field.driven = () => driven;
  const reach = 6.2, step = 1 / 60, drive = { linearVel: 1 };

  /** 조각의 그림을 지도 함수로 짓는다. 난간처럼 따로 세운 것은 `kept` 이다. */
  function build(id, offset, data) {
    const group = new T.Group();
    ownership.on = true;
    if (data.mobility.bridges.length) {
      const ground = new T.Group();
      drain(bridgeSteps(ground, data.mobility.bridges, data.surface.water, mats, 0));
      drain(supportSteps(ground, data, () => 0, [], mats));
      group.add(ground); group.userData.piers = ground.userData.piers;
    } else drain(viaductSteps(group, data, () => 0, mats));
    ownership.on = false;
    group.traverse(mesh => { if (mesh.isInstancedMesh && !mesh.userData.support) mesh.userData.rails = true; });
    const line = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 240 }, (_, i) => [i / 2, 10.4 + i % 3, -5.8 + i % 2 * 11.6]).flat(), 3));
    line.userData.kept = true; line.computeBoundingBox();
    group.add(new T.Mesh(line, mats.darkMetal));
    const tile = { id, offset, data, group, owned: new Map() };
    group.traverse(mesh => { for (const [owner, from, count] of mesh.geometry?.userData.owners ?? []) tile.owned.set(owner, [...tile.owned.get(owner) ?? [], { mesh, at: mesh.geometry.attributes.position, start: from, count }]); });
    return tile;
  }
  function open(id, offset, data) { const tile = build(id, offset, data); field.tiles.set(id, tile); field.openDecks(tile); field.joinDecks(tile, tile.group); return tile; }
  let tiles = [];
  function* values() {
    for (const { group, decks = [], piers = [] } of tiles) {
      const drawn = [];
      group.traverse(mesh => { if (mesh.geometry) drawn.push([...mesh.geometry.attributes.position.array], mesh.isInstancedMesh ? [...mesh.instanceMatrix.array] : 0); });
      yield drawn;
      for (const { spans, split, rest, twins } of decks) {
        yield [split, twins, rest?.map(({ grp }) => pose(grp))];
        for (const b of spans) yield [b.name, b.part, b.lasting, b.state, b.hp, b.maxHp, b.x, b.z, b.yaw, b.w, b.d, b.h, b.baseY, b.under, b.box, b.ring, b.halves.map(half => [half.center, half.half, half.inner, half.ring, pose(half.grp), half.slab?.top(...half.center), half.slab?.top(half.center[0] + 3, half.center[1])])];
      }
      for (const { key, id, columns } of piers) yield [key, id, columns.map(c => [c.x, c.z, c.r, c.top, c.inRoad, c.state, c.h, c.hold, c.pushed, c.baseY, c.roof, c.isTall, c.shake])];
    }
    yield [field.slabs.length, late.camShake, Object.entries(field.bridgeCounts()), Object.values(tankRoot.position), crushedWrecks.map(w => w.baseY)];
    for (const x of [15, 50, 85, 1032, 1070]) yield [field.height?.(x, 0, 20), field.cellOf(x, 0).length];
  }
  const pose = grp => grp && [...grp.position, ...grp.quaternion, grp.userData.cuts.map(mesh => [mesh.material.name, mesh.geometry.drawRange.count, [...mesh.geometry.attributes.position.array.subarray(mesh.geometry.drawRange.start * 3, (mesh.geometry.drawRange.start + mesh.geometry.drawRange.count) * 3)]])];
  const mark = name => {
    const hash = createHash('sha256');
    for (const value of values()) hash.update(JSON.stringify(value) + ';');
    hash.update(JSON.stringify(calls));
    const seen = {}, states = tiles.map(({ decks = [] }) => decks.map(({ spans }) => spans.map(b => b.state[0]).join('')).join('/')).join(' ');
    for (const [call] of calls) seen[call] = (seen[call] ?? 0) + 1;
    out.push(`${name} | ${hash.digest('hex').slice(0, 12)} 난수 ${draws} 칸 ${states} 디딤 ${field.slabs.length} 부름 ${Object.entries(seen).map(([k, n]) => k + n).join(' ')}`.trimEnd());
  };
  const settle = (name, n = 90) => { for (let i = 1; i <= n; i++) { field.tick++; field.clock += step; field.updateDecks(step); if (i % 10 === 0) mark(`${name} ${i}`); } };
  /** 전차를 기둥 서쪽에 대고 동쪽으로 민다. */
  const push = (name, c, seconds, y = 0) => { for (let i = 1; i <= Math.round(seconds / step); i++) { Object.assign(tankRoot.position, { x: c.x - c.r - reach + .2, y, z: c.z }); field.clock += step; field.ramPiers(step, 1, 0, drive, reach); field.updateDecks(step); if (i % 30 === 0) mark(`${name} ${i}`); } };
  const breakIt = b => { b.state = 'collapsing'; b.fall(); };

  tiles = [open('1_1', [0, 0], crossings()), open('2_2', [1000, 0], viaducts())];
  const [a, b] = tiles;
  mark('준비');
  out.push('칸 | ' + a.decks.concat(b.decks).map(({ spans }) => spans.map(s => [s.name, s.part, s.lasting, +s.w.toFixed(2)].join()).join(';')).join(' '));
  out.push('기둥 | ' + a.piers.concat(b.piers).map(({ key, id, columns }) => [key, id, ...columns.map(c => c.inRoad)].join()).join(' '));
  // 맞기 시작한 칸은 땅까지의 높이만큼 체력을 더 받는다. 건물은 원래 함수로 넘어간다.
  for (const each of [a.decks[0].spans[1], a.decks[0].spans[1], a.decks[1].spans[0], b.decks[0].spans[2], { x: 1 }]) field.beforeDamage(each, 5);
  mark('맞기 시작');
  // 자동 주행이 겨눌 점. 전차의 몸 크기를 알기 전에는 그대로다.
  const aim = (name, x, z, point, y = 0) => { Object.assign(tankRoot.position, { x, y, z }); out.push(`${name} | ${JSON.stringify([...field.aroundPiers(point)])}`); };
  const first = a.piers[0].columns[0];
  aim('몸을 모름', first.x - 25, first.z, [first.x + 20, first.z]);
  field.ramPiers(step, 1, 0, drive, reach);
  for (const z of [-9, -5, -2, 0, 2, 5, 9]) aim(`비켜 가기 ${z}`, first.x - 25, first.z + z, [first.x + 20, first.z + z]);
  aim('거꾸로 비켜 가기', first.x + 25, first.z - 1, [first.x - 20, first.z - 1]);
  aim('다리 위', first.x - 25, first.z, [first.x + 20, first.z], 10);
  aim('기둥 곁', first.x - 5, first.z, [first.x + 20, first.z]);
  aim('제자리', first.x, first.z, [first.x, first.z]);
  aim('차도 없음', b.piers[0].columns[0].x - 25, 0, [b.piers[0].columns[0].x + 20, 0]);
  driven = false; push('자동 주행', first, 1); driven = true;
  push('다리 위에서 밀기', first, 1, 12);
  push('차도의 기둥', b.piers.flatMap(pier => pier.columns).find(c => c.inRoad), 1);
  const river = a.piers.flatMap(pier => pier.columns).find(c => c.z > 40);
  push('한강 기둥', river, 1);
  crushedWrecks.push({ baseY: 0, root: { position: { x: 20, y: 10, z: 0 } } }, { baseY: 0, root: { position: { x: 300, y: 0, z: 0 } } });
  push('기둥 밀기', first, 4);
  settle('기둥 무너진 뒤');
  push('고가 기둥 밀기', b.piers[0].columns[0], 3);
  settle('고가 무너진 뒤');
  for (const each of [a.decks[1].spans[0], a.decks.at(-1).spans[0], a.decks[0].spans[2], b.decks[0].spans[3], b.decks[1].spans[1]]) if (each) breakIt(each);
  settle('칸마다 끊기');
  push('받칠 칸이 없는 기둥', a.piers[1].columns[0], 3.5);
  // 떨어지는 중에 조각을 닫고 다시 연다. 끊긴 채로 있어야 한다.
  breakIt(b.decks[1].spans[0]); mark('떨어지는 중');
  for (const tile of tiles) { field.closeDecks(tile); field.tiles.delete(tile.id); }
  mark('닫기');
  settle('닫은 뒤', 10);
  tiles = [open('1_1', [0, 0], crossings()), open('2_2', [1000, 0], viaducts())];
  mark('다시 열기');
  // 같은 조각을 다시 지은 그림에도 지운 자리가 남는다.
  const again = build('1_1', [0, 0], tiles[0].data); field.joinDecks(tiles[0], again.group);
  tiles.push({ group: again.group }); mark('다시 지은 그림'); tiles.pop();
  breakIt(tiles[0].decks[0].spans[1]); settle('남은 칸 끊기');
  out.push(`되살리기 | ${[...field.restoreDecks()]}`);
  mark('되살린 뒤');
  for (const tile of tiles) field.closeDecks(tile);
  tiles = [open('1_1', [0, 0], crossings()), open('2_2', [1000, 0], viaducts())];
  mark('되살려 열기');
  push('되살린 기둥', tiles[0].piers[0].columns[0], 3);
  // 남은 조각이 저장소의 칸 수를 넘기면 가장 먼저 놓인 것부터 칸을 내준다.
  for (let i = 0; i < 60; i++) { const each = open('n' + i, [3000 + i * 300, 0], viaducts()); for (const { spans } of each.decks) for (const span of spans) breakIt(span); }
  settle('저장소를 넘긴 고가', 60);
  Math.random = native;
  return out.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await scenes());
