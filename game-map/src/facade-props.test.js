// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { areaIndex } from './mapped/area-index.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { facadePropSteps, gwangjuFacadeCapacity, makeFacadeProps, propKinds, propStride, streetIndex } from './world-real/facade-props.js';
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
  const [x, , z] = [placed.frame[0], 0, placed.frame[2]];
  const camera = new THREE.PerspectiveCamera(47, 1.6, .5, 2000);
  camera.position.set(x + Math.cos(placed.frame[3]) * 20, 10, z + Math.sin(placed.frame[3]) * 20);
  camera.lookAt(x, 8, z);
  camera.updateMatrixWorld();
  props.update(camera);
  const counts = props.counts();
  assert.ok(counts.frame > 0 && counts.unit > 0);
  const ahead = new THREE.Vector3();
  camera.getWorldDirection(ahead);
  props.group.children.forEach(mesh => {
    const reach = propKinds[mesh.name.split(' ').at(-1)], m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const dx = m[i * 16 + 12] - camera.position.x, dz = m[i * 16 + 14] - camera.position.z, away = Math.hypot(dx, dz);
      assert.ok(away <= reach + 1e-3, mesh.name);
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
    for (let x = -400; x <= 400; x += 80) for (let z = -400; z <= 400; z += 80) for (let turn = 0; turn < 4; turn++) {
      centre.set(x, 5, z);
      camera.position.set(x + Math.sin(turn * 1.57) * 35, 25, z + Math.cos(turn * 1.57) * 35);
      camera.lookAt(centre); camera.updateMatrixWorld();
      props.update(camera, centre, true);
      most = Math.max(most, props.counts().frame);
    }
    assert.ok(most > 256, `창틀 ${most}개로는 처음 자리를 시험하지 못한다`);
    assert.deepEqual(props.group.children.filter(mesh => !meshes.includes(mesh)).map(mesh => mesh.name), [], '전투 중에 다시 만든 묶음');
  } finally { props.dispose(); }
});

test('칸으로 나눠 훑어도 담는 벽 물건은 목록 전체를 훑을 때와 같다', async () => {
  const THREE = await import('three');
  const props = makeFacadeProps(gwangjuFacadeCapacity), camera = new THREE.PerspectiveCamera(50, 21 / 9, .5, 2000), centre = new THREE.Vector3(), ahead = new THREE.Vector3();
  const lists = Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()])), offset = [-1920, 960];
  try {
    props.add('tile', offset, Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, list.slice()])));
    let most = 0;
    for (let turn = 0; turn < 24; turn++) {
      const from = turn * 997 * propStride % placed.frame.length, battle = turn % 2 === 0;
      centre.set(placed.frame[from] + offset[0], 5, placed.frame[from + 2] + offset[1]);
      camera.position.set(centre.x + Math.sin(turn) * 35, 25, centre.z + Math.cos(turn) * 35);
      camera.lookAt(centre); camera.updateMatrixWorld(); camera.getWorldDirection(ahead);
      props.update(camera, centre, battle);
      const flat = Math.hypot(ahead.x, ahead.z), half = Math.atan(Math.tan(25 * Math.PI / 180) * 21 / 9) + (battle ? .58 : .45);
      for (const mesh of props.group.children) {
        const kind = mesh.name.split(' ').at(-1), list = lists[kind], wanted = [], m = mesh.instanceMatrix.array, held = [];
        for (let at = 0; at < list.length; at += propStride) {
          const x = Math.fround(list[at] + offset[0]), z = Math.fround(list[at + 2] + offset[1]), dx = x - centre.x, dz = z - centre.z, away = Math.hypot(dx, dz);
          if (away <= propKinds[kind] && (away <= 12 || (dx * ahead.x + dz * ahead.z) / flat / away >= Math.cos(half))) wanted.push(`${x} ${list[at + 1]} ${z}`);
        }
        for (let i = 0; i < mesh.count; i++) if (m[i * 16 + 12] < 1e6) held.push(`${m[i * 16 + 12]} ${m[i * 16 + 13]} ${m[i * 16 + 14]}`);
        assert.deepEqual(held.sort(), wanted.sort(), `${turn} ${kind}`);
        most = Math.max(most, held.length);
      }
    }
    assert.ok(most > 256, `창틀 ${most}개로는 시험하지 못한다`);
  } finally { props.dispose(); }
});
