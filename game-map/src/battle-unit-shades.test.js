// 정본: [유닛의 그림자](../../design/BATTLE-CANON.md#유닛의-그림자)
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { fleet, game, stockAll } from './battle-unit-stock.fixture.mjs';
import { compare } from '../../game-mode/tools/unit-factory/shades/shrink.mjs';
import { shades } from './shared/draw-rules.js';
import { openShadowSight } from './battle/shadow-sight.js';
import { mirrorSight } from './shared/mirror-sight.js';
import { castLayer, stillLayer } from './shared/unit-layers.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { camera, drawn, layer } = await import('./battle/scene.js'), { mostBones } = await import('./battle/unit-draw-pose.js');
// 그림자 도형은 줄이기 전의 모형으로 짓는다(tools/unit-factory/shades/make.mjs). 같은 모형과 견준다.
const made = await stockAll({ whole: true }), { crowd } = made, shadows = { clear() {}, lay() {} };
drawn.placed = () => crowd.arrange(camera, shadows);
after(() => made.dispose());
/** 해의 카메라를 정하고 그림자의 목록을 만든다. 그림자 지도의 가로는 2,048칸이다. */
const sight = openShadowSight(), shadeWith = (from, redrawn) => { sight.take(camera, from, 2048); crowd.shade(sight, redrawn, shadows); };

let seed = 11;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, angle = () => random() * Math.PI * 2;
const units = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec }))).map(({ kind, spec }, i) => {
  const unit = game.late.takeUnit(kind, spec), copy = made.owner.get(unit.root);
  unit.root.visible = true;
  unit.root.position.set(i % 8 * 24 - 84, random() * 8, Math.floor(i / 8) * 26 - 40);
  unit.root.rotation.set(random() * .2, angle(), random() * .2);
  if (unit.turretGrp) unit.turretGrp.rotation.y = angle();
  if (unit.barrelRecoilGrp) unit.barrelRecoilGrp.position.z = -random() * .8;
  for (const rotor of [unit.mainRotor, unit.upperRotor]) if (rotor) rotor.rotation.y = angle();
  unit.root.updateMatrixWorld(true);
  return { kind, spec, unit, copy, row: crowd.kinds.flatMap(each => each.units).find(each => each.copy === copy) };
});
camera.position.set(0, 420, .01); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
const { near, far, still, newly } = crowd.shades, rowTexels = 1 + 3 * mostBones;
/** 해의 카메라. `half` 는 그림자 지도의 반폭(m)이다. */
function sunOf(half) {
  const sun = new T.OrthographicCamera(-half, half, half, -half, 1, 4000);
  sun.position.set(300, 900, 200); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  return sun;
}
const shade = (half, redrawn = false) => { drawn.begin(); shadeWith(sunOf(half), redrawn); drawn.end(); };
const rowsOf = ({ place, count }) => Array.from({ length: count }, (_, i) => place.array[i * 2]);
/** 표에 적힌 도형. 세모는 [x, y, z, 무리] 셋이고, 한 점에 모인 남는 칸은 뺀다. */
function facesOf(list, row) {
  const { place: { array }, meshes: [{ material: { uniforms: { shapes: { value: { image: { data, width } } } } } }] } = list, line = array[rowsOf(list).indexOf(row) * 2 + 1];
  return Array.from({ length: width / 3 }, (_, i) => [0, 1, 2].map(k => { const at = (line * width + i * 3 + k) * 4; return [data[at] / 100, data[at + 1] / 100, data[at + 2] / 100, data[at + 3]]; }))
    .filter(([a, b, c]) => a.join() !== b.join() && b.join() !== c.join() && c.join() !== a.join());
}
/** 중간 모형에서 그림자를 드리우던 부품. */
function modelOf({ parts, bones }) {
  const faces = [], v = new T.Vector3();
  for (const { object } of parts) if (object.userData.shadowOnly) {
    const { index, attributes: { position }, drawRange: { start, count } } = object.geometry, end = Math.min(index.count, start + count);
    for (let i = start; i < end; i += 3) faces.push([0, 1, 2].map(k => [...v.fromBufferAttribute(position, index.array[i + k]), bones.indexOf(object.parent)]));
  }
  return faces;
}
const suns = [[30, 40], [45, 130], [60, 250], [85, 0]].map(([height, side]) => { const h = height * Math.PI / 180, a = side * Math.PI / 180; return [-Math.cos(h) * Math.sin(a), -Math.sin(h), -Math.cos(h) * Math.cos(a)]; });

