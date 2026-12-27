// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { record } from './battle/building-record.js';
import { buildingCoverTurn, coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { coverRegion } from './world-real/cover-split.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';

const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
const house = (id, x, z, w, d, heightM, more) => ({ id, ring: rect(x, z, w, d), holes: [], baseY: 0, heightM, floors: 5, roof: 'flat', ...more });
function town(buildings, replaced = new Set(), battle = true) {
  const tile = { id: 't', offset: [0, 0], group: { visible: true }, housesGroup: { visible: true, parent: {} } };
  tile.coverHouses = drain(coverHouseSteps(buildings, replaced, tile.offset));
  if (battle) tile.houses = buildings.map(item => record(tile, item));
  return tile;
}
/** 전투의 카메라처럼 눈에서 전차를 본다. */
function eyeAt(x, y, z, tx, ty, tz) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .5, 3000);
  camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
  return camera;
}
const all = () => true, chooser = coverChooser();
function cover(camera, tile, { drawn = all, region } = {}) {
  const count = chooser.choose(camera, [tile], drawn, region);
  drawBuildingCover(camera, chooser.faces, count);
  return count;
}
const tank = [-3, 0, -123, 3, 3, -117];
const wall = more => house('wall', 0, -60, 60, 20, 30, more);
const look = () => eyeAt(0, 12, 0, 0, 5, -60);

test('건물 뒤에 완전히 숨은 것만 가렸다고 답한다', () => {
  const camera = look();
  assert.ok(cover(camera, town([wall()])) > 0);
  assert.equal(coveredByBuildings(camera, ...tank), true);
  assert.equal(coveredByBuildings(camera, -3, 0, -33, 3, 3, -27), false, '건물 앞');
  assert.equal(coveredByBuildings(camera, -3, 60, -123, 3, 63, -117), false, '지붕 위');
  assert.equal(coveredByBuildings(camera, 57, 0, -123, 63, 3, -117), false, '건물 옆');
  assert.equal(coveredByBuildings(camera, -3, 0, 5, 3, 3, 10), false, '카메라 뒤');
  assert.equal(coveredByBuildings(camera, -3, 0, -3, 3, 15, 3), false, '카메라를 품은 것');
  assert.equal(coveredByBuildings(camera, 900, 0, -123, 906, 3, -117), false, '화면 밖은 화면 밖 컬링이 맡는다');
  cover(camera, town([wall({ heightM: 18 })]));
  assert.equal(coveredByBuildings(camera, ...tank), true);
  assert.equal(coveredByBuildings(camera, -3, 0, -123, 3, 34, -117), false, '지붕 위로 솟은 것');
});

test('본 카메라의 그 장에만 답한다', () => {
  const camera = look(), other = look(), tile = town([wall()]);
  cover(camera, tile);
  const turn = buildingCoverTurn();
  assert.equal(coveredByBuildings(other, ...tank), false, '거울이나 그림자의 카메라');
  cover(camera, tile);
  assert.equal(buildingCoverTurn(), turn, '아무것도 바뀌지 않았으면 다시 그리지 않는다');
  camera.position.x += 1; camera.updateMatrixWorld();
  assert.equal(coveredByBuildings(camera, ...tank), false, '그림을 그린 뒤에 움직인 카메라');
  cover(camera, tile);
  assert.equal(coveredByBuildings(camera, ...tank), true);
  assert.equal(buildingCoverTurn(), turn + 1);
  drawBuildingCover(camera, chooser.faces, 0);
  assert.equal(coveredByBuildings(camera, ...tank), false, '비운 그림');
  const flat = new OrthographicCamera(-50, 50, 50, -50, .5, 500);
  assert.equal(cover(flat, tile), 0);
  assert.equal(coveredByBuildings(flat, ...tank), false);
});

