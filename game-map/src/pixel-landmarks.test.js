// 정본: [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 2D의 명소, 남산 교정, 터널 앞 땅이 3D의 함수가 낸 자리와 높이에 서는지 실제 조각으로 본다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { fileFetch } from './file-fetch.js';
import { mapBuffers } from './mapped/buffer-pool.js';
import { loadBuildingSettings, partsHash } from './mapped/building-settings.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { recordedWorks } from './mapped/record-cover.js';
import { recordsOf } from './mapped/street-records-of.js';
import { tileFrame, tileName, tileOf } from './mapped/tile-index.js';
import { boardSheet } from './pixel-real/board-sheet.js';
import { cityReader } from './pixel-real/city-tiles.js';
import { tableFor } from './pixel-real/inks.js';
import { landmarks } from './pixel-real/landmarks.js';
import { partFiles, wallFinishes } from './pixel-real/part-models.js';
import { rise, steps } from './pixel-real/projection.js';
import { drawSolid, solidPicture } from './pixel-real/solid-picture.js';
import { streetColors, streetModels } from './pixel-real/street-models.js';
import { drawTile } from './pixel-real/tile.js';
import { KINDS, buildLibrary, partsModel } from './world-real/factory/index.js';
import { assembleHanok, drawVillage, hanokPlans, hanokPrints, villagePlan } from './world-real/hanok.js';
import { onConcrete } from './world-real/materials.js';
import { PrintSheet } from './world-real/print-sheet.js';
import { drain } from './world-real/steps.js';
import { hospitalMaterials } from './world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerMaterials } from './world-real/street-buildings/ga-tower-materials.js';
import { namsanTowerPlan, towerSite } from './world-real/street-buildings/namsan-tower.js';
import { terminalMaterials } from './world-real/street-buildings/terminal-materials.js';
import { recordSteps } from './world-real/street-records.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const base = new URL('../public/cities/seoul/', import.meta.url).href, index = await loadTileIndex(base, { fetcher: fileFetch }), frame = tileFrame(index, 'namsan');
const open = (id, options) => cityReader({ base, index, frame, seoul: true, fetcher: fileFetch, landmarks, ...options })(id);
const step = steps.at(-1);

