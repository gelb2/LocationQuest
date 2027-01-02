// 정본: [지도 전투](../../design/BATTLE-CANON.md#민간-차량)
// 거리의 파괴(game-map/src/battle/streets.js)를 난수를 고정해 돌리고 걸음마다 값을 적는다.
// 다시 적기: node verification/battle-streets/record.mjs
// 2026-12-28에 파편의 그림자 메시 30개를 더하며 다시 적었다. 그 UUID가 난수를 120번 쓰고, 쓰러진 자리의 그림자를 지우는 부름이 늘었다. 나무, 시설, 차, 먼지, 소리의 수는 그 전과 같다.
// 2026-12-31에 움직이는 묶음의 그림자 버퍼를 해의 카메라에서 고를 때(inSun)만 채우도록 바꾸며 다시 적었다. 묶음의 본 화면 행렬·색, 따로 모드, 난수·나무·시설·차·먼지·소리의 수는 그 전과 같다.
// 2027-01-03에 주행 중 전차 차체가 수관 반지름의 0.75배에 닿는 나무도 쓰러뜨려 가로수 관통을 막도록 바꾸며 다시 적었다. 쓰러진 나무와 그림자 갱신 수가 늘고, 압사 차량·넘어지는 시설 수는 그 전과 같다.
// 2027-01-03에 신호등에 노란 불 상자를 더하며 다시 적었다. 그 UUID가 난수를 더 쓴다. 나무, 시설, 차, 먼지, 소리의 수는 그 전과 같다.
// 조각의 시설·나무·난간, 묶음, 차체는 실제 구현을 쓴다. 소리와 불꽃은 부른 차례와 값을 적는다.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { packCars } from '../../game-map/src/battle/arrival-cars.js';
import { hooks } from '../../game-map/src/battle/hooks.js';
import { sceneLifetime } from '../../game-map/src/webgl-resources.js';
import { makeDetailRange } from '../../game-map/src/world-real/detail-range.js';
import { bench, cabinet, hydrant, pole } from '../../game-map/src/world-real/street-fixtures.js';
import { fixturePaint } from '../../game-map/src/world-real/detail-range/look.js';
import { lampModel, signalModel } from '../../game-map/src/world-real/street-objects.js';
import { standMedians } from '../../game-map/src/world-real/street-rail-panels.js';
import { skeletons } from '../../game-map/src/world-real/tree-model.js';
import { makeTrees } from '../../game-map/src/world-real/vegetation.js';

export const read = text => new Map(text.trimEnd().split('\n').map(line => [line.slice(0, line.indexOf(' |')), line]));
const calls = globalThis.streetCalls = [];
const say = name => `(...a) => globalThis.streetCalls.push([${JSON.stringify(name)}, JSON.stringify(a, (k, v) => v?.isMesh ? 'mesh' : v)])`;
const stubs = new Map(Object.entries({
  'audio/index': `export const audio = { playVehicleCrush: ${say('압사 소리')}, playArmorRicochet: ${say('도탄 소리')} }`,
  'effects/spawn': `export const spawnImpactExplosion = ${say('폭발')}, spawnSprite = ${say('먼지')}`,
  'enemies/assets': 'export const enemies = []',
  'enemies/combat': `export const spawnWreckDebris = ${say('쇳조각')}`,
  'field/hook': `export const field = { tiles: new Map(), seeded: true, tick: 0, land: (x, z) => x / 50 + z / 90, add: ${say('센 것')}, wreckDust: ${say('차체 먼지')}, cellOf: () => [], gap: () => 9 }`,
  'late': 'export const late = { steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 }, camShake: 0, hullRock: 0 }',
  'tank/hull': 'export const tankRoot = { rotation: { y: 0 }, position: { x: 0, y: 0, z: 0 }, userData: {} }',
}));
const stub = key => 'data:text/javascript,' + encodeURIComponent(stubs.get(key));

