// 정본: [남산골한옥마을](../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산골한옥마을)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { arrivalSubjects } from './world-real/director.js';
import { civicPlans } from './world-real/civic.js';
import { villagePlan, drawVillage } from './world-real/hanok.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), id = '-12_-1';
const index = JSON.parse(readFileSync(new URL('index.json', root)));
const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name];
  return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
})));

test('남산골한옥마을은 원래 촬영 지점에서 관훈동 민씨 가옥을 겨냥하고 현대식 현관을 붙이지 않는다', () => {
  const plan = villagePlan(data), { subject } = plan;
  assert.equal(data.structures.buildings.find(item => item.id === plan.id).name, '관훈동 민씨 가옥');
  const focus = { title: '남산골한옥마을', kind: '명소' };
  assert.deepEqual(arrivalSubjects([subject], [308.74, 433.74], [], focus), [subject]);
  const fronts = civicPlans(data, groundSampler(data.elevation), true, [], [], plan);
  assert.ok(!fronts.some(front => front.name === focus.title));
  assert.equal(villagePlan({ ...data, structures: { buildings: [] } }), undefined);
});

test('안마당은 하늘이 열려 있고 세 채의 지붕은 건물 경계 안쪽을 덮는다', () => {
  const plan = villagePlan(data), group = new THREE.Group();
  const material = drawVillage(group, plan, null);
  group.updateMatrixWorld();
  for (const mesh of group.children) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  function height(east, south) {
    const [x, z] = plan.at(east, south);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, plan.floor + 16, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObjects(group.children)[0].point.y - plan.floor;
  }
  const yard = height(4, 14);
  assert.ok(yard > 0 && yard < .7);
  assert.ok(height(4, 4) > 4);
  assert.ok(height(14, 14) > 4);
  assert.ok(height(-1.5, 6) > 3.5);
  for (const mesh of group.children) mesh.geometry.dispose();
  material.dispose();
});

test('윤택영 재실의 두 마당에 지붕이 없고 세 날개에는 기와가 있다', async () => {
  const { namsanHouse, courtyardRoof } = await import('./world-real/namsan-hanok.js');
  const { GeometryBatch } = await import('./world-real/geometry.js');
  const item = data.structures.buildings.find(b => b.id === 'osm/way/369965863:0');
  const roof = new GeometryBatch(), house = namsanHouse(item, item.point);
  courtyardRoof(roof, item, house);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), mesh = roof.mesh(material);
  const ray = new THREE.Raycaster();
  function covered(x, z) {
    ray.set(new THREE.Vector3(x, house.eaves + 20, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(mesh).length > 0;
  }
  try {
    assert.ok(!covered(330, 398) && !covered(330, 417));
    assert.ok(covered(322, 398) && covered(337, 399) && covered(323, 417));
  } finally {
    mesh.geometry.dispose();
    material.dispose();
  }
});