/** 조각의 명소 그림에서 네모 안에 칠한 화소들. 자리는 그림의 미터다. */
const painted = (world, box) => world.solids(box).flatMap(({ left, top, spots, at }) => [...spots].map((spot, i) => ({ x: (left + spot % 128 + .5) * step, y: (top + (spot >> 7) + .5) * step, at: at[i] }))).filter(({ x, y }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
const highest = pixels => pixels.reduce((most, { at }) => Math.max(most, at), -Infinity);

test('숭례문은 3D 모형과 같은 자리와 높이에 서고, 그 자리의 상자 건물은 그리지 않는다', async () => {
  const { data, world, shift: [dx, dz] } = await open('-13_-1'), ground = tileGrounds(data).terrainAt, plans = hanokPlans(data, ground).filter(({ name }) => name.startsWith('숭례문')), group = new THREE.Group();
  assert.equal(plans.length, 1);
  const sheet = { add: () => [0, 0, 1, 1], quads: () => new THREE.BufferGeometry() }, paint = new THREE.MeshStandardMaterial();
  assembleHanok(group, plans, ground, { sheet, prints: paint, solid: paint, boards: hanokPrints(sheet, plans) });
  const [gate] = group.children, matrix = new THREE.Matrix4(), geometry = gate.userData.make(), at = geometry.attributes.position, box = new THREE.Box3(), spot = new THREE.Vector3();
  gate.getMatrixAt(0, matrix);
  let top = Infinity, bottom = -Infinity;
  for (let i = 0; i < at.count; i++) {
    box.expandByPoint(spot.fromBufferAttribute(at, i).applyMatrix4(matrix));
    top = Math.min(top, spot.z - spot.y * rise); bottom = Math.max(bottom, spot.z - spot.y * rise);
  }
  const pixels = painted(world, [box.min.x + dx, top + dz, box.max.x + dx, bottom + dz]);
  assert.ok(pixels.length > 1000);
  assert.ok(Math.abs(highest(pixels) - box.max.y) < .5);
  const reach = 1.5 * step;
  assert.ok(Math.min(...pixels.filter(({ at: y }) => y > plans[0].floor + 5).map(({ x }) => x)) < box.min.x + dx + 3 + reach);
  const [x, z] = plans[0].point, stood = world.buildings([x + dx - 1, z + dz - 1, x + dx + 1, z + dz + 1]).find(({ id }) => id === plans[0].id);
  assert.equal(stood?.solid, true);
});

test('N서울타워는 측량 자리에 같은 높이로 서고, 손으로 그린 탑은 겹쳐 그리지 않는다', async () => {
  const { grid } = index, id = tileName(Math.floor((towerSite[0] - grid.west) / grid.size), Math.floor((grid.north - towerSite[1]) / grid.size)), { data, world, shift: [dx, dz] } = await open(id);
  const plan = namsanTowerPlan(data, grid), [x, z, base] = [plan.x + dx, plan.z + dz, plan.base], tip = z - (base + 236.7) * rise;
  assert.ok(Math.hypot(x - (towerSite[0] - index.regions.namsan[0]), z - (index.regions.namsan[1] - towerSite[1])) < 1e-6);
  assert.ok(Math.abs(highest(painted(world, [x - 2, tip - 1, x + 2, tip + 5])) - base - 236.7) < 1);
  assert.ok(world.spots([x - 60, z - 60, x + 60, z + 60]).filter(({ kind }) => kind === '타워').every(({ solid }) => solid));
  assert.ok(data.structures.buildings.some(({ vworldOutline }) => vworldOutline), '남산 외곽 교정이 걸린다');
  const metres = 1.2, area = { metres, left: Math.round(x / metres) - 32, top: Math.round((z - (base + 120) * rise) / metres) - 32, width: 64, height: 64 };
  const drawn = drawTile(world, { ...area, dusk: false }), dark = drawTile(world, { ...area, dusk: true });
  assert.ok(drawn.cover.filter(Boolean).length > 100);
  assert.notDeepEqual(drawn.pixels, dark.pixels);
});

test('터널 앞의 땅은 3D가 판 높이와 같고 입구의 모형이 선다', async () => {
  const id = '-10_-3', file = name => readFile(new URL('./world-real/' + name + '.json', import.meta.url), 'utf8').then(JSON.parse), [tunnels, paving] = await Promise.all([file('tunnel-records'), file('tunnel-paving')]);
  const { data, world, elevation, shift: [dx, dz] } = await open(id, { records: async () => ({ tunnels: tunnels[id], paving: paving[id] }) }), { terrainAt, plain, approach } = tileGrounds(data);
  let deep = 0, at;
  for (const [west, north, east, south] of approach.boxes) for (let x = Math.ceil(west / 2) * 2; x <= Math.min(478, east); x += 2) for (let z = Math.ceil(north / 2) * 2; z <= Math.min(478, south); z += 2) {
    if (x < -478 || z < -478) continue;
    const cut = terrainAt(x, z) - plain(x, z);
    if (cut < deep) [deep, at] = [cut, [x, z]];
  }
  assert.ok(deep < -.3);
  const [x, z] = at, flat = await cityReader({ base, index, frame, seoul: true, fetcher: fileFetch })(id);
  assert.ok(Math.abs(world.ground(x + dx, z + dz) - flat.world.ground(x + dx, z + dz) - deep) < .01);
  assert.ok(elevation.heights.every(Number.isFinite));
  assert.ok(painted(world, [x + dx - 60, z + dz - terrainAt(x, z) * rise - 60, x + dx + 60, z + dz - terrainAt(x, z) * rise + 60]).length > 50);
});

/** 3D 모형의 가장 높은 점. */
function topOf(group) {
  const spot = new THREE.Vector3(), top = new THREE.Vector3(0, -Infinity, 0);
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.visible === false) return;
    const { position } = mesh.geometry.attributes, { index } = mesh.geometry;
    for (let i = 0; i < (index ?? position).count; i++) if (spot.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).y > top.y) top.copy(spot);
  });
  return top.toArray();
}
/** 3D 모형의 가장 높은 점이 2D 그림의 같은 자리와 높이에 칠해졌는지 본다. `group` 의 좌표는 조각의 좌표다. */
function sameTop(world, group, [dx, dz], name) {
  const [tx, ty, tz] = topOf(group), x = tx + dx, y = tz + dz - ty * rise, reach = 2.5 * step, found = painted(world, [x - reach, y - reach, x + reach, y + reach]);
  assert.ok(found.some(({ at }) => Math.abs(at - ty) < .4), `${name} 꼭대기 ${ty} / ${highest(found)}`);
}
const buildingOf = (world, { id, point: [x, z] }, [dx, dz]) => world.buildings([x + dx - 200, z + dz - 200, x + dx + 200, z + dz + 200]).find(item => item.id === id);

