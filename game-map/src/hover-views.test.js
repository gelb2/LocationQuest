// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { areaIndex } from './mapped/area-index.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex, tileFrame } from './mapped/tile-index.js';
import { overheadCamera } from './world-real/flyover.js';
import { hoverViews } from './world-real/map/hover-views.js';

const size = 960;
/** 조각마다 무엇이 깔렸는지 적은 지도. `kinds` 는 조각 이름에서 지붕인지 물인지 답하는 함수(조각 가운데에서 잰 x, z)로 간다. */
function town(kinds, { models = {}, standing = id => id in kinds } = {}) {
  const frame = { size, at: (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size), middle: id => id.split('_').map(each => (Number(each) + .5) * size) };
  const kindAt = (x, z) => { const id = frame.at(x, z), [mx, mz] = frame.middle(id); return kinds[id]?.(x - mx, z - mz); };
  return { frame, ground: () => 20, openTiles: () => Object.keys(kinds), standsWhole: standing, topAt: (x, z) => kindAt(x, z) === '지붕' ? 30 : -Infinity, wet: (x, z) => kindAt(x, z) === '물' ? {} : undefined,
    ownModels: id => (models[id] ?? []).map(([x, z]) => { const [mx, mz] = frame.middle(id); return [mx + x, mz + z]; }) };
}
/** 지붕이 땅의 4분의 1을 덮은 동네. */
const homes = (x, z) => (Math.floor(x / 40) + Math.floor(z / 40)) % 2 === 0 && Math.floor(x / 40) % 2 === 0 ? '지붕' : '땅';
const grass = () => '땅', river = () => '물';
const views = (world, from = { x: size / 2, z: size / 2 }, [width, height] = [1920, 1080]) => {
  const view = overheadCamera();
  view.resize(width, height);
  return hoverViews(world, view, from);
};
const tilesOf = (world, list) => list.map(({ x, z }) => world.frame.at(x, z));

/** 화면을 40×24 점으로 다시 재어 지붕과 물의 몫, 가운데 네모의 지붕 몫을 낸다. */
function measured(world, { scene, x, z }, part, [width, height] = [1920, 1080]) {
  const eye = overheadCamera(), ray = new Vector3(), got = { roof: 0, wet: 0, middle: 0 };
  eye.resize(width, height);
  eye.pose(scene, part, { x, y: 0, z });
  for (let row = 0; row < 24; row++) for (let col = 0; col < 40; col++) {
    const right = (col + .5) / 20 - 1, up = (row + .5) / 12 - 1;
    ray.set(right, up, .5).unproject(eye.camera).sub(eye.camera.position);
    const far = -eye.camera.position.y / ray.y, px = eye.camera.position.x + ray.x * far, pz = eye.camera.position.z + ray.z * far;
    if (world.topAt(px, pz) > 0) { got.roof += 1 / 960; if (Math.abs(right) < .5 && Math.abs(up) < .5) got.middle += 1 / 240; } else if (world.wet(px, pz)) got.wet += 1 / 960;
  }
  return got;
}

test('풀밭과 산, 물뿐인 조각과 다 무너진 동네는 겨누지 않고 건물이 모인 조각만 가까운 차례로 본다', () => {
  const world = town({ '0_0': grass, '1_0': river, '2_0': homes, '0_1': () => undefined, '1_1': homes, '2_1': homes, '0_2': homes });
  assert.deepEqual(tilesOf(world, views(world, { x: 400, z: 520 })), ['1_1', '0_2', '2_0', '2_1']);
  for (const kinds of [{ '0_0': grass }, { '0_0': river, '1_0': river }, { '0_0': grass, '1_0': river, '0_1': () => undefined }]) assert.deepEqual(views(town(kinds)), [], '산속이나 강 한가운데에는 볼 자리가 없다');
});

test('강이 지나는 조각은 건물이 선 쪽을 겨누고, 화면에 강이 들면 뺀다', () => {
  const half = edge => (x, z) => z < edge ? '물' : homes(x, z), world = town({ '0_0': half(-240) });
  const list = views(world);
  assert.ok(list.length > 0);
  for (const spot of list) for (const part of [0, .5, 1]) { const { wet } = measured(world, spot, part); assert.ok(wet < .1, `${spot.scene.yaw}도 ${part}: 물 ${wet.toFixed(2)}`); }
  const bank = town({ '0_0': half(160) }), near = views(bank);
  assert.ok(near.length >= 2 && near.every(({ scene }) => scene.reach < 620), '강이 넓으면 강가의 동네로 다가간다');
  for (const spot of near) for (const part of [0, .5, 1]) assert.ok(measured(bank, spot, part).wet <= .13);
  assert.deepEqual(views(town({ '0_0': half(440) })), [], '어느 쪽을 겨눠도 강이 크게 들면 보지 않는다');
});