/** 조각 하나의 거리: 나무, 가로등, 신호등, 전신주와 전선, 상자, 세워 둔 차와 버스, 난간. */
function street(id, offset, kit) {
  const group = new T.Group(), matrix = new T.Matrix4();
  const stand = (name, geometry, spots, { material = new T.MeshStandardMaterial({ name }), look } = {}) => {
    const mesh = new T.InstancedMesh(geometry, material, spots.length);
    mesh.name = name;
    spots.forEach(([x, z, turn = 0], i) => mesh.setMatrixAt(i, matrix.makeRotationY(turn).setPosition(x, x / 50 + z / 90, z)));
    if (look) mesh.userData.look = look;
    if (name === 'Coach') mesh.material.userData.dusk = { value: .4 };
    if (name === 'Car paint' || name === 'Pilotis cars') spots.forEach((_, i) => mesh.setColorAt(i, new T.Color(i / 9, .5, 1 - i / 9)));
    group.add(mesh);
  };
  const line = (n, x, z, step) => Array.from({ length: n }, (_, i) => [x + i * step, z, i]);
  const material = fixturePaint('Street lamps');
  stand('Street lamps', lampModel(), line(5, 6, 7, 14), { material });
  stand('Signal light', signalModel(), line(2, 20, -7, 30), { material });
  standMedians(group, [[[0, 3], [60, 3], [80, 9]]], (x, z) => x / 50 + z / 90, () => true, () => false, material);
  stand('Utility poles', pole(false), line(4, 0, -5, 20));
  stand('Utility poles', pole(true), line(2, 10, -5, 40));
  stand('Street boxes', bench(), line(4, 12, 4, 11)); stand('Street boxes', cabinet(), line(3, 9, -4, 17)); stand('Street boxes', hydrant(), line(3, 4, 5, 21));
  stand('Car paint', new T.BoxGeometry(), line(9, 8, 2, 7), { look: 'sedan' });
  stand('Pilotis cars', new T.BoxGeometry(), line(5, 15, -3, 12), { look: 'suv' });
  stand('Coach', new T.BoxGeometry(), [[30, -2, 1.2], [70, 1, 0]], { look: '#1d4f91' });
  const triangles = (y, n) => new T.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [i * .9, y, 3 + i % 5, i * .9 + .2, y + .3, 3 + i % 5, i * .9 + .1, y + .6, 3.2 + i % 5]).flat(), 3);
  for (const name of ['Viaduct rails', 'Street signs']) {
    const thin = new T.Mesh(new T.BufferGeometry().setAttribute('position', triangles(1, 90)), new T.MeshStandardMaterial());
    thin.name = name;
    group.add(thin);
  }
  const wire = new T.Mesh(new T.BufferGeometry().setAttribute('position', triangles(7, 12)), new T.MeshStandardMaterial());
  wire.name = 'Wires';
  wire.geometry.userData.runs = Array.from({ length: 4 }, (_, i) => ({ start: i * 9, count: 9, ends: [[i * 20, -5], [i * 20 + 20, -5]] }));
  group.add(wire);
  const tile = { id, offset, group, roadAt: (x, z) => x / 50 + z / 90, thin: group.children.filter(mesh => !mesh.isInstancedMesh), rails: group.children.filter(({ name }) => name === 'Guard fences') };
  const rows = Array.from({ length: 130 }, (_, i) => ({ variant: i % skeletons.length, x: i / 2, y: i / 100, z: i % 3 ? 9 - i % 4 : -8 + i % 5, height: 6 + i % 3, spread: 2 + i % 2, turn: i, tint: i % 2 ? '#aabbcc' : '#102030' }));
  tile.planting = makeTrees(group, { shadowMap: {} }, rows, kit);
  tile.details = makeDetailRange(group, { kept: hooks.keep });
  return tile;
}
const paintCount = 4;