test('설정이 부품 모형을 이름한 건물은 3D와 같은 도형으로 서고, 모형을 받지 못하면 자료의 건물이 남는다', { timeout: 300_000 }, async () => {
  const id = '-6_-5', list = await loadBuildingSettings({ base, fetcher: fileFetch }), settings = tile => list.tileSettings(tile), asked = [];
  const { data, world, shift } = await open(id, { settings, parts: (tile, items) => { asked.push([tile, items.map(item => item.id)]); return partFiles(list, tile, items); } });
  const wanted = data.structures.buildings.filter(item => partsHash(item.settings)), hall = wanted.find(({ sourceId }) => sourceId === 'gis_buildings/11230000232350');
  assert.ok(hall, '평화의전당이 조각에 있다');
  assert.deepEqual(asked, [[id, wanted.map(item => item.id)]]);
  for (const item of wanted) assert.ok(buildingOf(world, item, shift)?.solid, item.id + ' 은 모형이 대신한다');
  const made = partsModel(await list.model(partsHash(hall.settings)), { outlines: [hall.ring], holes: hall.holes, year: hall.year, use: hall.use, heightM: hall.heightM, floors: hall.floors, lib: wallFinishes }), group = new THREE.Group();
  for (const geometry of [made.parts, made.wall]) if (geometry) group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  group.position.y = hall.baseY;
  assert.ok(made.triangles > 10000);
  sameTop(world, group, shift, '평화의전당');
  for (const { x, y, z, height } of made.trees) assert.ok(world.trees([x + shift[0] - .1, z + shift[1] - .1, x + shift[0] + .1, z + shift[1] + .1]).some(tree => tree.y === y + hall.baseY && tree.tall === height), '모형의 나무');
  const without = await open(id, { settings, parts: async () => undefined });
  assert.equal(buildingOf(without.world, hall, shift)?.solid, undefined);
});

test('2D가 벽의 색조를 구하는 값은 3D의 재질 라이브러리와 같다', () => {
  const library = buildLibrary({ size: 16 });
  for (const { id } of KINDS) for (const color of ['#d9d4c8', '#3a4044', '#8a3527']) for (const range of [[], [.2, 4], [.3, 7]]) {
    library.tintFor(id, color, ...range).forEach((value, at) => assert.ok(Math.abs(value - wallFinishes.tintFor(id, color, ...range)[at]) < 1e-6, id));
  }
  assert.deepEqual(wallFinishes.tileSize, library.tileSize.map(({ x, y }) => ({ x, y })));
});

test('광주 종합터미널, 참조은병원, GA타워는 3D와 같은 자리와 높이에 한 번씩 선다', async () => {
  const root = new URL('../public/', import.meta.url).href, whole = await loadTileIndex(root, { fetcher: fileFetch }), left = new Set(['osm/way/280058713:0', 'osm/way/750882342:0', 'osm/way/1574990981:0']);
  for (const region of Object.keys(whole.regions)) {
    const own = tileFrame(whole, region), [col, row] = tileOf(own.at(0, 0)), reader = options => cityReader({ base: root, index: whole, frame: own, fetcher: fileFetch, ...options });
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      const id = tileName(col + dc, row + dr);
      if (!left.size || !whole.tiles[id]) continue;
      const plain = await reader()(id);
      if (!streetModels(plain.data).some(model => left.has(model.id))) continue;
      const { data, world, shift } = await reader({ landmarks })(id);
      for (const model of streetModels(data)) {
        assert.ok(left.delete(model.id), model.id + ' 은 한 조각에만 선다');
        const group = new THREE.Group();
        model.draw(group);
        sameTop(world, group, shift, model.id);
        assert.equal(buildingOf(world, data.structures.buildings.find(item => item.id === model.id), shift).solid, true);
      }
    }
  }
  assert.deepEqual([...left], []);
});

