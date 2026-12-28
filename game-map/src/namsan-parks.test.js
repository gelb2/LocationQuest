// 정본: [남산 공원](../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-공원)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { paintedTile, tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { gardenPlot, namsanPark, withParkPlots } from './mapped/namsan-parks.js';
import { treeRows } from './world-real/vegetation.js';
import { coverAt } from './mapped/land-cover.js';
import { woodland } from './mapped/woodland.js';
import { treeSpecies } from './mapped/tree-species.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
function read(id) {
  return Object.fromEntries(tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
  }));
}

test('백범공원 내부 경계 12곳은 각 용도에 한 번만 쓰고 광장과 돌길은 비운다', () => {
  const id = '-13_0', layers = read(id), tile = tileScene(index, id, layers);
  const green = tile.surface.green.slice(layers.surface.data.green.length);
  const paved = tile.street.roadSurfaces.slice(layers.street.data.roadSurfaces.length);
  const park = tile.surface.green.find(namsanPark);
  assert.equal(green.filter(shape => shape.role === 'wood').length, 6);
  assert.equal(green.filter(shape => shape.role === 'garden').length, 4);
  assert.equal(green.filter(shape => shape.role === 'scrub').length, 1);
  assert.deepEqual(paved.map(p => p.sourceId), ['osm/way/779347583', 'osm/way/781316503']);
  const shapes = [...green, ...paved];
  for (const ring of park.holes) assert.equal(shapes.filter(shape => shape.ring === ring).length, 1);
  for (const shape of shapes) assert.ok(containsPoint(shape, shape.point), shape.id);
  const trees = woodland(tile);
  assert.ok(!trees.some(({ x, z }) => paved.some(path => containsPoint(path, [x, z]))));
  assert.deepEqual(withParkPlots(tile), tile);
});

test('공원 경계는 남산골공원의 양쪽 타일과 예장자락을 포함하고 남산 숲은 제외한다', () => {
  const names = ['-12_0', '-12_-1'].flatMap(id => {
    const tile = tileScene(index, id, read(id));
    assert.equal(withParkPlots(tile), tile);
    return tile.surface.green.filter(namsanPark).map(p => p.name);
  });
  assert.deepEqual(names.sort(), ['남산골공원', '남산골공원', '남산골공원', '예장자락 공원'].sort());
});

test('이웃 조각의 가로수를 합쳐도 남산 활엽수림의 수종 격자를 그대로 쓴다', () => {
  const id = '-12_0', tile = tileScene(index, id, read(id));
  const painted = paintedTile(tile), type = coverAt(tile.vegetation.forest);
  assert.equal(painted.vegetation.forest, tile.vegetation.forest);
  assert.equal(painted.vegetation.trees.length, tile.vegetation.trees.length + tile.edge.trees.length);
  const patches = tile.surface.green.filter(shape => ['wood', 'forest'].includes(shape.role));
  const broadleaf = woodland(painted).filter(({ x, z }) =>
    type(x, z) === 'b' && patches.some(shape => containsPoint(shape, [x, z])));
  assert.ok(broadleaf.length > 1000);
  const corrected = broadleaf.filter(({ seed }) => treeSpecies('b', seed, true) !== treeSpecies(undefined, seed, true));
  assert.ok(corrected.length > 100);
  for (const { seed, species } of corrected) assert.equal(species, treeSpecies('b', seed, true));
});