test('지어 둔 도형의 그림자는 지금 모형의 그림자와 같다', () => {
  // 가까운 도형은 지도 한 칸(12.7cm)으로, 먼 도형은 반폭 280m의 한 칸(27cm)으로 견준다.
  const worst = { near: 0, far: 0 };
  for (const [name, list, half, texel] of [['near', near, 130, .127], ['far', far, 280, .273]]) {
    shade(half);
    for (const { spec, row } of units) {
      const { table } = crowd.table, poses = row.bones.map((_, k) => [...table.subarray((row.row * rowTexels + 1 + k * 3) * 4, (row.row * rowTexels + 4 + k * 3) * 4)]);
      const target = modelOf(row), faces = facesOf(list, row.row), picture = compare(target, suns.map(sun => [poses, sun]), texel);
      picture.change([], faces);
      const off = picture.share();
      worst[name] = Math.max(worst[name], off);
      assert.ok(faces.length <= shades[name], `${spec.id} ${name} 의 세모 ${faces.length}개`);
      assert.ok(off < (name === 'near' ? .04 : .12), `${spec.id} ${name} 의 그림자가 모형과 ${(off * 100).toFixed(1)}% 다르다. 모형을 고쳤으면 도형을 다시 짓는다(game-mode/README.md#그림자-도형)`);
    }
  }
  console.log('가장 많이 다른 몫', worst);
});

test('그림자 지도의 한 칸과 유닛의 단계로 도형을 고르고, 기종이 섞여도 한 번에 그린다', () => {
  let time = 10;
  const level = (list, pixels) => { for (let i = 0; i < 6; i++) { time += 2; for (const { copy } of list) copy.see(pixels, time); } }, all = units.map(({ row }) => row.row).sort((a, b) => a - b), sorted = list => rowsOf(list).sort((a, b) => a - b);
  level(units, 2000);
  for (const half of [130, 190]) { shade(half); assert.deepEqual([sorted(near), far.count], [all, 0]); }
  for (const half of [280, 420]) { shade(half); assert.deepEqual([near.count, sorted(far)], [0, all]); }
  // 임포스터 자리에 있는 유닛은 가까운 그림자에서도 먼 도형을 드리운다.
  units[0].copy.carded = true;
  assert.ok([near, far, still, newly].every(({ meshes }) => meshes.length === 1));
  const masks = () => [near, far, still, newly].map(({ meshes: [mesh] }) => mesh.layers.mask), own = [1 << castLayer, 1 << castLayer, 1 << stillLayer, 0];
  assert.deepEqual(masks(), own);
  // 전투를 열 때 장면을 통째로 본 화면 층에 올린다(battle/index.js). 그림자의 묶음은 제 층에 남는다.
  layer(crowd.group);
  assert.deepEqual(masks(), own);
});

test('본 화면 밖이라도 물의 거울에 닿는 그림자는 남긴다', () => {
  const [{ unit: { root }, row }] = units, away = new T.PerspectiveCamera(44, 1.6, .5, 900), home = camera.matrixWorld.clone(), at = root.position;
  const cast = () => { shade(190); return [near, far].flatMap(rowsOf).includes(row.row); };
  camera.position.set(2000, 30, 2000); camera.lookAt(4000, 0, 4000); camera.updateMatrixWorld();
  assert.equal(cast(), false);
  away.position.set(at.x, 40, at.z + 60); away.lookAt(at); away.updateMatrixWorld(); away.updateProjectionMatrix();
  mirrorSight.camera = away;
  assert.equal(cast(), true);
  away.lookAt(at.x, 40, at.z + 600); away.updateMatrixWorld();
  assert.equal(cast(), false);
  mirrorSight.camera = undefined;
  camera.matrixWorld.copy(home); home.decompose(camera.position, camera.quaternion, camera.scale); camera.updateMatrixWorld();
});