test('광주 세 건물의 색은 3D 재질의 색이다', t => {
  const { document } = globalThis, fills = new Set(), pen = new Proxy({}, { get: () => () => ({ data: new Uint8ClampedArray(4) }), set: (_, name, value) => { if (name === 'fillStyle') fills.add(value); return true; } });
  t.after(() => { globalThis.document = document; });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) };
  const map = new THREE.Texture(), normalMap = new THREE.Texture(), near = (a, b) => a.toArray().every((value, at) => Math.abs(value - b.toArray()[at]) < 1e-6);
  for (const [name, made] of [['hospital', hospitalMaterials({ map, normalMap })], ['gaTower', gaTowerMaterials({ map, normalMap })], ['terminal', terminalMaterials({ concrete: map })]]) {
    assert.deepEqual(Object.keys(streetColors[name]).sort(), Object.keys(made).sort());
    for (const [key, color] of Object.entries(streetColors[name])) {
      if (!color) continue;
      const material = made[key], pixels = material.map?.isDataTexture && material.map.image.data;
      if (pixels) assert.deepEqual([1, 3, 5].map(at => Number.parseInt(color.slice(at, at + 2), 16)), [0, 1, 2].map(part => Math.round(pixels.filter((_, at) => at % 4 === part).reduce((sum, value) => sum + value, 0) / (pixels.length / 4))), key);
      else assert.ok(near(material.color, new THREE.Color(color)) || near(material.color, onConcrete(color)) || fills.has(color), name + ' ' + key);
    }
  }
});

test('남산골 조각의 한옥은 모두 3D의 모형으로 서고 성벽은 겹쳐 그리지 않는다', { timeout: 300_000 }, async () => {
  const { data, world, shift: [dx, dz] } = await open('-12_-1'), halls = data.structures.buildings.filter(({ roof }) => roof === 'hanok'), village = villagePlan(data);
  assert.ok(village && halls.some(({ id }) => id === village.id));
  for (const item of halls) assert.equal(buildingOf(world, item, [dx, dz])?.solid, true, item.id);
  const group = new THREE.Group();
  drawVillage(group, village, null);
  sameTop(world, group, [dx, dz], '남산골한옥마을');
  assert.ok(world.fences([dx - 480, dz - 480, dx + 480, dz + 480]).every(({ role, solid }) => role !== 'city_wall' || solid));
});

test('자료에 적힌 계단은 3D가 만든 높이로 그 자리에 선다', { timeout: 300_000 }, async () => {
  const { data, world, shift: [dx, dz] } = await open('-10_-10'), stairs = ({ role }) => role === 'stairs', rows = recordsOf(data).filter(stairs);
  assert.equal(data.street.records.filter(stairs).length, 85);
  // 3D가 계단 옆의 건물을 찾을 때 빼는 승강장과 복개도로는 전체 기록에서 구한다.
  const works = recordedWorks(data), structures = { ...data.structures, buildings: data.structures.buildings.filter(({ id }) => !works.has(id)) }, ground = tileGrounds(data).terrainAt, concrete = new THREE.MeshStandardMaterial();
  function solid(records) {
    const group = new THREE.Group(), tally = drain(recordSteps(group, { ...data, structures, street: { ...data.street, records } }, { ground, concrete, land: concrete, detail: null }));
    return { group, tally: tally.stairs };
  }
  const all = solid(rows);
  assert.equal(all.tally.records, rows.length);
  assert.ok(all.tally.drawn > 0);
  assert.equal(all.tally.drawn + all.tally.yielded.length, rows.length);
  sameTop(world, all.group, [dx, dz], '계단');
  let drawn = 0;
  for (const row of rows) {
    const { group, tally } = solid([row]);
    drawn += tally.drawn;
    if (!tally.drawn) continue;
    // 다른 계단이나 비탈이 앞을 가린 자리에는 더 높은 면이 남는다. 그보다 낮거나 빈 자리는 빠뜨린 계단이다.
    const [x, y, z] = topOf(group), sy = z + dz - y * rise, reach = 2.5 * step, found = painted(world, [x + dx - reach, sy - reach, x + dx + reach, sy + reach]);
    assert.ok(highest(found) > y - .4, `${row.id} ${y} / ${highest(found)}`);
  }
  assert.equal(drawn, all.tally.drawn);
});