test('전용 모형이 있는 조각이 먼저고 그 모형을 화면 가운데에 둔다. 무너진 모형과 풀밭의 모형은 치지 않는다', () => {
  const world = town({ '0_0': homes, '1_0': homes, '2_0': homes, '0_1': grass }, { models: { '2_0': [[30, 30]], '1_0': [[50, 50]], '0_1': [[0, 0]] } });
  assert.equal(world.topAt(...world.ownModels('2_0')[0]), 30);
  assert.equal(world.topAt(...world.ownModels('1_0')[0]), -Infinity);
  const list = views(world);
  assert.deepEqual(tilesOf(world, list).slice(0, 3), ['2_0', '0_0', '1_0']);
  assert.deepEqual([list[0].x, list[0].z], world.ownModels('2_0')[0]);
});

test('건물이 한구석에만 모였거나 드물면 다가가고, 그래도 없으면 자리마다 돌고 하나뿐이면 두 방향으로 돈다', () => {
  const block = within => (x, z) => Math.abs(x - 120) < within && Math.abs(z - 120) < within ? homes(x, z) : '땅';
  const some = town({ '0_0': block(240) }), closer = views(some);
  assert.ok(closer.length >= 2, String(closer.length));
  for (const spot of closer) { const { roof, middle } = measured(some, spot, .5); assert.ok(spot.scene.reach < 620 && spot.scene.reach >= 380 && roof > .14 && middle > .14, `${spot.scene.reach}m 지붕 ${roof.toFixed(2)}`); }
  // 땅의 8분의 1만 덮은 들판의 집들. 떨어진 자리를 차례로 겨눈 채 돈다.
  const rows = (x, z) => Math.floor(x / 40) % 4 === 0 && Math.floor(z / 40) % 2 === 0 ? '지붕' : '땅', field = views(town({ '0_0': rows }));
  assert.ok(field.length >= 2 && field.every(({ scene }) => scene.ahead === 0 && Math.abs(scene.turn) > 20));
  for (const [i, a] of field.entries()) for (const b of field.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 200, '같은 자리를 되풀이하지 않는다');
  // 집이 한구석에만 있으면 볼 자리가 하나다. 그 자리를 서로 반대로 돈다.
  const corner = views(town({ '0_0': (x, z) => x > 60 && z > 60 ? rows(x, z) : '땅' }));
  assert.equal(corner.length, 2);
  assert.deepEqual([corner[0].x, corner[0].z], [corner[1].x, corner[1].z]);
  assert.ok(corner.every(({ scene }) => scene.ahead === 0 && Math.abs(scene.turn) > 20) && Math.sign(corner[0].scene.turn) === -Math.sign(corner[1].scene.turn));
});

test('자리가 모자라면 같은 자리를 다른 쪽에서 보고, 그래도 다 선 조각 밖은 들이지 않는다', () => {
  const alone = town({ '0_0': homes }), list = views(alone);
  assert.equal(list.length, 4);
  assert.deepEqual([...new Set(list.map(({ scene }) => scene.yaw))].sort((a, b) => a - b), [14, 104, 194, 284]);
  assert.equal(new Set(list.map(({ x, z }) => x + ' ' + z)).size, 1);
  assert.equal(list[1].scene.yaw, 194, '반대쪽이 먼저다');
  const kinds = Object.fromEntries([0, 1, 2, 3].flatMap(x => [0, 1, 2, 3].map(z => [x + '_' + z, homes])));
  const many = town(kinds, { standing: id => id !== '1_1' }), seen = views(many);
  assert.equal(seen.length, 8, '여덟 곳까지다');
  assert.ok(seen.every(({ ids }) => ids.every(id => id in kinds && id !== '1_1')));
  assert.deepEqual(views(town(kinds, { standing: () => false })), []);
});