test('남산공원 성벽과 숲 사이 6m를 남기고 대각선 양쪽의 나무를 복원한다', () => {
  const id = '-12_0', tile = paintedTile(tileScene(index, id, read(id)));
  const green = tile.surface.green, park = green.filter(row => row.sourceId === 'osm/way/244397333');
  const before = woodland({ ...tile, surface: { ...tile.surface, green: green.map(row => ({ ...row, sourceId: null })) } });
  const after = woodland(tile);
  const key = row => [row.x, row.z, row.seed, row.species].join(',');
  const old = new Set(before.map(key)), added = after.filter(row => !old.has(key(row)));
  assert.ok(added.length >= 100);
  assert.equal(after.length, before.length + added.length);
  const walls = tile.street.fences.filter(row => row.role === 'city_wall');
  assert.ok(walls.length);
  for (const { x, z } of added) {
    assert.ok(park.some(area => containsPoint(area, [x, z])));
    for (const { path } of walls) for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1], dx = path[j][0] - a, dz = path[j][1] - b;
      const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(Math.hypot(x - a - t * dx, z - b - t * dz) >= 6);
    }
  }
  const normal = treeRows([], after.map(({ canopy, ...row }) => row), () => 0);
  const revised = treeRows([], after, () => 0);
  let wider = 0;
  revised.forEach(({ spread, x, z, variant }, i) => {
    if (spread === normal[i].spread) return;
    assert.ok([1, 2].includes(variant) && spread > normal[i].spread && spread <= 7);
    assert.ok(park.some(area => containsPoint(area, [x, z])));
    wider++;
  });
  assert.ok(wider > 1000);
});

test('새 차도는 남산 야외식물원 열 구획의 기존 나무와 꽃 무리를 그대로 남긴다', async () => {
  const { shrubBeds } = await import('./world-real/namsan-gardens.js');
  const seen = new Set();
  for (const id of ['-12_1', '-11_1']) {
    const scene = tileScene(index, id, read(id));
    const plots = scene.surface.green.filter(gardenPlot);
    const roadSurfaces = scene.street.roadSurfaces.filter(r => !r.id.startsWith('street_objects/ngii-fill/'));
    assert.ok(roadSurfaces.length < scene.street.roadSurfaces.length);
    const original = { ...scene, street: { ...scene.street, roadSurfaces } };
    const before = woodland(paintedTile(original)), after = woodland(paintedTile(scene));
    for (const plot of plots) {
      seen.add(plot.sourceId);
      const inside = ({ x, z }) => containsPoint(plot, [x, z]);
      assert.deepEqual(after.filter(inside), before.filter(inside), id + ' ' + gardenPlot(plot));
    }
    assert.deepEqual(shrubBeds(scene), shrubBeds(original));
  }
  assert.equal(seen.size, 10);
});

test('팔도소나무단지와 은행나무뜰 안의 나무만 구획 이름으로 분류한다', () => {
  const counts = [0, 0];
  for (const id of ['-12_1', '-11_1']) {
    const data = paintedTile(tileScene(index, id, read(id)));
    const plots = data.surface.green.filter(g => ['pine', 'ginkgo'].includes(gardenPlot(g)));
    const green = data.surface.green.map(g => plots.includes(g) ? { ...g, sourceId: undefined } : g);
    const before = woodland({ ...data, surface: { ...data.surface, green } }), after = woodland(data);
    assert.equal(after.length, before.length);
    after.forEach((tree, i) => {
      const plot = plots.find(g => containsPoint(g, [tree.x, tree.z]));
      if (!plot) return assert.deepEqual(tree, before[i]);
      const pine = gardenPlot(plot) === 'pine';
      assert.equal(tree.species, pine ? 0 : 4);
      assert.equal(tree.x, before[i].x);
      assert.equal(tree.z, before[i].z);
      counts[pine ? 0 : 1]++;
    });
  }
  assert.deepEqual(counts, [33, 5]);
});