test('현판은 3D의 이름판과 같은 네모에 같은 그림의 색으로 놓이고, 캔버스가 없으면 놓지 않는다', () => {
  class Canvas {
    constructor(width, height) { Object.assign(this, { width, height }); }
    getContext() {
      const { width, height } = this, data = new Uint8ClampedArray(width * height * 4), ctx = {
        fillRect(x, y, w, h) { const rgb = new THREE.Color(ctx.fillStyle).getHex(THREE.SRGBColorSpace); for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) data.set([rgb >> 16, rgb >> 8 & 255, rgb & 255, 255], (v * width + u) * 4); },
        getImageData: () => ({ width, height, data }),
      };
      return ctx;
    }
  }
  const draw = (ctx, width, height) => { ctx.fillStyle = '#e7dfc9'; ctx.fillRect(0, 0, width, height); ctx.fillStyle = '#15130f'; ctx.fillRect(width / 2, 0, width / 2, height); };
  const list = sheet => [{ at: [3, 5, 7], run: [.6, .8], size: [3, 1.2], box: sheet.add(300, 120, draw) }], [flat, solid, none] = [boardSheet(Canvas), new PrintSheet(), boardSheet(undefined)];
  const [made, wanted] = [flat, solid].map(sheet => new THREE.Box3().setFromBufferAttribute(sheet.quads(list(sheet)).attributes.position));
  for (const end of ['min', 'max']) assert.ok(made[end].distanceTo(wanted[end]) < 1e-5);
  const { position, color } = flat.quads(list(flat)).attributes, light = new THREE.Color('#e7dfc9').r, dark = new THREE.Color('#15130f').r;
  assert.ok(Array.from({ length: position.count / 6 }, (_, at) => at * 6).every(at => { const x = (position.getX(at) + position.getX(at + 2)) / 2; return Math.abs(color.getX(at) - (x < 3 ? light : dark)) < .01; }));
  assert.equal(none.quads(list(none)).attributes.position, undefined);
});

test('조각을 만들다 취소하면 받은 모형 묶음을 닫고 조각을 내지 않는다', async () => {
  const leave = new AbortController(), list = await loadBuildingSettings({ base, fetcher: fileFetch });
  let closed = 0;
  const read = cityReader({ base, index, frame, seoul: true, fetcher: fileFetch, landmarks, settings: tile => list.tileSettings(tile), parts: async () => { leave.abort(); return { models: new Map(), close() { closed++; } }; } });
  await assert.rejects(read('-6_-5', leave.signal), { name: 'AbortError' });
  assert.equal(closed, 1);
});

/** 전용 모형이 있는 조각을 읽는 함수. `parts` 는 모형을 받는 일이다. */
async function partReader(parts, options) {
  const list = await loadBuildingSettings({ base, fetcher: fileFetch });
  return signal => cityReader({ base, index, frame, seoul: true, fetcher: fileFetch, landmarks, settings: tile => list.tileSettings(tile), parts, ...options })('-6_-5', signal);
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('모형을 기다리다 취소하면 바로 그만두고, 늦게 온 묶음은 한 번 닫는다', { timeout: 60_000 }, async () => {
  for (const fails of [false, true]) {
    const leave = new AbortController(), work = Promise.withResolvers(), asked = Promise.withResolvers();
    let closed = 0;
    const reading = (await partReader(() => { asked.resolve(); return work.promise; }))(leave.signal), rejected = assert.rejects(reading, { name: 'AbortError' });
    await asked.promise;
    leave.abort();
    // 약속은 아직 끝나지 않았다. 끝나기를 기다리면 이 줄에서 시간이 넘는다.
    await rejected;
    assert.equal(closed, 0);
    if (fails) work.reject(new Error('늦은 실패')); else work.resolve({ models: new Map(), close() { closed++; } });
    await settle();
    assert.equal(closed, fails ? 0 : 1);
  }
});

test('모형을 받는 일이 스스로 실패하면 그 오류를 알리고 저장분을 버린다', async () => {
  const forgotten = [], read = await partReader(async () => { throw new Error('모형 실패'); }, { forget: async id => { forgotten.push(id); } });
  await assert.rejects(read(new AbortController().signal), /모형 실패/);
  assert.deepEqual(forgotten, ['-6_-5']);
});

test('임시 모형은 다 옮겨도, 옮기다 취소해도 도형과 배열과 묶음을 한 번씩 놓는다', { timeout: 300_000 }, async () => {
  for (const stops of [false, true]) {
    const leave = new AbortController(), made = [];
    let closed = 0;
    // 세모 5천 개는 옮기는 도중에 한 번 쉰다. 취소는 그 자리에서 걸린다.
    const model = () => {
      const array = mapBuffers.array(Float32Array, 45_000), geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(array.fill(1), 3)), one = { array, disposed: 0 };
      geometry.addEventListener('dispose', () => { one.disposed++; });
      made.push(one);
      if (stops) leave.abort();
      return { parts: geometry, wall: undefined, triangles: 5000, trees: [] };
    };
    const read = (await partReader(async (_, items) => ({ models: new Map(items.map(({ id }) => [id, model])), close() { closed++; } })))(leave.signal);
    if (stops) await assert.rejects(read, { name: 'AbortError' }); else await read;
    assert.ok(stops ? made.length === 1 : made.length > 0);
    for (const { array, disposed } of made) assert.deepEqual([disposed, array.length], [1, 0]);
    assert.equal(closed, 1);
  }
});

