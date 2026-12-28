// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, stockAll } from './battle-unit-stock.fixture.mjs';
import { drawBuildingCover } from './shared/building-cover.js';
import { openShadowSight } from './battle/shadow-sight.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { drawn, scene } = await import('./battle/scene.js'), { unitDraw } = await import('./battle/unit-draw.js');
const made = await stockAll(), { crowd } = made, all = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec })));
const camera = new T.PerspectiveCamera(44, 1440 / 663, .5, 9500), sun = new T.OrthographicCamera(-300, 300, 300, -300, 1, 4000), shadows = { clear() {}, lay() {} };
sun.position.set(300, 420, 200); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
let now = 0;
drawn.placed = () => crowd.arrange(camera, shadows, now += 1 / 60);
after(() => made.dispose());
/** 해의 카메라를 정하고 그림자의 목록을 만든다. 그림자 지도의 가로는 2,048칸이다. */
const sight = openShadowSight(), shadeWith = (from, redrawn) => { sight.take(camera, from, 2048); crowd.shade(sight, redrawn, shadows); };
// 고르기만 본다. 쉬는 그림자는 battle-unit-draw.test.js 에서 본다.
unitDraw.rest = false;

let seed = 11;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * random(), turn = () => between(0, Math.PI * 2);
const units = all.map(({ kind, spec }, i) => {
  const unit = game.late.takeUnit(kind, spec), burnt = i % 3 === 0, { root, turretGrp } = unit;
  root.visible = true;
  root.position.set(between(-70, 70), kind === 'air' || kind === 'jet' ? between(10, 40) : between(0, 6), between(-70, 70)); root.rotation.set(between(-.2, .2), turn(), between(-.2, .2));
  if (turretGrp) turretGrp.rotation.y = turn();
  if (burnt) {
    assets.applyScorchedWreckMaterials({ root, kind: kind === 'jet' ? 'air' : kind, hpGroup: unit.hpGroup });
    unit.hpGroup.visible = false;
    unit.bodyPivot?.scale.set(1.16, .46, 1.12);
    if (turretGrp) { turretGrp.matrixWorldAutoUpdate = false; turretGrp.matrixWorld.makeRotationFromEuler(new T.Euler(1, turn(), .4)).setPosition(root.position.x + between(-14, 14), between(0, 9), root.position.z + between(-14, 14)); turretGrp.matrixWorldNeedsUpdate = true; }
  } else if (unit.muzzleFlash) { unit.muzzleFlash.visible = true; unit.muzzleFlash.scale.setScalar(1.3); }
  for (const cone of unit.abCones ?? []) cone.scale.set(1.1, 1.8, 1.1);
  const copy = made.owner.get(root), row = crowd.kinds.flatMap(kind => kind.units).find(each => each.copy === copy);
  for (const time of [1, 3, 5, 7]) copy.see([700, 300, 100][i % 3], time);
  return { kind, spec, unit, copy, row };
});
const frustum = new T.Frustum(), round = new T.Sphere(), view = new T.Matrix4(), point = new T.Vector3(), corners = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const local = new Float64Array(24), beyond = (k, array, at) => local[k] * array[at] + local[k + 1] * array[at + 1] + local[k + 2] * array[at + 2] + local[k + 3] < 0;
/** 삼각형 하나라도 여섯 평면 안에 걸치는지. 한 평면의 바깥에 세 꼭짓점이 모두 있는 것만 밖으로 본다. */
function meets(geometry, matrix, planes) {
  // 정점을 모두 담는 공이 한 평면의 바깥이면 삼각형을 하나씩 볼 것도 없다.
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  round.copy(geometry.boundingSphere).applyMatrix4(matrix);
  if (planes.some(plane => plane.distanceToSphere(round) < 0)) return false;
  const { attributes: { position: { array, count: points } }, index, drawRange: { start, count } } = geometry, end = Math.min(index?.count ?? points, start + count), m = matrix.elements;
  // 정점마다 옮기지 않고 평면을 도형의 좌표로 옮긴다.
  planes.forEach(({ normal: { x, y, z }, constant }, k) => { for (let i = 0; i < 4; i++) local[k * 4 + i] = x * m[i * 4] + y * m[i * 4 + 1] + z * m[i * 4 + 2] + (i === 3 ? constant : 0); });
  for (let i = start; i < end; i += 3) {
    const a = (index ? index.array[i] : i) * 3, b = (index ? index.array[i + 1] : i + 1) * 3, c = (index ? index.array[i + 2] : i + 2) * 3;
    let k = 0;
    while (k < 24 && !(beyond(k, array, a) && beyond(k, array, b) && beyond(k, array, c))) k += 4;
    if (k === 24) return true;
  }
  return false;
}
/** 묶기 전에 부품을 고르던 그대로: 지금 보이는 부품과 그 자리. */
function partsOf({ unit: { root }, row }, own) {
  const list = [];
  for (const object of own ? row.parts.map(({ object }) => object) : row.extras) {
    if (!object.visible || object.userData.shadowOnly) continue;
    let at = object; while (at !== root && at.visible) at = at.parent;
    if (at !== root) continue;
    if (!object.isInstancedMesh || own) { list.push([object.geometry, object.matrixWorld]); continue; }
    for (let i = 0; i < object.count; i += 7) { const each = new T.Matrix4(); object.getMatrixAt(i, each); list.push([object.geometry, each.premultiply(object.matrixWorld)]); }
  }
  return list;
}
/** 기체 하나를 화면의 가장자리와 귀퉁이, 바로 앞에 두는 카메라. */
function* views() {
  for (const { unit: { root }, spec } of units) {
    const long = spec.size.length ?? 8;
    for (const away of [3, 12, 45, 160]) for (const aside of [.2, .9, 1.15, 1.5]) {
      const at = turn(), lean = between(-.05, 1.2), half = Math.atan(Math.tan(T.MathUtils.degToRad(22)) * camera.aspect);
      camera.position.set(Math.sin(at) * Math.cos(lean), Math.sin(lean), Math.cos(at) * Math.cos(lean)).multiplyScalar(away + long / 2).add(root.position);
      camera.lookAt(root.position);
      // 옆으로 돌려 기체를 가장자리에 걸친다.
      camera.rotateY(half * aside * (random() < .5 ? 1 : -1)); if (random() < .5) camera.rotateX(T.MathUtils.degToRad(22) * between(-1.3, 1.3));
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      yield;
    }
  }
}