test('온전히 서 있지 않은 건물은 그 장부터 가리개가 아니다', () => {
  const hurt = { state: 'collapsing', hp: 100, group: {}, leanAngle: .01, targetLean: .01, shake: .1, pushed: .1, bare: true, special: true, over: true };
  for (const [key, value] of Object.entries(hurt)) {
    const camera = look(), tile = town([wall()]);
    cover(camera, tile);
    assert.equal(coveredByBuildings(camera, ...tank), true);
    tile.houses[0][key] = value;
    cover(camera, tile);
    assert.equal(coveredByBuildings(camera, ...tank), false, key);
  }
});

test('뚫린 건물, 다른 모형이 선 자리, 옅어지는 건물, 화면에 없는 벽은 가리개가 아니다', () => {
  const none = (tile, set, why) => { const camera = look(); assert.equal(cover(camera, tile, set), 0, why); assert.equal(coveredByBuildings(camera, ...tank), false, why); };
  none(town([wall({ settings: { entrance: { type: 'pilotis' } } })]), {}, '필로티');
  none(town([wall({ roof: 'hanok' })]), {}, '한옥');
  none(town([wall()], new Set(['wall'])), {}, '전용 모형');
  for (const hide of [tile => { tile.group.visible = false; }, tile => { tile.housesGroup.visible = false; }, tile => { tile.housesGroup.parent = null; }, tile => { tile.housesGroup = undefined; }]) {
    const tile = town([wall()]);
    hide(tile);
    none(tile, {}, '벽이 화면에 서지 않은 조각');
  }
  none(town([wall()]), { drawn: () => false }, '그리는 끝 밖');
  const region = coverRegion(), tile = town([wall()]);
  region.house(tile.houses[0]);
  none(tile, { region }, '옅어지는 건물');
  region.clear();
  const camera = look();
  cover(camera, tile, { region });
  assert.equal(coveredByBuildings(camera, ...tank), true, '다 돌아온 건물');
});

test('안마당에 선 것은 그 건물에 가리지 않는다', () => {
  const ring = house('court', 0, -80, 80, 80, 12, { holes: [rect(0, -80, 60, 60)] }), camera = eyeAt(0, 90, 40, 0, 0, -80);
  cover(camera, town([ring]));
  assert.equal(coveredByBuildings(camera, -2, 0, -92, 2, 3, -88), false);
});

test('움직이는 것은 0.05초 앞까지 보고, 가리는 넓이가 화면의 15%보다 작은 장은 건너뛴다', () => {
  const camera = look();
  cover(camera, town([wall()]));
  let still = 0;
  for (let x = 0; x < 80; x += .5) {
    const box = [x - 3, 0, -123, x + 3, 3, -117], hidden = coveredByBuildings(camera, ...box);
    if (hidden) still++;
    if (coveredByBuildings(camera, ...box, 60)) { assert.equal(hidden, true); still--; }
  }
  assert.ok(still > 0, '빠른 것은 가장자리에서 먼저 나온다');
  const small = eyeAt(0, 12, 0, 0, 5, -60);
  assert.ok(cover(small, town([house('small', 0, -60, 12, 12, 16)])) > 0);
  assert.equal(coveredByBuildings(small, -1, 0, -80, 1, 1, -78), false);
});