test('철쭉과 무궁화는 화단 안에 서고 계절이 바뀌어도 위치를 유지한다', async () => {
  const { shrubBeds, plantBeds } = await import('./world-real/namsan-gardens.js');
  const { seasonUniform, setSeason } = await import('./world-real/season.js');
  const { Group } = await import('three');
  const id = '-12_1', data = tileScene(index, id, read(id));
  const beds = shrubBeds(data), plots = data.surface.green.filter(g => ['azalea', 'hibiscus'].includes(gardenPlot(g)));
  assert.equal(beds.filter(b => b.kind === 'azalea').length, 208);
  assert.equal(beds.filter(b => b.kind === 'hibiscus').length, 136);
  const barriers = [...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces,
    ...data.street.parkingLots, ...data.structures.buildings, ...data.surface.water];
  for (const { x, z, kind } of beds) {
    const plot = plots.find(g => gardenPlot(g) === kind && containsPoint(g, [x, z]));
    assert.ok(plot);
    assert.ok(!barriers.some(shape => containsPoint(shape, [x, z])));
    for (const shape of [plot, ...barriers]) for (const ring of [shape.ring, ...shape.holes]) {
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1], dx = ring[i][0] - a, dz = ring[i][1] - b;
        const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
        assert.ok((x - a - dx * t) ** 2 + (z - b - dz * t) ** 2 >= 1.3 ** 2);
      }
    }
  }
  const group = new Group(), lifetime = [], season = seasonUniform.value;
  plantBeds(group, data, () => 0, lifetime);
  const [mesh] = group.children;
  try {
    assert.equal(mesh.count, beds.length * 3);
    const position = mesh.instanceMatrix.array.slice(), { colors } = mesh.userData;
    let repainted = 0;
    mesh.userData.repainted = () => { repainted++; };
    setSeason('spring');
    const spring = colors.slice();
    setSeason('summer');
    assert.notDeepEqual(colors, spring);
    assert.ok(repainted > 0, '색이 바뀌면 무리를 다시 채우게 한다');
    assert.deepEqual(mesh.instanceMatrix.array, position);
  } finally {
    lifetime.forEach(stop => stop());
    setSeason(season);
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.dispose();
  }
});

test('남산 디오라마에서 경사지붕이 빠진 건물은 실제 외곽을 따라 용마루를 나눈다', async () => {
  const { markNamsanRoofs } = await import('./world-real/buildings.js');
const { tiledRoof } = await import('./mapped/roof-forms.js');
  const { drawGable } = await import('./world-real/residential-roofs.js');
const { gable } = await import('./mapped/roof-forms.js');
  const { towerSite } = await import('./world-real/street-buildings/namsan-tower.js');
  const { west, north, size } = index.grid;
  let buildings = 0, pitched = 0, added = 0;
  for (const id of Object.keys(index.tiles)) {
    const [i, j] = id.split('_').map(Number);
    const x = towerSite[0] - west - (i + .5) * size, z = north - towerSite[1] - (j + .5) * size;
    if (Math.max(Math.abs(x), Math.abs(z)) >= 1000 + size / 2) continue;
    const tile = tileScene(index, id, read(id));
    markNamsanRoofs(tile);
    assert.ok(!tile.structures.buildings.some(item => item.followRidge));
    tile.manifest.namsanTower = [x, z];
    markNamsanRoofs(tile);
    for (const item of tile.structures.buildings) {
      const inside = Math.max(Math.abs(item.point[0] - x), Math.abs(item.point[1] - z)) < 1000;
      if (inside) buildings++;
      if (!inside || item.roof !== 'pitched') {
        assert.ok(!item.followRidge);
        continue;
      }
      pitched++;
      assert.ok(gable(item) || tiledRoof(item), item.id);
      if (!item.followRidge) continue;
      added++;
      assert.ok(!gable({ ...item, followRidge: false }) && !tiledRoof(item));
      const footprint = Math.abs(item.ring.slice(1).reduce((sum, [u, v], k) =>
        sum + item.ring[k][0] * v - item.ring[k][1] * u, 0)) / 2;
      let area = 0, peak = 0;
      drawGable(item, gable(item), { triangle(a, b, c) {
        area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
        peak = Math.max(peak, a[1], b[1], c[1]);
      } }, { triangle() {} });
      assert.ok(Math.abs(area - footprint) < .001, item.id + ' ' + area + ' / ' + footprint);
      assert.ok(peak > item.baseY + item.heightM);
    }
  }
  assert.deepEqual([buildings, pitched, added], [5241, 751, 81]);
});

