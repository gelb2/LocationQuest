// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { areaIndex } from './mapped/area-index.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { facadeEnds, facadePropSteps, gwangjuFacadeCapacity, makeFacadeProps, propStride, streetIndex } from './world-real/facade-props.js';
import { hold } from './shared/draw-rules.js';
import { districtPalette, buildingStyle } from './mapped/spatial.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';
import { isTrading, streetWalls } from './world-real/ground-floor.js';
import { drain } from './world-real/steps.js';

const tiles = new URL('../public/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles)));
// The market's tile: the densest streets of the city.
const id = '13_17', files = readdirSync(new URL(id + '/', tiles)), layers = {};
for (const name of tileLayers) layers[name] = JSON.parse(readFileSync(new URL(`${id}/${files.find(file => file.startsWith(name + '-') && file.endsWith('.json'))}`, tiles)));
const data = tileScene(index, id, layers), built = areaIndex(data.structures.buildings);
const placed = drain(facadePropSteps(data.structures.buildings, new Set(), () => false, { ground: () => -Infinity, built, street: streetIndex(data) }));

test('wall props hang outside their walls, never inside a building that stands higher', () => {
  for (const kind of ['frame', 'unit', 'hood']) {
    const list = placed[kind];
    assert.ok(list.length / propStride > 1000, kind);
    for (let at = 0; at < list.length; at += propStride) {
      const [x, y, z, angle] = list.subarray(at, at + 4), ox = Math.cos(angle), oz = Math.sin(angle);
      const out = [x + ox * .6, z + oz * .6], inside = data.structures.buildings.find(item => containsPoint(item, out));
      assert.ok(!inside || inside.baseY + inside.heightM < y + .1, `${kind} at ${x}, ${z}`);
    }
  }
});

test('the ground floor of a shop front carries no window props', () => {
  const street = streetIndex(data);
  let checked = 0;
  for (const item of data.structures.buildings.filter(isTrading)) for (const { wall } of streetWalls(item, street, built).slice(0, 3)) {
    for (let at = 0; at < placed.frame.length; at += propStride) {
      const [along, off] = wall.project(placed.frame[at], placed.frame[at + 2]);
      if (Math.abs(off) > .02 || along < 0 || along > wall.length) continue;
      assert.ok(placed.frame[at + 1] > item.baseY + 2.9, item.id);
      checked++;
    }
  }
  assert.ok(checked > 500);
  assert.ok(placed.guard.length > 0 && placed.rail.length > 0 && placed.pipe.length > 0);
});

test('a cut window gets parts no wider than what shows, and a ribbon of glass gets a sill, a head and mullions', () => {
  // Every frame lies within the wall it hangs on: its centre and half its scaled width (0.95 m at full width) stay inside.
  const walls = data.structures.buildings.flatMap(item => item.ring.slice(1).map((point, index) => wallFrame(item.ring[index], point)));
  let cut = 0;
  for (let at = 0; at < placed.frame.length; at += propStride * 7) {
    const width = placed.frame[at + 4], wall = walls.find(each => { const [along, off] = each.project(placed.frame[at], placed.frame[at + 2]); return Math.abs(off) < .02 && along > -.01 && along < each.length + .01; });
    assert.ok(wall, 'frame on a wall');
    const [along] = wall.project(placed.frame[at], placed.frame[at + 2]);
    assert.ok(along - .85 * width > 0 && along + .85 * width < wall.length + 1e-3, `${along} ${width} ${wall.length}`);
    if (width < .999) cut++;
  }
  assert.ok(cut > 20, `cut ${cut}`);
  const ribbons = data.structures.buildings.filter(item => districtPalette[buildingStyle(item)].pattern === 'glass' && item.heightM > 6);
  assert.ok(ribbons.length > 0 && placed.band.length / propStride > ribbons.length && placed.fin.length > placed.band.length);
});

test('the props shown around a close camera stay within their reach and leave out what is behind it', async () => {
  const THREE = await import('three');
  const props = makeFacadeProps(), copy = Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()]));
  props.add('tile', [0, 0], copy);
  const [x, y, z] = placed.frame;
  const camera = new THREE.PerspectiveCamera(47, 1.6, .5, 2000);
  camera.position.set(x + Math.cos(placed.frame[3]) * 20, y + 2, z + Math.sin(placed.frame[3]) * 20);
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld();
  props.update(camera);
  const counts = props.counts();
  assert.ok(counts.frame > 0 && counts.unit > 0);
  const ahead = new THREE.Vector3();
  camera.getWorldDirection(ahead);
  props.group.children.forEach(mesh => {
    const reach = facadeEnds(false)[mesh.name.split(' ').at(-1)], m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const dx = m[i * 16 + 12] - camera.position.x, dz = m[i * 16 + 14] - camera.position.z, away = Math.hypot(dx, dz);
      assert.ok(away <= reach, mesh.name);
      assert.ok(away < 12 || (dx * ahead.x + dz * ahead.z) > 0, mesh.name);
    }
  });
  // Seen from above, none are drawn.
  props.update(new THREE.OrthographicCamera());
  assert.equal(props.group.visible, false);
  props.dispose();
});