test('화면에 한 조각이라도 걸친 기체는 빠지지 않고, 나머지는 거의 다 뺀다', () => {
  let missing = 0, kept = 0, needed = 0;
  for (const _ of views()) {
    drawn.begin(); drawn.end();
    const rows = new Set(crowd.kinds.flatMap(({ lists }) => lists.flatMap(({ place, count }) => Array.from({ length: count }, (_, i) => place.array[i * 2]))));
    for (const each of units) {
      const inside = partsOf(each, true).some(([geometry, matrix]) => meets(geometry, matrix, frustum.planes));
      const has = rows.has(each.row.row);
      assert.equal(has, !each.copy.hidden);
      if (inside) { needed++; assert.ok(has, `${each.spec.id} 이(가) 화면에서 빠졌다`); } else if (has) kept++; else missing++;
      // 궤도판, 포구 불꽃, 항법등, 배기 불꽃도 화면에 걸치면 남는다.
      if (each.unit.root.unseen) assert.ok(!partsOf(each).some(([geometry, matrix]) => meets(geometry, matrix, frustum.planes)), `${each.spec.id} 의 딸린 부품이 빠졌다`);
    }
    // 묶음의 경계는 든 기체를 모두 담는다.
    for (const { lists } of crowd.kinds) for (const { count, meshes: [mesh] } of lists) if (count) assert.ok(frustum.intersectsObject(mesh), mesh.name);
  }
  assert.ok(needed > 1000 && missing > kept * 8, `${needed} ${kept} ${missing}`);
});

test('체력 막대는 네 귀퉁이 가운데 하나라도 화면에 들면 그리고, 화면 밖의 바탕과 눈금은 저마다 뺀다', () => {
  const at = new T.Matrix4();
  // 체력이 준 눈금은 짧아지고 왼쪽으로 붙어, 바탕의 한쪽만 화면에 걸리면 눈금은 화면 밖이다(game-mode/src/enemies/combat.js).
  units.forEach(({ unit: { fill, barW } }, i) => { fill.scale.x = [1, .5, .1][i % 3]; fill.position.x = -(barW * (1 - fill.scale.x)) / 2; });
  for (const _ of views()) {
    for (const { unit: { hpGroup } } of units) hpGroup.lookAt(camera.position);
    drawn.begin(); drawn.end();
    const shown = new Set();
    for (let i = 0; i < crowd.bars.count; i++) { crowd.bars.getMatrixAt(i, at); shown.add(point.setFromMatrixPosition(at).add(crowd.table.anchor).toArray().map(value => value.toFixed(1)).join());
      round.center.copy(point); round.radius = at.getMaxScaleOnAxis() * .75; assert.ok(frustum.intersectsSphere(round), '화면 밖의 막대를 보낸다'); }
    for (const { unit: { hpGroup }, spec } of units) if (hpGroup.visible) for (const bar of hpGroup.children) {
      const { width, height } = bar.geometry.parameters, inside = [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([x, y]) => frustum.containsPoint(point.set(x * width / 2, y * height / 2, 0).applyMatrix4(bar.matrixWorld)));
      if (inside) assert.ok(shown.has(point.setFromMatrixPosition(bar.matrixWorld).toArray().map(value => value.toFixed(1)).join()), spec.id);
    }
    if (crowd.bars.count) assert.ok(frustum.intersectsObject(crowd.bars));
  }
});

/** 움직이는 그림자를 드리우는 줄. */
const cast = () => [crowd.shades.near, crowd.shades.far].flatMap(({ place, count }) => Array.from({ length: count }, (_, i) => place.array[i * 2]));

