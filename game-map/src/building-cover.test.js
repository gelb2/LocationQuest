// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { record } from './battle/building-record.js';
import { buildingCoverTurn, coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { drawRules } from './shared/draw-rules.js';
import { coverRegion } from './world-real/cover-split.js';
import { coverChooser, coverHouseSteps, solidPieces } from './world-real/occlusion-houses.js';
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
function cover(camera, tile, { drawn = all, region, target, narrow } = {}) {
  const count = chooser.choose(camera, [tile], drawn, region, target, narrow, 663);
  drawBuildingCover(camera, chooser.faces, count);
  return count;
}
/** `faces` 에 적힌 벽과 지붕의 수. */
function facesOf(size) {
  let walls = 0, roofs = 0;
  for (let at = 0; at < size;) { const n = chooser.faces[at]; if (n) { roofs++; at += 2 + n * 2; } else { walls++; at += 7; } }
  return { walls, roofs };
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
  assert.equal(coveredByBuildings(camera, 76, 0, -123, 82, 3, -117), false, '건물 옆');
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

test('건물은 속에 들어가는 볼록한 덩어리로 나뉘고, 덩어리는 바깥벽에서 0.35m 안에 있다', () => {
  const bent = [[0, 0], [30, 0], [30, 12], [12, 12], [12, 30], [0, 30], [0, 0]], yard = rect(20, 20, 40, 40), hole = rect(20, 20, 20, 20);
  const inside = (points, x, y) => { let odd = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [ax, ay] = points[i], [bx, by] = points[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; } return odd; };
  const away = (points, x, y) => Math.min(...points.slice(1).map(([bx, by], i) => { const [ax, ay] = points[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(ax + dx * t - x, ay + dy * t - y); }));
  const areaOf = points => Math.abs(points.reduce((sum, a, k) => { const b = points[(k + 1) % points.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) / 2;
  assert.equal(solidPieces(rect(0, 0, 20, 10)).length, 1);
  assert.ok(Math.abs(areaOf(solidPieces(rect(0, 0, 20, 10))[0]) - 19.3 * 9.3) < 1e-6);
  for (const [ring, holes, whole] of [[bent, [], 576], [bent.toReversed(), [], 576], [yard, [hole], 1200], [yard, [hole.toReversed()], 1200]]) {
    const pieces = solidPieces(ring, holes);
    assert.ok(pieces.length >= 2 && pieces.reduce((sum, piece) => sum + areaOf(piece), 0) > whole * .8, `${pieces.length}개`);
    for (const piece of pieces) piece.forEach((a, k) => {
      const b = piece[(k + 1) % piece.length];
      for (let t = 0; t < 1; t += .1) for (const line of [ring, ...holes]) {
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        assert.equal(inside(line, x, y), line === ring); assert.ok(away(line, x, y) > .3499, `${x}, ${y}`);
      }
    });
  }
  assert.equal(solidPieces(rect(0, 0, 2, 2)).length, 0, '너무 작은 건물');
});

test('눈이 지붕보다 높으면 지붕에 가린 것도 안다', () => {
  const tile = town([house('low', 0, -60, 60, 60, 20)]), behind = [-2, 0, -96, 2, 2, -93], high = eyeAt(0, 60, 40, 0, 0, -60);
  assert.deepEqual(facesOf(cover(high, tile)), { walls: 1, roofs: 1 });
  assert.equal(coveredByBuildings(high, ...behind), true);
  assert.equal(coveredByBuildings(high, -2, 0, -172, 2, 2, -168), false, '지붕 너머로 보이는 것');
  assert.equal(coveredByBuildings(high, -2, 20.5, -62, 2, 22, -58), false, '지붕 위의 것');
  assert.deepEqual(facesOf(cover(eyeAt(0, 12, 40, 0, 5, -60), tile)), { walls: 1, roofs: 0 });
});

test('좁아서 보내지 않는 벽의 자리로는 뒤가 비친다', () => {
  const ring = [[-40, -100], [-.1, -100], [.1, -100], [40, -100], [40, -130], [-40, -130], [-40, -100]], tile = town([{ ...house('slit', 0, 0, 1, 1, 60), ring }]);
  const camera = eyeAt(0, 12, 0, 0, 12, -100), target = { x: 0, y: 12, z: -20 }, middle = [-2, 0, -162, 2, 4, -158], side = [18, 0, -162, 22, 4, -158];
  assert.equal(facesOf(cover(camera, tile, { target })).walls, 1);
  assert.equal(coveredByBuildings(camera, ...middle), true, '모든 벽을 보내는 화면');
  assert.equal(facesOf(cover(camera, tile, { target, narrow: 2 })).walls, 2);
  assert.equal(coveredByBuildings(camera, ...middle), false, '두 화소보다 좁은 벽을 빼는 화면');
  assert.equal(coveredByBuildings(camera, ...side), true);
});

test('40도보다 깊이 내려다보는 장에는 가리개를 고르지도 그리지도 않고, 다시 눕히면 그 장부터 답한다', () => {
  const tile = town([wall()]), behind = [-3, 0, -73, 3, 3, -71], from = degrees => { const turn = degrees * Math.PI / 180; return eyeAt(0, 15 + Math.sin(turn) * 60, -60 + Math.cos(turn) * 60, 0, 15, -60); };
  const low = from(38), high = from(42);
  assert.ok(cover(low, tile) > 0);
  assert.equal(coveredByBuildings(low, ...behind), true);
  const turn = buildingCoverTurn();
  assert.equal(cover(high, tile), 0);
  assert.equal(coveredByBuildings(high, ...behind), false);
  assert.equal(buildingCoverTurn(), turn + 1, '가린 것이 드러났다고 알린다');
  high.position.x += 1; high.updateMatrixWorld();
  cover(high, tile);
  assert.equal(buildingCoverTurn(), turn + 1, '계속 비어 있으면 답이 그대로다');
  assert.ok(cover(low, tile) > 0);
  assert.equal(coveredByBuildings(low, ...behind), true);
});

test('100m보다 먼 시점에서는 가리개를 더 쓴다', () => {
  const tile = town(Array.from({ length: 400 }, (_, i) => house('h' + i, i % 20 * 8 - 76, -60 - Math.floor(i / 20) * 8, 7, 7, 10 + i % 30))), camera = eyeAt(0, 40, 60, 0, 0, -120);
  assert.equal(facesOf(cover(camera, tile, { target: { x: 0, y: 0, z: 0 } })).walls, drawRules().reach.cover.houses);
  assert.equal(facesOf(cover(camera, tile, { target: { x: 0, y: 0, z: -120 } })).walls, drawRules().reach.cover.farHouses);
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
      if (i % 7 === 0) item.holes = [rect(0, 0, w * .4, d * .4)];
      if (i % 5 === 0 && i % 7) item.ring = [[0, 0], [w, 0], [w, d], [w / 2, d], [w / 2, d / 2], [0, d / 2], [0, 0]];
      const put = line => line.map(([a, b]) => [x + a * cos - b * sin, z + a * sin + b * cos]);
      item.ring = put(item.ring); item.holes = item.holes.map(put);
      return item;
    });
    const height = between(3, 70), camera = eyeAt(between(-20, 20), height, 0, between(-30, 30), 0, -height / Math.tan(between(.08, .6)));
    cover(camera, town(buildings));
    const { x: ex, y: ey, z: ez } = camera.position, up = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
    /** 눈에서 그 점까지 건물의 벽이나 지붕에 막히는가. 벽마다 지나는 자리의 높이를 재고, 안으로 들어간 뒤 지붕까지 내려오는지도 본다. */
    const blocked = (px, py, pz) => buildings.some(({ ring: outer, holes, heightM }) => {
      const cuts = [];
      for (const ring of [outer, ...holes]) for (let k = 1; k < ring.length; k++) {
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
  const buildings = Array.from({ length: 400 }, (_, i) => house('h' + i, i % 20 * 20 - 200, -20 - Math.floor(i / 20) * 20, 14, 14, 10 + i % 30)), tile = town(buildings), tiles = [tile], cameras = Array.from({ length: 7 }, (_, x) => eyeAt(x, 12, 0, 0, 5, -60)), target = { x: 0, y: 5, z: -160 };
  const region = coverRegion(), reach = 700, holds = (list, at) => Math.sqrt(list[at] ** 2 + list[at + 1] ** 2) + list[at + 2] <= reach;
  region.house(tile.houses[0]);
  const run = count => { for (let i = 0; i < count; i++) {
    const camera = cameras[i % 7];
    drawBuildingCover(camera, chooser.faces, chooser.choose(camera, tiles, holds, region, target, 2, 663));
    for (let k = 0; k < 300; k++) coveredByBuildings(camera, k - 150, 0, -200, k - 147, 3, -197, 10);
  } };
  run(3000);
  // 다른 일이 끼어든 회차가 있어 여러 번 재고 가장 적은 것을 본다. 쓰레기를 치워 줄어든 회차는 세지 않는다.
  const grown = Array.from({ length: 8 }, () => { const before = process.memoryUsage().heapUsed; run(300); return process.memoryUsage().heapUsed - before; }).filter(bytes => bytes >= 0);
  assert.ok(grown.length && Math.min(...grown) < 300 * 2000, `한 장 2KB 아래: ${grown}`);
  // 카메라가 멈춰 앞에서 고른 것을 쓰는 장도 같다.
  const edge = Float64Array.of(target.x, target.z, reach, 0, 0, 0);
  let scanned = 0;
  const counted = (list, at) => (scanned++, holds(list, at));
  const still = count => { for (let i = 0; i < count; i++) drawBuildingCover(cameras[0], chooser.faces, chooser.choose(cameras[0], tiles, counted, region, target, 2, 663, edge)); };
  still(3000);
  scanned = 0;
  const kept = Array.from({ length: 8 }, () => { const before = process.memoryUsage().heapUsed; still(300); return process.memoryUsage().heapUsed - before; }).filter(bytes => bytes >= 0);
  assert.equal(scanned, 0);
  assert.ok(kept.length && Math.min(...kept) < 300 * 2000, `멈춘 장 2KB 아래: ${kept}`);
});