test('모형 묶음의 버퍼는 두 번 닫거나 받다가 실패해도 한 번만 돌아온다', async () => {
  const returned = () => mapBuffers.counts().returned, settings = { meshes: async () => mapBuffers.array(Uint8Array, 20_000).fill(0), model: async () => { throw new Error('없는 모형'); } };
  const item = { id: 'a:0', ring: [[0, 0], [1, 0], [1, 1], [0, 0]], settings: { model: { id: 'parts:0123456789ab' } } };
  let before = returned();
  const files = await partFiles(settings, 'a', [item]);
  assert.equal(files.models.size, 0);
  assert.equal(returned(), before);
  files.close();
  files.close();
  assert.equal(returned(), before + 1);
  before = returned();
  await assert.rejects(partFiles(settings, 'a', [undefined]), TypeError);
  assert.equal(returned(), before + 1);
});

test('모형의 화소는 모든 확대 단계에서 그림의 투영과 같은 자리에 놓인다', () => {
  const picture = solidPicture(), [a, b, c, d] = [[100, 20, 50], [130, 20, 50], [130, 20, 80], [100, 20, 80]];
  picture.triangle(a, b, c, [.5, .5, .5]);
  picture.triangle(a, c, d, [.5, .5, .5]);
  for (const metres of steps) {
    const left = Math.round(90 / metres), top = Math.round(30 / metres), laid = [];
    const sheet = { metres, dusk: false, project: (x, z, y) => [x / metres - left, (z - y * rise) / metres - top], put: (x, y) => laid.push([x, y]) };
    for (const page of picture.pages()) drawSolid(sheet, page);
    const [xs, ys] = [0, 1].map(axis => laid.map(spot => spot[axis])), [west, north] = sheet.project(100, 50, 20), [east, south] = sheet.project(130, 80, 20);
    for (const [found, wanted] of [[Math.min(...xs), west], [Math.min(...ys), north], [Math.max(...xs) + 1, east], [Math.max(...ys) + 1, south]]) assert.ok(Math.abs(found - wanted) <= 1.01, metres + ' ' + found + ' ' + wanted);
    // 한 줄도 비지 않는다.
    assert.equal(new Set(ys).size, Math.max(...ys) - Math.min(...ys) + 1);
  }
});

test('겹친 화소에는 보는 사람에게 가까운 면이 남고, 색의 번호는 한 바이트를 넘지 않는다', () => {
  const picture = solidPicture(), flat = y => [[0, y, y * rise], [9, y, y * rise], [0, y, 9.17 + y * rise]];
  picture.triangle(...flat(12), [.8, .1, .1]);
  picture.triangle(...flat(3), [.1, .1, .8]);
  assert.ok(picture.pages().every(({ at }) => at.every(y => Math.abs(y - 12) < 1e-3)));
  assert.ok(tableFor('day').length / 16 <= 256);
});