test('무작위 마을에서 조금이라도 보이는 것을 가렸다고 하지 않는다', () => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a, b) => a + random() * (b - a);
  let hidden = 0;
  for (let round = 0; round < 60; round++) {
    const buildings = Array.from({ length: 90 }, (_, i) => {
      const x = between(-150, 150), z = between(-220, -10), w = between(8, 40), d = between(8, 30), turn = between(0, 3), cos = Math.cos(turn), sin = Math.sin(turn);
      const item = house('h' + i, 0, 0, w, d, between(6, 45));
      if (i % 5 === 0) item.ring = [[0, 0], [w, 0], [w, d], [w / 2, d], [w / 2, d / 2], [0, d / 2], [0, 0]];
      item.ring = item.ring.map(([a, b]) => [x + a * cos - b * sin, z + a * sin + b * cos]);
      return item;
    });
    const height = between(3, 70), camera = eyeAt(between(-20, 20), height, 0, between(-30, 30), 0, -height / Math.tan(between(.08, .6)));
    cover(camera, town(buildings));
    const { x: ex, y: ey, z: ez } = camera.position, up = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
    /** 눈에서 그 점까지 건물의 벽이나 지붕에 막히는가. 벽마다 지나는 자리의 높이를 재고, 안으로 들어간 뒤 지붕까지 내려오는지도 본다. */
    const blocked = (px, py, pz) => buildings.some(({ ring, heightM }) => {
      const cuts = [];
      for (let k = 1; k < ring.length; k++) {
        const [ax, az] = ring[k - 1], [bx, bz] = ring[k], ux = px - ex, uz = pz - ez, vx = bx - ax, vz = bz - az, den = ux * vz - uz * vx;
        if (!den) continue;
        const t = ((ax - ex) * vz - (az - ez) * vx) / den, s = ((ax - ex) * uz - (az - ez) * ux) / den;
        if (t > 0 && s >= 0 && s <= 1) cuts.push(t);
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const from = cuts[k], to = Math.min(1, cuts[k + 1]);
        if (from < 1 && Math.min(ey + (py - ey) * from, ey + (py - ey) * to) < heightM) return true;
      }
      return false;
    });
    for (let i = 0; i < 300; i++) {
      const w = between(1, 12), h = between(.5, 8), x = between(-160, 160), z = between(-240, -12), box = [x, 0, z, x + w, h, z + w];
      if (!coveredByBuildings(camera, ...box)) continue;
      hidden++;
      for (let k = 0; k < 24; k++) {
        const p = k < 8 ? [k & 1 ? box[3] : x, k & 2 ? h : 0, k & 4 ? box[5] : z] : [between(x, box[3]), between(0, h), between(z, box[5])];
        const cw = up[3] * p[0] + up[7] * p[1] + up[11] * p[2] + up[15], cx = (up[0] * p[0] + up[4] * p[1] + up[8] * p[2] + up[12]) / cw, cy = (up[1] * p[0] + up[5] * p[1] + up[9] * p[2] + up[13]) / cw;
        if (cw > .5 && Math.abs(cx) <= 1 && Math.abs(cy) <= 1) assert.ok(blocked(...p), `${round}번째 마을의 ${box.map(v => v.toFixed(1))}`);
      }
    }
  }
  assert.ok(hidden > 300, `가린 것 ${hidden}`);
});

test('한 장에 새 객체를 쌓지 않는다', () => {
  const buildings = Array.from({ length: 400 }, (_, i) => house('h' + i, i % 20 * 20 - 200, -20 - Math.floor(i / 20) * 20, 14, 14, 10 + i % 30)), tile = town(buildings), tiles = [tile], cameras = Array.from({ length: 7 }, (_, x) => eyeAt(x, 12, 0, 0, 5, -60));
  const run = count => { for (let i = 0; i < count; i++) {
    const camera = cameras[i % 7];
    drawBuildingCover(camera, chooser.faces, chooser.choose(camera, tiles, all, undefined));
    for (let k = 0; k < 300; k++) coveredByBuildings(camera, k - 150, 0, -200, k - 147, 3, -197, 10);
  } };
  run(3000);
  // 다른 일이 끼어든 회차가 있어 여러 번 재고 가장 적은 것을 본다. 쓰레기를 치워 줄어든 회차는 세지 않는다.
  const grown = Array.from({ length: 8 }, () => { const before = process.memoryUsage().heapUsed; run(300); return process.memoryUsage().heapUsed - before; }).filter(bytes => bytes >= 0);
  assert.ok(grown.length && Math.min(...grown) < 300 * 2000, `한 장 2KB 아래: ${grown}`);
});