/** 저장소의 지도 조각으로 만든, 전투를 끝낸 자리 둘레. `stands` 가 있으면 그 자리(장면 좌표)와 조각을 쓴다. */
function real(folder, [lon, lat], stands) {
  const root = new URL(`../public/${folder}tiles/`, import.meta.url), index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root)))), frame = tileFrame(index, Object.keys(index.regions)[0]);
  const open = path => existsSync(new URL(path + '.gz', root)) ? gunzipSync(readFileSync(new URL(path + '.gz', root))) : readFileSync(new URL(path, root));
  const [x, z] = stands?.at ?? frame.point(lon, lat), tiles = new Map((stands?.stands ?? frame.around(x, z, 820).map(({ id }) => id)).map(id => {
    const layers = Object.fromEntries(tileLayers.map(name => [name, JSON.parse(open(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`))])), data = tileScene(index, id, layers);
    return [id, { offset: frame.middle(id), roof: areaIndex(data.structures.buildings), wet: areaIndex(data.surface.water), ground: groundSampler(data.elevation) }];
  }));
  const ask = name => (px, pz) => { const tile = tiles.get(frame.at(px, pz)); return tile?.[name](px - tile.offset[0], pz - tile.offset[1]); }, roof = ask('roof');
  return { from: { x, z }, world: { frame, ground: ask('ground'), openTiles: () => [...tiles.keys()], standsWhole: id => tiles.has(id), topAt: (px, pz) => roof(px, pz) ? 30 : -Infinity, wet: ask('wet'), ownModels: () => [] } };
}
for (const [name, folder, at, least] of [['서울 한강대교', 'cities/seoul/', [126.9588, 37.5203], 3], ['경기도 광주 시내', '', [127.2553, 37.4095], 3]]) test(`${name}에서 돌아온 메뉴는 건물이 모인 자리만 보고 강과 풀밭을 겨누지 않는다`, () => {
  const { world, from } = real(folder, at), list = views(world, from, [1600, 900]);
  assert.ok(list.length >= least, String(list.length));
  for (const spot of list) for (const part of [0, .5, 1]) {
    const { roof, wet, middle } = measured(world, spot, part), said = `${world.frame.at(spot.x, spot.z)} ${spot.scene.yaw}도 ${part}: 지붕 ${roof.toFixed(2)} 가운데 ${middle.toFixed(2)} 물 ${wet.toFixed(2)}`;
    assert.ok(roof > .12 && middle > .1 && wet < .1, said);
  }
});
/** 휴대폰 전투가 `at` 에서 출발한 직후(`start`)와 20초 달린 뒤(`later`)에 다 세운 조각. tile-world.js 를 그대로 돌려 얻는다. */
const stood = (folder, at, way) => JSON.parse(execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../../verification/tile-world/battle-stand.mjs', import.meta.url)), folder, ...at.map(String), way], { encoding: 'utf8' }).trim().split('\n').at(-1));
for (const [name, folder, at, least] of [['한강대교', 'cities/seoul/', [126.9588, 37.5203], .13], ['여의도', 'cities/seoul/', [126.935, 37.528], .17], ['경기도 광주 외곽', '', [127.23, 37.38], .14]]) for (const [way, said] of [['route', '안내하는 길로'], ['manual', '손으로']]) test(`휴대폰으로 ${name}에서 ${said} 달리다 돌아와도 메뉴 뒤의 지도가 움직이고 강이 크게 들지 않는다`, () => {
  const phone = [912, 420], drive = stood(folder, at, way);
  assert.deepEqual(drive.errors, []);
  for (const when of ['start', 'later']) {
    const { world, from } = real(folder, at, drive[when]), list = views(world, from, phone);
    assert.ok(list.length >= 2, `${when} ${drive[when].stands}: ${list.length}`);
    for (const spot of list) for (const part of [0, .25, .5, .75, 1]) {
      const { roof, wet } = measured(world, spot, part, phone);
      assert.ok(spot.scene.ahead > 0 || Math.abs(spot.scene.turn) > 20, '멈춘 구도는 없다');
      assert.ok(roof > least && wet < .1, `${when} ${world.frame.at(spot.x, spot.z)} ${spot.scene.reach}m ${spot.scene.yaw}도 ${part}: 지붕 ${roof.toFixed(3)} 물 ${wet.toFixed(2)}`);
    }
  }
});