/** `from` 에서 `way` 로 `long` m 뻗은 선이 화면을 지나는지. */
function crosses(from, way, long) {
  let near = 0, far = long;
  for (const plane of frustum.planes) {
    const at = plane.distanceToPoint(from), by = plane.normal.dot(way);
    if (by > 0) near = Math.max(near, -at / by); else if (by < 0) far = Math.min(far, at / -by); else if (at < 0) return false;
  }
  return near <= far;
}

test('화면에 닿을 수 있는 그림자는 빠지지 않고, 닿지 않는 그림자는 뺀다', () => {
  const fall = sun.getWorldDirection(new T.Vector3()), sky = new T.Frustum().setFromProjectionMatrix(view.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
  let missing = 0, needed = 0;
  for (const _ of views()) {
    drawn.begin();
    shadeWith(sun, false);
    drawn.end();
    const rows = new Set(cast());
    for (const each of units) {
      if (rows.has(each.row.row)) { needed++; continue; }
      missing++;
      // 정점마다 해의 방향으로 땅(0m) 아래까지 내려가며 본다.
      for (const { object } of each.row.parts) if (object.userData.shadowOnly && object.visible) {
        // 구간을 정하지 않은 도형의 drawRange 는 끝이 없다. 색인의 끝에서 멈춘다.
        const { array } = object.geometry.attributes.position, { index, drawRange: { start, count } } = object.geometry, end = Math.min(index.count, start + count);
        for (let i = start; i < end; i += 41) {
          corners[0].fromArray(array, index.array[i] * 3).applyMatrix4(object.matrixWorld);
          if (!sky.containsPoint(corners[0])) continue;
          assert.ok(!crosses(corners[0], fall, Math.max(0, corners[0].y + 2) / -fall.y), `${each.spec.id} 의 그림자가 빠졌다`);
        }
      }
    }
    for (const { count, meshes: [mesh] } of crowd.shades.all) if (count) assert.ok(sky.intersectsObject(mesh));
  }
  assert.ok(missing > needed / 2, `${needed} ${missing}`);
});

test('건물에 가린 기체는 부품과 그림자까지 목록에서 빼고, visible 은 끄지 않는다', () => {
  camera.position.set(0, 3, 200); camera.lookAt(0, 3, 0); camera.updateMatrixWorld();
  const [each, front] = units.filter(({ kind, unit }) => kind === 'heavy' && unit.hpGroup.visible), spots = units.map(({ unit: { root } }) => [root, root.position.clone(), root.visible]);
  for (const { unit: { root } } of units) root.visible = root === each.unit.root || root === front.unit.root;
  each.unit.root.position.set(0, 0, 0); front.unit.root.position.set(0, 0, 150);
  // 100m 앞에 선 벽 하나.
  const wall = new Float64Array([0, -90, 100, 90, 100, -5, 60]), look = () => { drawn.begin(); const list = [...scene.children]; shadeWith(sun, false); drawn.end(); return list; };
  const owns = list => list.some(object => each.row.extras.includes(object));
  drawBuildingCover(camera, wall, 0);
  each.copy.see(700, 11, 40); each.copy.see(700, 13, 40);
  assert.ok(owns(look()));
  assert.equal(each.copy.hidden, false);
  drawBuildingCover(camera, wall, wall.length);
  assert.ok(!owns(look()));
  assert.deepEqual([each.copy.hidden, each.unit.root.unseen, each.unit.root.visible], [true, true, true]);
  assert.deepEqual([front.copy.hidden, front.unit.root.unseen], [false, false], '벽 앞의 기체는 남는다');
  assert.equal(crowd.bars.count, 2, '가린 기체의 체력 막대도 뺀다');
  assert.deepEqual([each, front].map(({ row: { row } }) => cast().includes(row)), [false, true], '그림자가 떨어지는 땅까지 벽 뒤에 들면 그림자도 뺀다');
  drawBuildingCover(camera, wall, 0); look();
  assert.equal(each.copy.hidden, false);
  for (const [root, at, visible] of spots) { root.position.copy(at); root.visible = visible; }
});

test('그리는 끝 밖의 기체는 모형도 그림자도 보내지 않고, 돌아오면 다시 그린다', () => {
  const [each] = units, { root } = each.unit, gather = () => { drawn.begin(); shadeWith(sun, false); drawn.end(); return cast().filter(row => row === each.row.row).length; };
  for (const other of units) other.unit.root.visible = other === each;
  camera.position.set(root.position.x, 5, root.position.z + 40); camera.lookAt(root.position);
  each.copy.see(300, 20, 40); each.copy.see(300, 30, 40);
  assert.deepEqual([gather(), each.copy.hidden], [1, false]);
  each.copy.see(9, 40, 640); each.copy.see(9, 50, 640);
  assert.equal(each.copy.level, 4);
  assert.deepEqual([gather(), each.copy.hidden, root.unseen, root.visible], [0, true, true, true]);
  each.copy.see(300, 60, 40); each.copy.see(300, 70, 40);
  assert.deepEqual([gather(), each.copy.hidden], [1, false]);
});