test('자리를 미리 잡으면 가장 빽빽한 거리에서도 묶음을 다시 만들지 않는다', async () => {
  const THREE = await import('three');
  const props = makeFacadeProps(gwangjuFacadeCapacity), meshes = [...props.group.children], camera = new THREE.PerspectiveCamera(50, 21 / 9, .5, 2000), centre = new THREE.Vector3();
  try {
    props.add('tile', [0, 0], Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()])));
    let most = 0;
    const floor = placed.frame[1];
    for (let x = -400; x <= 400; x += 80) for (let z = -400; z <= 400; z += 80) for (let turn = 0; turn < 4; turn++) {
      centre.set(x, floor, z);
      camera.position.set(x + Math.sin(turn * 1.57) * 12, floor + 6, z + Math.cos(turn * 1.57) * 12);
      camera.lookAt(centre); camera.updateMatrixWorld();
      props.update(camera, centre, true);
      most = Math.max(most, props.counts().frame);
    }
    assert.ok(most > 256, `창틀 ${most}개로는 처음 자리를 시험하지 못한다`);
    assert.deepEqual(props.group.children.filter(mesh => !meshes.includes(mesh)).map(mesh => mesh.name), [], '전투 중에 다시 만든 묶음');
  } finally { props.dispose(); }
});

test('화면에 드는 벽 물건은 그 거리 안에서 하나도 빠지지 않고, 거리 밖과 전차 뒤의 것은 담지 않는다', async () => {
  const THREE = await import('three');
  const props = makeFacadeProps(gwangjuFacadeCapacity), camera = new THREE.PerspectiveCamera(44, 1440 / 663, .5, 2000), centre = new THREE.Vector3(), ahead = new THREE.Vector3(), spot = new THREE.Vector3(), ball = new THREE.Sphere(), wide = new THREE.PerspectiveCamera(), frustum = new THREE.Frustum(), full = new THREE.Matrix4();
  const lists = Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()])), offset = [-1920, 960];
  try {
    props.add('tile', offset, Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()])));
    let most = 0, sent = 0, out = 0;
    for (let turn = 0; turn < 24; turn++) {
      const from = turn * 997 * propStride % placed.frame.length, battle = turn % 2 === 0, back = 12 + turn % 5 * 9;
      centre.set(placed.frame[from] + offset[0], placed.frame[from + 1], placed.frame[from + 2] + offset[1]);
      camera.position.set(centre.x + Math.sin(turn) * back, centre.y + back * .4, centre.z + Math.cos(turn) * back);
      camera.lookAt(centre); camera.updateMatrixWorld(); camera.getWorldDirection(ahead);
      // 앞의 자리에서 넘어온 단계가 없게 비웠다가 고른다.
      props.update(camera, null);
      props.update(camera, battle ? centre : undefined, battle);
      wide.copy(camera); wide.fov = 66; wide.position.addScaledVector(ahead, -14); wide.updateProjectionMatrix(); wide.updateMatrixWorld();
      frustum.setFromProjectionMatrix(full.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
      const flat = Math.hypot(ahead.x, ahead.z), ends = facadeEnds(battle);
      for (const mesh of props.group.children) {
        const kind = mesh.name.split(' ').at(-1), list = lists[kind], m = mesh.instanceMatrix.array, held = new Set();
        for (let i = 0; i < mesh.count; i++) if (m[i * 16 + 12] < 1e6) {
          const [x, y, z] = [12, 13, 14].map(at => m[i * 16 + at]);
          held.add(`${x} ${y} ${z}`);
          // 긴 창턱과 관은 가운데가 멀어도 끝이 화면에 든다.
          ball.set(spot.set(x, y, z), Math.max(2, Math.hypot(m[i * 16], m[i * 16 + 2]), m[i * 16 + 5]));
          sent++;
          if (!frustum.intersectsSphere(ball)) out++;
          if (battle) { const dx = x - centre.x, dz = z - centre.z, off = Math.hypot(dx, dz); assert.ok(off <= 12.01 || (dx * ahead.x + dz * ahead.z) / flat / off > -.35, `${turn} ${kind} 전차 뒤`); }
        }
        const { min, max } = mesh.geometry.boundingBox, middle = (min.y + max.y) / 2;
        let wanted = 0;
        for (let at = 0; at < list.length; at += propStride) {
          const x = Math.fround(list[at] + offset[0]), y = list[at + 1], z = Math.fround(list[at + 2] + offset[1]), away = camera.position.distanceTo(spot.set(x, y + middle * list[at + 5], z)), dx = x - centre.x, dz = z - centre.z;
          const inside = away < ends[kind] * (1 - hold), key = `${x} ${y} ${z}`;
          if (!inside) { assert.ok(!held.has(key), `${turn} ${kind} ${away}m`); continue; }
          const { x: u, y: v, z: w } = spot.project(camera);
          if (Math.abs(u) > 1 || Math.abs(v) > 1 || w > 1 || battle && Math.hypot(dx, dz) > 12 && (dx * ahead.x + dz * ahead.z) / flat / Math.hypot(dx, dz) < .3) continue;
          assert.ok(held.has(key), `${turn} ${kind} ${away}m 화면에 드는데 빠졌다`);
          wanted++;
        }
        most = Math.max(most, wanted);
        // 경계를 채운 것에서 구한다. 화면에 드는 것을 three.js가 통째로 버리지 않는다.
        if (mesh.count) for (let i = 0; i < mesh.count; i++) if (m[i * 16 + 12] < 1e6) assert.ok(mesh.boundingSphere.distanceToPoint(spot.set(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14])) <= 0, mesh.name);
        assert.equal(mesh.frustumCulled, true);
      }
    }
    assert.ok(most > 200, `화면에 드는 ${most}개로는 시험하지 못한다`);
    assert.ok(out / sent < .02, `넓힌 시야 밖의 것 ${out} / ${sent}`);
  } finally { props.dispose(); }
});