export async function scenes() {
  const native = Math.random;
  let start = 7, draws = 0;
  Math.random = () => { draws++; return (start = start * 48271 % 2147483647) / 2147483647; };
  globalThis.location = { search: '?battle&seed=3' };
  const { scene, batches } = await import('../../game-map/src/battle/scene.js');
  const alias = registerHooks({ resolve(id, ctx, next) {
    const key = /\/battle\/(?:crushed-cars|fallen-fixtures|street[-\w]*)\.js$/.test(ctx.parentURL) && id.startsWith('../../../game-mode/src/') && id.slice('../../../game-mode/src/'.length, -3);
    return key && stubs.has(key) ? { shortCircuit: true, url: stub(key) } : next(id, ctx);
  } });
  const { wireStreets } = await import('../../game-map/src/battle/streets.js').finally(() => alias.deregister());
  delete globalThis.location;
  const { field } = await import(stub('field/hook')), { late } = await import(stub('late')), { tankRoot } = await import(stub('tank/hull')), { enemies } = await import(stub('enemies/assets'));
  const transfer = [], cars = structuredClone(packCars(transfer), { transfer });
  const plain = field.cellOf, out = [];

  for (const batching of [true, false]) {
    const mode = batching ? '묶음' : '따로', before = new Set(scene.children), lifetime = sceneLifetime();
    start = 7; draws = 0; calls.length = 0;
    scene.batching = batching;
    Object.assign(late, { camShake: 0, hullRock: 0 }); Object.assign(late.steeringPolicy, { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 });
    field.tick = 0; enemies.length = 0; field.squad = undefined; field.cellOf = plain;
    Object.assign(tankRoot.position, { x: -12, y: 0, z: 0 }); tankRoot.rotation.y = Math.PI / 2;
    const world = { frame: { half: 480, at: x => x < 480 ? 'a' : 'b' }, mats: { detail: null } };
    const shade = { rest: mesh => calls.push(['멈춘 그림자', mesh.count]), clear: () => calls.push(['그림자 다시']) };
    const { tracks } = wireStreets({}, world, cars, lifetime);
    field.enterStreets();
    const own = scene.children.filter(mesh => !before.has(mesh));
    field.shadeTrees(shade);
    field.shade = shade.clear;
    const kit = { models: skeletons.map(() => ({ wood: new T.BoxGeometry(), leaves: new T.BoxGeometry() })), barks: skeletons.map(() => new T.MeshStandardMaterial()), leaves: skeletons.map(() => new T.MeshStandardMaterial()), felled: new T.MeshStandardMaterial() };
    const a = street('a', [0, 0], kit), b = street('b', [960, 0], kit);
    for (const tile of [a, b]) { hooks.planted(tile); field.tiles.set(tile.id, tile); }
    const camera = new T.PerspectiveCamera(44, 2, .5, 9500);

    function* values() {
      for (const mesh of own) {
        if (!mesh.visible) { yield 0; continue; }
        mesh.onBeforeRender(null, null, camera, mesh.geometry, mesh.material); // 묶음의 재질은 그리기 직전에 원본의 값을 옮겨 적는다
        yield [mesh.material.name, mesh.material.emissiveIntensity, ...mesh.position, ...mesh.quaternion, ...mesh.scale, mesh.userData.color, mesh.count];
        if (mesh.isInstancedMesh) yield [...mesh.instanceMatrix.array.subarray(0, mesh.count * 16), ...mesh.instanceColor?.array.subarray(0, mesh.count * 3) ?? []];
      }
      for (const tile of [a, b]) for (const mesh of tile.thin) yield [...mesh.geometry.attributes.position.array];
      for (const tile of [a, b]) for (const { count, instanceMatrix: { array } } of tile.rails) yield [count, ...array.subarray(0, count * 16)];
      yield Object.entries(field.streetPoolCounts());
      yield [late.camShake, late.hullRock, late.steeringPolicy.pitchVel, late.steeringPolicy.rollVel];
      for (const [x, z] of [[0, 3], [20, 9], [41, -6], [200, 0]]) yield hooks.avoid(a, x, z) ?? 0;
    }
    const mark = name => {
      batches.sync();
      const hash = createHash('sha256');
      for (const value of values()) hash.update(JSON.stringify(value) + ';');
      const seen = {};
      for (const [call] of calls) seen[call] = (seen[call] ?? 0) + 1;
      hash.update(JSON.stringify(calls));
      const { trees, falling } = field.streetPoolCounts();
      out.push(`${mode} ${name} | ${hash.digest('hex').slice(0, 12)} 난수 ${draws} 보임 ${own.filter(mesh => mesh.visible).length} 나무 ${trees.active} 넘어짐 ${falling.active} 부름 ${Object.entries(seen).map(([k, n]) => k + n).join(' ')}`.trimEnd());
    };
    let step = 0;
    function run(name, n, each = () => {}) {
      for (let i = 1; i <= n; i++) {
        field.tick = ++step;
        each(i);
        field.updateStreets(1 / 60);
        camera.position.set(tankRoot.position.x - 30, 22, 14); camera.lookAt(tankRoot.position.x + 10, 0, 0);
        field.showTrees(camera);
        if (i % 15 === 0) mark(`${name} ${i}`);
      }
    }
    mark('준비');
    out.push(`${mode} 궤도 | ${JSON.stringify(tracks)} ${[[0, 0], [-12, 5], [-12, 7], [-4, 0], [-20, 0]].map(([x, z]) => field.under(x, z))}`);
    // 전차가 거리를 따라 달린다. 뒤에는 호위전차 네 대가, 앞에는 적 둘이 있다.
    const unit = (x, z) => ({ live: true, speed: 6, root: { position: { x, y: 0, z }, rotation: { y: Math.PI / 2 } } });
    enemies.push({ alive: true, kind: 'heavy', root: { position: { x: 40, y: 0, z: -9 }, visible: true } }, { alive: true, kind: 'air', root: { position: { x: 0, y: 20, z: 0 }, visible: true } });
    late.steeringPolicy.vL = late.steeringPolicy.vR = 8;
    run('밟고 달리기', 150, () => { tankRoot.position.x += .4; });
    field.squad = { units: [unit(-20, 9.6), unit(-20, -7.45), { ...unit(5, 3), speed: 0 }, { live: false }] };
    run('호위전차', 120, i => { for (const each of field.squad.units) if (each.live) each.root.position.x += each.speed / 60 * 3; if (i > 60) tankRoot.rotation.y -= .01; });
    // 포탄이 옆에서 터지고, 달리던 차를 밟거나 터뜨리고, 터진 차체를 밟는다.
    const car = (x, more) => ({ x, y: .4, z: -1, yaw: x / 7, pitch: .03, kind: x % 2 ? 'suv' : 'sedan', color: x % paintCount, ...more });
    let wreck;
    run('포탄과 차', 90, i => {
      if (i === 5) field.knock(62, 4, 7);
      if (i === 10) field.flattenCar(car(33), { mine: true });
      if (i === 20) wreck = field.flattenCar(car(34), { burnt: true });
      if (i === 25) field.flattenCar(car(35), { burnt: true, hit: true });
      if (i === 40) { field.pressWreck(wreck, car(36)); field.pressWreck(wreck, car(34)); }
      if (i === 50) for (let k = 0; k < 26; k++) field.flattenCar(car(40 + k * 2), { mine: false });
      if (i === 60) field.cellOf = () => [{ isDeck: i % 2 === 0, state: 'broken' }];
    });
    field.gap = () => .2;
    mark('사람이 설 자리 없음');
    field.cellOf = () => [{ isDeck: false, state: 'intact' }];
    mark('건물 곁의 사람');
    field.gap = () => 9; field.cellOf = plain;
    // 끊긴 다리 위를 치우고, 조각을 닫았다 새로 연다.
    field.clearStreet((x, z) => x > 966 && x < 976);
    mark('다리 위 치우기');
    field.closeStreets(a); mark('조각 닫기');
    field.openStreets(a); mark('조각 열기');
    for (const tile of [a, b]) {
      const fresh = street(tile.id, tile.offset, kit);
      hooks.planted(fresh);
      field.tiles.set(tile.id, fresh);
      field.joinStreets(fresh, fresh.group);
      const left = []; fresh.details.take(() => true, undefined, { matrix: new Float32Array(16), color: new Float32Array(3), tint: new T.Color(), receive: (mesh, at) => left.push([mesh.name, at[12], at[14]]) });
      out.push(`${mode} 다시 연 ${tile.id} | 남은 시설 ${left.length} ${createHash('sha256').update(JSON.stringify([left, fresh.thin.map(mesh => [...mesh.geometry.attributes.position.array])])).digest('hex').slice(0, 12)}`);
    }
    Object.assign(tankRoot.position, { x: 948, z: 0 });
    run('옆 조각', 90, () => { tankRoot.position.x += .5; });
    // 480그루를 넘기면 가장 먼저 쓰러진 나무의 칸을 다시 쓴다.
    const wood = { id: 'c', offset: [960, 0], group: new T.Group(), details: { take: () => [] }, roadAt: () => 0 };
    wood.planting = makeTrees(wood.group, { shadowMap: {} }, Array.from({ length: 420 }, (_, i) => ({ variant: i % skeletons.length, x: i % 20, y: 0, z: 200 + i / 20, height: 5 + i % 4, spread: 2, turn: i, tint: '#89a070' })), kit);
    field.tiles.set('c', wood);
    field.knock(965, 212, 40);
    run('칸을 넘긴 숲', 45);
    out.push(`${mode} 되살리기 | ${[...field.restoreStreets()]}`);
    mark('되살린 뒤');
    field.squad = undefined;
    run('되살린 뒤 달리기', 30, () => { tankRoot.position.x += .5; });
    field.tiles.clear();
    lifetime.close();
    out.push(`${mode} 닫은 뒤 | 장면 ${scene.children.filter(mesh => !before.has(mesh)).length} 창구 ${['knock', 'under', 'flattenCar', 'updateStreets', 'closeStreets'].map(key => typeof field[key])} ${[hooks.keep, hooks.avoid, hooks.planted].map(each => typeof each)}`);
  }
  Math.random = native;
  return out.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await scenes());