test('남산 여름 활엽수의 경사별 밝기는 계절을 바꿔도 근경과 원경에서 같다', async () => {
  const { makeTrees } = await import('./world-real/vegetation.js');
  const { seasonUniform, setSeason } = await import('./world-real/season.js');
  const { DataUtils, Group, PerspectiveCamera, BoxGeometry, MeshBasicMaterial } = await import('three');
  const woods = [{ x: 21, z: 0, seed: 4, species: 1, canopy: 7 }];
  const ground = x => 200 - x * .4;
  const rows = treeRows([], woods, ground, ground);
  assert.equal(treeRows([], woods, ground)[0].sky, undefined);
  assert.ok(rows[0].sky > 0);
  const group = new Group(), camera = new PerspectiveCamera(), season = seasonUniform.value;
  // 모형은 카메라에서 나무 가운데까지의 거리로 고른다. 눈앞을 가리는 나무는 걷으므로 나무를 등지고 선다.
  camera.position.set(21, rows[0].y + rows[0].height / 2, -20);
  const wood = new BoxGeometry(), leaves = new BoxGeometry(), material = new MeshBasicMaterial();
  const kit = { models: [{ wood, leaves }, { wood, leaves }], barks: [material, material],
    leaves: [material, material], weather: { points: new Group() } };
  const trees = makeTrees(group, null, rows, kit);
  const far = group.getObjectByName('Distant trees');
  const red = name => {
    setSeason(name);
    trees.update(camera, 1);
    const near = group.children.find(mesh => mesh.name === 'Near trees' && mesh.geometry.attributes.position === leaves.attributes.position && mesh.visible);
    const picture = DataUtils.fromHalfFloat(far.geometry.attributes.color.array[0]);
    assert.ok(Math.abs(near.instanceColor.array[0] - picture) < 1e-3);
    return picture;
  };
  try {
    const summer = red('summer');
    assert.ok(summer > red('autumn'));
    assert.equal(red('summer'), summer);
  } finally {
    trees.dispose();
    setSeason(season);
    far.geometry.dispose();
    wood.dispose();
    leaves.dispose();
    material.dispose();
  }
});

test('남산 목조건물은 별도 모형을 제외하고 외곽과 원자료 층수를 따른다', async () => {
  const { aroundYard, namsanHouse, courtyardRoof } = await import('./world-real/namsan-hanok.js');
  const { GeometryBatch } = await import('./world-real/geometry.js');
  const { towerSite } = await import('./world-real/street-buildings/namsan-tower.js');
  const { villagePlan, hanokPlans } = await import('./world-real/hanok.js');
  const { groundSampler } = await import('./mapped/spatial.js');
  const { west, north, size } = index.grid;
  let count = 0, known = 0;
  for (const id of Object.keys(index.tiles)) {
    const [i, j] = id.split('_').map(Number);
    const center = [towerSite[0] - west - (i + .5) * size, north - towerSite[1] - (j + .5) * size];
    if (Math.max(...center.map(Math.abs)) >= 1000 + size / 2) continue;
    const tile = tileScene(index, id, read(id));
    const own = new Set([villagePlan(tile)?.id, ...hanokPlans(tile, groundSampler(tile.elevation)).map(row => row.id)]);
    for (const item of tile.structures.buildings) {
      if (own.has(item.id) || item.holes.length || Math.max(...center.map((at, axis) => Math.abs(item.point[axis] - at))) >= 1000) continue;
      const house = namsanHouse(item, center);
      if (!house) continue;
      assert.equal(Boolean(namsanHouse(item, undefined)), aroundYard(item));
      count++;
      if (item.floors) known++;
      assert.equal(house.floors, item.floors ?? 1);
      const batch = new GeometryBatch();
      let area = 0, peak = 0;
      batch.triangle = (a, b, c) => {
        peak = Math.max(peak, a[1], b[1], c[1]);
        if (Math.min(a[1], b[1], c[1]) < house.eaves - .00001) return;
        area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
      };
      courtyardRoof(batch, item, house);
      const footprint = item.ring.slice(1).reduce((sum, [x, z], k) =>
        sum + item.ring[k][0] * z - item.ring[k][1] * x, 0) / 2;
      assert.ok(Math.abs(area - footprint) < .001 && peak > house.eaves, item.id);
    }
  }
  assert.deepEqual([count, known], [530, 525]);
});
