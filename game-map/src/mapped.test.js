import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { groundSampler } from './mapped/spatial.js';
import { loadMappedScene } from './mapped/load-scene.js';
import { GeometryBatch } from './world-real/geometry.js';
import { waterGeometry } from './world-real/water-mesh.js';

const base = new URL('../public/data/gyeongan/', import.meta.url);
const hash = bytes => createHash('sha256').update(Buffer.from(bytes)).digest('hex');

/** The riverside with the surroundings that arrive after it opens. */
async function complete() {
  const { loadMappedRing, withRing } = await import('./mapped/load-scene.js');
  const scene = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  return withRing(scene, await loadMappedRing(base.href, scene, { fetcher: fileFetcher(), hash }));
}

function fileFetcher(transform = (_, bytes) => bytes) {
  return async url => new Response(transform(url, await readFile(new URL(url))));
}

test('the scene loader checks the bytes and keeps the display point bound to its sourced bridge', async () => {
  const scene = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const bridge = scene.places.landmarks.find(item => item.id === 'songjeong');
  const outline = scene.mobility.bridges.find(item => item.sourceId === bridge.ref);
  assert.deepEqual(bridge.point, outline.point);
  assert.equal(bridge.fieldValidated, false);
  assert.ok(scene.vegetation.trees.every(tree => tree.source === 'street_trees'));
  assert.ok(scene.structures.buildings.some(building => building.source === 'gis_buildings'));
});

test('the loader rejects a layer changed in transit, even when the length is unchanged', async () => {
  const fetcher = fileFetcher((url, bytes) => {
    if (url.includes('/surface-')) bytes[bytes.length - 1] = 32;
    return bytes;
  });
  await assert.rejects(loadMappedScene(base.href, { fetcher, hash }), /해시/);
});

test('the loader also rejects a layer that is one byte too large', async () => {
  const fetcher = fileFetcher((url, bytes) => url.includes('/mobility-')
    ? Buffer.concat([bytes, Buffer.from(' ')])
    : bytes);
  await assert.rejects(loadMappedScene(base.href, { fetcher, hash }), /자료 크기/);
});

test('elevation is sampled on the same two planes as the Three.js ground grid', () => {
  const height = groundSampler({ cols: 2, rows: 2, origin: [0, 0], pitch: 20, heights: [0, 20, 40, 100] });
  assert.equal(height(5, 10), 25);
  assert.equal(height(15, 10), 45);
  assert.equal(height(100, 100), 100);
  assert.equal(height(-1, -1), 0);
});

test('both water and land meshes exclude holes and face upward', () => {
  const shape = {
    ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
    holes: [[[3, 3], [3, 7], [7, 7], [7, 3], [3, 3]]],
  };
  const terrain = new GeometryBatch();
  terrain.floor(shape, () => 0, 3);
  const water = waterGeometry([shape], 3);
  const waterVertices = water.getAttribute('position').array;
  try {
    assert.equal(areaFacingUp(terrain.vertices), 84);
    assert.equal(areaFacingUp(waterVertices, true), 84);
    const distance = water.getAttribute('bankDistance').array;
    assert.ok(distance.some(value => value > .5));
    assert.ok(distance.some(value => value === 0));
  } finally {
    water.dispose();
  }
});

function areaFacingUp(vertices, horizontal = false) {
  let area = 0;
  for (let i = 0; i < vertices.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = vertices.slice(i, i + 9);
    const normal = horizontal ? (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      : (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    assert.ok(normal > 0);
    area += normal / 2;
  }
  return area;
}

test('water shore effects omit shared water boundaries and the crop line', async () => {
  const { shoreline } = await import('./mapped/shoreline.js');
  const m = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const banks = shoreline(m.surface.water, m.manifest.bounds);
  assert.ok(banks.length < m.surface.water.reduce((count, item) => count + [item.ring, ...item.holes].reduce((sum, ring) => sum + ring.length - 1, 0), 0));
  // An edge two pieces of water share is no bank.
  const edges = new Map();
  for (const { ring } of m.surface.water) ring.slice(1).forEach((b, i) => { const key = [ring[i], b].map(point => point.join()).sort().join(' '); edges.set(key, (edges.get(key) ?? 0) + 1); });
  assert.ok(!banks.some(({ a, b }) => edges.get([a, b].map(point => point.join()).sort().join(' ')) > 1));
  assert.ok(!banks.some(({ a, b }) => a[0] < m.manifest.bounds[0] + 4 && b[0] < m.manifest.bounds[0] + 4));
  const { shoreDetails } = await import('./mapped/shore-details.js');
  const detail = shoreDetails(m);
  // Brooks follow their banks too since the riverside was collected like the other regions.
  assert.ok(detail.length > 50 && detail.length < 2000, String(detail.length));
  assert.ok(detail.some(item => item.reed) && detail.some(item => !item.reed));
  assert.deepEqual(detail, shoreDetails(m));
});

test('changing place after a close view preserves the overview angle and clears terrain', async () => {
  const { mappedCamera } = await import('./world-real/camera.js');
  const canvas = new EventTarget();
  canvas.ownerDocument = new EventTarget();
  canvas.style = {};
  const view = mappedCamera(canvas, [-500, -400, 500, 400], {
    narrow: false, reduced: true, ground: () => 35, changed() {},
  });
  try {
    view.reset();
    view.focus({ point: [120, 85], baseY: 3 });
    const initial = view.camera.position.clone();
    view.detailView();
    assert.equal(view.camera.isPerspectiveCamera, true);
    assert.ok(view.camera.position.y >= 42);
    view.focus({ point: [-60, 155], baseY: 5 });
    assert.equal(view.camera.isOrthographicCamera, true);
    const delta = view.camera.position.clone().sub(initial);
    assert.ok(Math.hypot(delta.x + 180, delta.y - 2, delta.z - 70) < .000001);
  } finally {
    view.dispose();
  }
});

test('terrain materials keep separate repeatable fields for soil, stones, grass and current', async () => {
  const { surfaceFields, bankBands } = await import('./mapped/surface-detail.js');
  const size = 128;
  const fields = surfaceFields(size);
  assert.equal(fields.length, size * size * 4);
  assert.deepEqual(fields, surfaceFields(size));
  for (let channel = 0; channel < 4; channel++) {
    const shades = new Set();
    let seam = 0;
    for (let i = channel; i < fields.length; i += 4) shades.add(fields[i]);
    for (let row = 0; row < size; row++) {
      const start = row * size * 4 + channel;
      seam += Math.abs(fields[start] - fields[start + (size - 1) * 4]);
    }
    assert.ok(shades.size > 100);
    assert.ok(seam / size < 19);
  }
  assert.ok(fields.some((value, i) => i % 4 === 0 && value !== fields[i + 3]));
  for (let i = 1; i < bankBands.length; i++) {
    assert.ok(bankBands[i].width < bankBands[i - 1].width);
    assert.ok(bankBands[i].value > bankBands[i - 1].value);
  }
});

test('object contacts preserve courtyards, tree bases and dry bridge approaches', async () => {
  const { objectContacts } = await import('./mapped/contact-shapes.js');
  const load = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const contacts = objectContacts(load);
  assert.equal(contacts.outlines.length, load.structures.buildings.length);
  assert.ok(contacts.outlines.every(({ reach }) => reach > 0 && reach <= 4));
  for (const tree of load.vegetation.trees) {
    assert.deepEqual(contacts.points.find(item => item.sourceId === tree.id)?.point, tree.point);
  }
  assert.ok(contacts.points.every(item => item.radius > 0 && item.radius <= 4.6));
  const water = { ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], holes: [] };
  const bridge = { id: 'crossing', endpoints: [[4, 4], [14, 4]], widthM: 3 };
  const synthetic = { surface: { water: [water] }, structures: { buildings: [] },
    vegetation: { trees: [] }, mobility: { bridges: [bridge] } };
  assert.deepEqual(objectContacts(synthetic).points.map(item => item.point), [[14, 4]]);
});

test('Songjeong Bridge rails follow its crossing even though the official deck is wide', async () => {
  const { bridgeRails } = await import('./mapped/bridge-details.js');
  const view = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const bridge = view.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  const rails = bridgeRails(bridge, view.surface.water);
  assert.ok(rails.length >= 2);
  assert.ok(rails.every(rail => Number.isFinite(rail.normal[0]) && rail.posts.length > 1));
});

test('Songjeong rail contact shadows cover each post and stay on the rendered deck', async () => {
  const { Group, MeshStandardMaterial, Raycaster, Vector3 } = await import('three');
  const { bridgeRails } = await import('./mapped/bridge-details.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const { assembleBridges } = await import('./world-real/bridges.js');
  const { sceneResources } = await import('./webgl-resources.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const bridge = data.mobility.bridges.find(item => item.sourceId === 'bridges/9'), deck = bridge;
  const rails = bridgeRails(bridge, data.surface.water);
  const group = new Group();
  const opaque = new MeshStandardMaterial();
  const resources = sceneResources(group);
  try {
    assembleBridges(group, [bridge], data.surface.water,
      { deck: opaque, bridge: opaque, darkMetal: opaque, kerb: opaque });
    group.updateMatrixWorld(true);
    const patches = group.children.filter(child => child.isMesh && child.material.transparent);
    assert.equal(patches.length, 1);
    const [patch] = patches;
    assert.equal(patch.material.depthWrite, false);
    assert.equal(patch.material.depthTest, true);
    const { position, color } = patch.geometry.attributes;
    assert.equal(color.itemSize, 4);
    assert.equal(color.count, position.count);
    assert.ok(Array.from({ length: color.count }, (_, i) => color.getW(i)).some(alpha => alpha === 0));
    let measured = 0;
    for (const { posts, normal: [nx, nz] } of rails) {
      for (const [x, z] of posts) {
        const point = [1, -1].map(sign => [x + sign * nx * .32, z + sign * nz * .32])
          .find(sample => containsPoint(deck, sample));
        assert.ok(point);
        const ray = new Raycaster(new Vector3(point[0], bridge.deckY + .08, point[1]), new Vector3(0, -1, 0));
        const hit = ray.intersectObject(patch)[0];
        assert.ok(hit);
        assert.ok(Math.abs(hit.point.y - bridge.deckY - .012) < 1e-5);
        const { face: { a, b, c }, barycoord: { x: u, y: v, z: w } } = hit;
        assert.ok(color.getW(a) * u + color.getW(b) * v + color.getW(c) * w > .9);
        measured++;
      }
    }
    assert.equal(measured, 16);
    for (let i = 0; i < position.count; i += 3) {
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
      const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
      assert.ok(containsPoint(deck, [x, z]));
    }
  } finally {
    resources.release();
  }
});

test('the bank material spans the actual edge from submerged to terrain height', async () => {
  const { Color, Group, MeshStandardMaterial } = await import('three');
  const { assembleBankJoin, bankStations } = await import('./world-real/bank-join.js');
  const { groundTextureSpan, groundTint } = await import('./world-real/ground-surface.js');
  const ground = (x, z) => z + 5;
  const stations = bankStations([0, 0], [13, 0], ground, () => 0);
  assert.equal(stations.length, 6);
  for (const { wet, edge, land } of stations) {
    assert.ok(wet[1] < 0 && wet[2] > 0);
    assert.equal(edge[2], 0);
    assert.ok(land[1] >= land[2] + 5 && land[2] < 0);
  }
  const data = {
    manifest: { bounds: [-30, -30, 30, 30], originWgs84: [127, 37] }, mobility: { bridges: [] },
    elevation: { waterY: 0, origin: [-30, -30], pitch: 60, cols: 2, rows: 2, heights: [0, 0, 0, 0] },
    surface: { water: [{ ring: [[0, 0], [13, 0], [13, 7], [0, 7], [0, 0]], holes: [] }] },
  };
  const material = new MeshStandardMaterial({ vertexColors: true });
  const { geometry } = assembleBankJoin(new Group(), data, ground, material);
  const { position, uv, color, bankMoisture } = geometry.attributes;
  assert.equal(bankMoisture.count, position.count);
  assert.deepEqual([...new Set(bankMoisture.array)].sort(), [0, Math.fround(.65), 1]);
  const expectedTint = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    assert.ok(Math.abs(uv.getX(i) * groundTextureSpan - x) < 1e-5);
    assert.ok(Math.abs(uv.getY(i) * groundTextureSpan - z) < 1e-5);
    groundTint(expectedTint, x, ground(x, z), z);
    assert.ok(Math.abs(color.getX(i) - expectedTint.r) < 1e-6);
    if (bankMoisture.getX(i) === 1) assert.ok(position.getY(i) < data.elevation.waterY);
  }
  geometry.dispose();
  material.dispose();
});

test('sparse specular points stay on window glass or the exposed top of bridge rails', async () => {
  const { objectReflections } = await import('./mapped/object-reflections.js');
  const { facadeGrid, facadeWindow, storeys } = await import('./mapped/facade-grid.js');
  const { bridgeRails, railTop } = await import('./mapped/bridge-details.js');
  const scene = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const points = objectReflections(scene);
  const buildings = new Map(scene.structures.buildings.map(item => [item.id, item]));
  const bridges = new Map(scene.mobility.bridges.map(item => [item.id, item]));
  assert.ok(points.length > 100 && points.length <= 1600);
  assert.deepEqual(points, objectReflections(scene));
  for (const { point: [x, y, z], normal: [nx, ny, nz], id, kind } of points) {
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-9);
    if (kind === 'metal') {
      const bridge = bridges.get(id);
      assert.equal(y, bridge.deckY + railTop + .019);
      assert.equal(ny, 1);
      assert.ok(bridgeRails(bridge, scene.surface.water).some(({ posts }) =>
        posts.some(([px, pz]) => px === x && pz === z)));
      continue;
    }
    const building = buildings.get(id), { ring, baseY, heightM } = building;
    assert.ok(y > baseY && y < baseY + heightM);
    const atlasY = (1 - (y - baseY) / (storeys(building).height * facadeGrid.rows)) * facadeGrid.size;
    const row = Math.round((atlasY - 11) / 42);
    assert.ok(ring.slice(1).some(([u, v], index) => {
      const [a, b] = ring[index], dx = u - a, dz = v - b;
      const length = Math.hypot(dx, dz);
      if (length < 3.5 || Math.abs(nx - dz / length) + Math.abs(nz + dx / length) > 1e-9) return false;
      const across = (x - a) * nx + (z - b) * nz;
      const along = ((x - a) * dx + (z - b) * dz) / length;
      const atlasX = along / facadeGrid.width * facadeGrid.size;
      const column = Math.round((atlasX - 10) / 25);
      const window = facadeWindow(row, column);
      return Math.abs(across - .055) < 1e-9 && along > 0 && along < length
        && Math.abs(atlasX - window.x - 6) < 1e-8 && Math.abs(atlasY - window.y - 5) < 1e-8;
    }));
  }
});

test('sunlight projects from upper left in the default 3D cameras', async () => {
  const { Vector3 } = await import('three');
  const { profiles, projectShadow } = await import('./lighting.js');
  const { mappedCamera } = await import('./world-real/camera.js');
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
  const cameras = mappedCamera(canvas, [-150, -150, 150, 150], {
    narrow: false, reduced: true, ground: () => 0, changed() {},
  });
  try {
    cameras.resize(900, 600);
    const assertProjectedSun = camera => {
      camera.updateMatrixWorld();
      const target = new Vector3(0, 2, 0);
      const center = target.clone().project(camera);
      for (const { sun } of [profiles.day, profiles.dusk]) {
        const visible = target.clone().addScaledVector(new Vector3(...sun.position).normalize(), 12).project(camera);
        assert.ok(visible.x < center.x && visible.y > center.y);
        const [x, z] = projectShadow(0, 0, 8, sun.position);
        const shadow = new Vector3(x, 2, z).project(camera);
        assert.ok(shadow.x > center.x && shadow.y < center.y);
      }
    };
    cameras.reset();
    assertProjectedSun(cameras.camera);
    cameras.focus({ point: [0, 0], baseY: 0 });
    cameras.detailView();
    assertProjectedSun(cameras.camera);
  } finally {
    cameras.dispose();
  }
});

test('3D tree branches stay attached to each sourced position and vary their crowns', async () => {
  const { treeAssembly } = await import('./world-real/vegetation.js');
  const scene = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const forms = scene.vegetation.trees.map(treeAssembly);
  assert.ok(new Set(forms.map(tree => tree.variant)).size >= 4);
  assert.deepEqual(treeAssembly(scene.vegetation.trees[0]), forms[0]);
  for (const [index, { base, trunk, top, height, spread, branches }] of forms.entries()) {
    const tree = scene.vegetation.trees[index];
    assert.deepEqual(base.toArray(), [tree.point[0], tree.baseY, tree.point[1]]);
    assert.ok(trunk.y > base.y && top.y > trunk.y);
    for (const { root, tip } of branches) {
      assert.equal(root.x, base.x);
      assert.equal(root.z, base.z);
      assert.ok(root.y > base.y && root.y < trunk.y && tip.y > root.y);
      assert.ok(tip.y < base.y + height && Math.hypot(tip.x - base.x, tip.z - base.z) <= spread);
    }
  }
});

test('renderer lifetime releases every owner in reverse order after partial construction', async () => {
  const { sceneLifetime, sceneResources } = await import('./webgl-resources.js');
  const seen = [];
  const lifetime = sceneLifetime();
  const item = (name, properties = {}) => ({ dispose: () => seen.push(name), ...properties });
  const texture = item('texture', { isTexture: true });
  const material = item('material', { map: texture, userData: { extraTextures: [texture] } });
  const reflector = item('reflector material', { userData: {} });
  const geometry = item('geometry');
  const spare = item('unattached material', { userData: {} });
  const root = { traverse: visit => [{ geometry, material: [material, reflector] }, { geometry, material }].forEach(visit) };
  const resources = sceneResources(root);
  resources.useMaterials([spare]);
  resources.externalMaterial(reflector);
  lifetime.defer(() => seen.push('context'));
  lifetime.defer(() => resources.release());
  lifetime.defer(() => { seen.push('target'); throw Error('simulated failure'); });
  assert.throws(() => lifetime.close(), AggregateError);
  lifetime.close();
  assert.deepEqual(seen, ['target', 'unattached material', 'material', 'texture', 'geometry', 'context']);
});

test('render scheduling suspends while hidden and preserves active animation time', async () => {
  const { runFrames } = await import('./mapped/frame-loop.js');
  const page = Object.assign(new EventTarget(), { hidden: false });
  const frames = new Map();
  const times = [];
  let ticket = 0;
  const stop = runFrames(now => times.push(now), page,
    callback => { frames.set(++ticket, callback); return ticket; }, id => frames.delete(id));
  function deliver(timestamp) {
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback(timestamp);
  }
  deliver(200);
  deliver(233);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  deliver(9000);
  deliver(9033);
  stop();
  assert.equal(frames.size, 0);
  assert.deepEqual(times, [0, 33, 33, 66]);
});

test('2D input distinguishes picking from panning and detaches on close', async () => {
  const { pixelPointer } = await import('./pixel-real/pointer.js');
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const moves = [];
  const picks = [];
  const close = pixelPointer(canvas, (...value) => moves.push(value), (...value) => picks.push(value));
  const event = (name, x, y) => canvas.dispatchEvent(
    Object.assign(new Event(name), { pointerId: 1, clientX: x, clientY: y }),
  );
  event('pointerdown', 10, 10);
  event('pointermove', 11, 10);
  event('pointerup', 11, 11);
  event('pointerdown', 10, 10);
  event('pointermove', 16, 11);
  event('pointerup', 16, 11);
  event('pointerdown', 20, 20);
  close();
  event('pointerup', 20, 20);
  assert.deepEqual(picks, [[11, 11]]);
  assert.deepEqual(moves, [[6, 1]]);
});

test('the first Songjeong approach meets road and deck without changing the wet shore', async () => {
  const { songjeongApproaches, roadLift } = await import('./mapped/bridge-approach.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const raw = groundSampler(data.elevation);
  const joined = songjeongApproaches(data, raw);
  const [approach] = joined.links;
  const deck = data.mobility.bridges.find(item => item.id === joined.bridgeId);
  const road = data.mobility.roads.find(item => item.id === approach.roadId);
  const first = approach.frames[0], last = approach.frames.at(-1);
  for (const { roadId } of joined.links) {
    const line = data.mobility.roads.find(item => item.id === roadId).centerlines[0];
    const distance = point => Math.hypot(point[0] - deck.point[0], point[1] - deck.point[1]);
    const [end, behind] = distance(line[0]) < distance(line.at(-1)) ? line : [line.at(-1), line.at(-2)];
    const length = Math.hypot(behind[0] - end[0], behind[1] - end[1]);
    const bank = end.map((value, i) => value + (behind[i] - value) / length * 16);
    assert.ok(Math.abs(raw(...bank) + roadLift - deck.deckY) < .8, roadId);
  }
  for (const [x, y, z] of first) {
    assert.ok(road.ring.some(([rx, rz]) => x === rx && z === rz));
    assert.ok(Math.abs(y - approach.surface(x, z) - roadLift) < 1e-9);
  }
  const deckBatch = new GeometryBatch();
  deckBatch.floor({ ...deck, ring: joined.deckRing }, () => deck.deckY);
  for (const p of last) {
    assert.equal(p[1], deck.deckY);
    assert.ok(deckBatch.vertices.some((x, i) => i % 3 === 0 && [x, deckBatch.vertices[i+1], deckBatch.vertices[i+2]]
      .every((v, k) => v === Math.fround(p[k]))));
  }
  for (let z = -237; z < -204; z += .4) {
    for (let x = -28; x < 4; x += .4) {
      if (data.surface.water.some(body => containsPoint(body, [x, z]))) assert.equal(approach.surface(x, z), raw(x, z));
    }
  }
  assert.equal(approach.surface(23, -214), raw(23, -214));

  const middle = first[0].map((value, i) => (value + last[1][i]) / 2);
  const [x, , z] = middle;
  const pool = { ring: [[x-.1,z-.1],[x+.1,z-.1],[x+.1,z+.1],[x-.1,z+.1],[x-.1,z-.1]], holes: [] };
  const rejected = songjeongApproaches({ ...data, surface: { water: [pool] } }, raw);
  assert.ok(!rejected.links.some(link => link.roadId === approach.roadId));
});


test('the north Songjeong road is trimmed before the shore and shares deck vertices', async () => {
  const { songjeongApproaches, roadLift } = await import('./mapped/bridge-approach.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const joined = songjeongApproaches(data, groundSampler(data.elevation));
  const link = joined.links.find(item => item.roadId === 'osm/way/278682536:0');
  const road = data.mobility.roads.find(item => item.id === link.roadId);
  const deck = data.mobility.bridges.find(item => item.id === joined.bridgeId);
  assert.ok(road.ring.some(point => containsPoint(deck, point)));
  assert.ok(link.roadRing.every(point => !containsPoint(deck, point)));
  for (const [x, y, z] of link.frames[0]) {
    assert.ok(link.roadRing.some(([px, pz]) => px === x && pz === z));
    assert.ok(Math.abs(y - joined.surface(x, z) - roadLift) < 1e-10);
  }
  const inner = new GeometryBatch();
  inner.floor({ ...deck, ring: joined.deckRing }, () => deck.deckY);
  for (const [x, y, z] of link.frames.at(-1)) {
    assert.equal(y, deck.deckY);
    assert.ok(inner.vertices.some((px, i) => i % 3 === 0 && px === Math.fround(x) && inner.vertices[i+1] === Math.fround(y) && inner.vertices[i+2] === Math.fround(z)));
  }
});

test('the bank falls away under the Songjeong deck and leaves the river bed alone', async () => {
  const { deckClearance } = await import('./world-real/deck-clearance.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const original = groundSampler(data.elevation);
  const deck = data.mobility.bridges.find(bridge => bridge.sourceId === 'bridges/9');
  const clearance = deckClearance(deck, data.surface.water, original);
  let dry = 0, wet = 0;
  const [left, top, right, bottom] = clearance.box;
  for (let x = left + .5; x < right; x++) for (let z = top + .5; z < bottom; z++) {
    if (!containsPoint(deck, [x, z])) continue;
    if (data.surface.water.some(body => containsPoint(body, [x, z]))) {
      assert.equal(clearance.surface(x, z), original(x, z));
      wet++;
    } else {
      assert.ok(clearance.surface(x, z) < deck.deckY - 1);
      dry++;
    }
  }
  assert.ok(wet > 100 && dry > 100);
});

test('terminal meshes keep the mapped footprint and present the raised sign on the street side', async () => {
  const { Group, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const { terminalPlan } = await import('./world-real/street-buildings/terminal-plan.js');
  const { terminalMeshes } = await import('./world-real/street-buildings/terminal-mesh.js');
  const { assembleBuildings } = await import('./world-real/buildings.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const plan = terminalPlan(data.structures.buildings);
  assert.ok(plan);
  const { item, sides: { west }, floor, eave } = plan;
  assert.equal(item.id, data.places.landmarks.find(place => place.id === 'terminal').ref + ':0');
  assert.equal(terminalPlan([{ ...item, sourceVersion: item.sourceVersion + 1 }]), undefined);
  const names = ['slab', 'roof', 'liner', 'glass', 'shop', 'frame', 'louver', 'white', 'board', 'yellow',
    'southSign', 'northSign', 'plazaSign', 'paleBanner', 'shopSigns', 'pane', 'joint'];
  const material = Object.fromEntries(names.map(name => [name, new MeshBasicMaterial({ name })]));
  const group = new Group();
  try {
    assembleBuildings(group, [item],
      { roofs: names.map(name => material[name]), facades: names.map(name => material[name]) }, new Set([item.id]));
    assert.equal(group.children.length, 0);
    terminalMeshes(group, plan, material);
    const roof = group.children.find(mesh => mesh.material === material.roof);
    const glass = group.children.find(mesh => mesh.material === material.glass);
    const positions = roof.geometry.getAttribute('position');
    for (const [x, z] of item.ring) {
      assert.ok(Array.from({ length: positions.count }, (_, index) => index).some(i =>
        Math.abs(positions.getX(i) - x) < .001 && Math.abs(positions.getZ(i) - z) < .001
        && Math.abs(positions.getY(i) - (floor + eave)) < .001));
    }
    assert.equal(glass.geometry.getAttribute('color').count, glass.geometry.getAttribute('position').count);
    // The rear windows are glass panes, each with its own tint, set in surrounds that stand off the wall.
    const pane = group.children.find(mesh => mesh.material === material.pane);
    assert.equal(pane.geometry.getAttribute('color').count, pane.geometry.getAttribute('position').count);
    const from = new Vector3(...west.at(10, floor + eave + 3, 12));
    const inward = new Vector3(...west.at(10, floor + eave + 3)).sub(from).normalize();
    const hits = new Raycaster(from, inward).intersectObjects(group.children, false);
    assert.equal(hits[0]?.object.material.name, 'southSign');
  } finally {
    for (const mesh of group.children) mesh.geometry.dispose();
    Object.values(material).forEach(entry => entry.dispose());
  }
});

test('street camera and trees use the terminal frontage without changing the regional data', async () => {
  const { terminalPlan } = await import('./world-real/street-buildings/terminal-plan.js');
  const { terminalGrade } = await import('./world-real/street-buildings/terminal-grade.js');
  const { mappedCamera } = await import('./world-real/camera.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const ground = groundSampler(data.elevation);
  const plan = terminalPlan(data.structures.buildings);
  const grade = terminalGrade(plan, ground);
  const adjusted = data.vegetation.trees.filter(tree => grade.treeAt(tree) !== tree);
  assert.ok(adjusted.length > 3);
  for (const tree of adjusted) assert.equal(grade.treeAt(tree).point, tree.point);
  const [x, , z] = plan.sides.west.at(100, 0, 10);
  const example = { point: [x, z], baseY: ground(x, z) };
  assert.ok(Math.abs(grade.surface(x, z) - (plan.floor - .2)) < .01);
  assert.equal(grade.treeAt(example).baseY, plan.pavement.y);
  assert.equal(grade.surface(-200, 0), ground(-200, 0));

  const canvas = new EventTarget();
  canvas.ownerDocument = new EventTarget();
  canvas.style = {};
  const view = mappedCamera(canvas, data.manifest.bounds, {
    narrow: false, reduced: true, ground, changed() {},
  });
  try {
    const place = data.places.landmarks.find(item => item.id === 'terminal');
    view.reset();
    view.focus(place, plan.views.corner);
    view.detailView();
    assert.ok(view.camera.position.toArray().every((value, index) => Math.abs(value - plan.views.corner.eye[index]) < .001));
    view.focus(data.places.landmarks.find(item => item.id === 'songjeong'));
    view.detailView();
    assert.ok(view.camera.position.distanceTo({ x, y: plan.floor, z }) > 150);
  } finally {
    view.dispose();
  }
});

test('hospital frontage keeps its source boundary and the glazed upper block steps back', async () => {
  const { Group, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const { hospitalPlan, hospitalMeshes } = await import('./world-real/street-buildings/chamjoeun-hospital.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const plan = hospitalPlan(data.structures.buildings);
  const { item, east, south, floor, lowerRoof, upperRoof } = plan;
  assert.equal(item.name, '참조은병원');
  assert.equal(upperRoof - floor, item.heightM);
  assert.equal(hospitalPlan([{ ...item, sourceVersion: item.sourceVersion + 1 }]), undefined);
  const names = ['stone', 'tower', 'roof', 'frame', 'glass', 'darkGlass', 'fins', 'name', 'cross'];
  const materials = Object.fromEntries(names.map(name => [name, new MeshBasicMaterial({ name })]));
  const group = new Group();
  try {
    hospitalMeshes(group, plan, materials);
    const shoot = (wall, along, y) => {
      const eye = new Vector3(...wall.at(along, y, 15));
      const direction = new Vector3(...wall.at(along, y)).sub(eye).normalize();
      return new Raycaster(eye, direction).intersectObjects(group.children, false)[0];
    };
    const lower = shoot(east, 14, floor + 13);
    const upper = shoot(east, 14, lowerRoof + 3);
    assert.ok(upper.distance - lower.distance > 6.5);
    assert.equal(shoot(south, 5, lowerRoof - 4).object.material.name, 'cross');
    assert.ok(group.children.every(mesh => mesh.geometry.getAttribute('position').array.every(Number.isFinite)));
  } finally {
    for (const mesh of group.children) mesh.geometry.dispose();
    Object.values(materials).forEach(material => material.dispose());
  }
});

test('GA Tower uses the confirmed footprint, thirteen floor levels, and a layered storefront', async () => {
  const { Group, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } = await import('three');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const { gaTowerPlan, gaTowerMeshes } = await import('./world-real/street-buildings/ga-tower.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const plan = gaTowerPlan(data.structures.buildings);
  const { item, sides, floor, floors, roof, views } = plan;
  assert.ok(containsPoint(item, [-14.13, 249.51]));
  assert.equal(gaTowerPlan([{ ...item, sourceVersion: 2 }]), undefined);
  assert.ok(Math.abs(roof - floor - 62) < 1e-9);
  assert.equal(floors.length - 1, 13);
  assert.deepEqual(floors.slice(0, 4), [0, 6, 11, 16]);

  const names = ['stone', 'plinth', 'roofSurface', 'frames', 'glass', 'reflectiveGlass', 'ribbedMetal', 'shopName', 'tenantBoards'];
  const materials = Object.fromEntries(names.map(name => [name, new MeshBasicMaterial({ name })]));
  const group = new Group();
  try {
    gaTowerMeshes(group, plan, materials);
    assert.equal(group.children.length, names.length);
    function shoot(wall, along, y) {
      const eye = new Vector3(...wall.at(along, y, 14));
      const direction = new Vector3(...wall.at(along, y)).sub(eye).normalize();
      return new Raycaster(eye, direction).intersectObjects(group.children, false)[0];
    }
    const shopWindow = shoot(sides.east, 5.8, floor + 2);
    const corrugation = shoot(sides.east, 3, floor + 4.5);
    const lettering = shoot(sides.east, 8, floor + 4.5);
    assert.match(shopWindow.object.material.name, /glass/i);
    assert.equal(corrugation.object.material.name, 'ribbedMetal');
    assert.equal(lettering.object.material.name, 'shopName');
    assert.ok(lettering.distance < corrugation.distance && corrugation.distance < shopWindow.distance);
    for (let index = 1; index < floors.length - 1; index++) {
      const nearTop = floor + floors[index + 1] - .53;
      assert.match(shoot(sides.corner, 7, nearTop).object.material.name, /glass/i);
    }
    const boardY = floor + floors[5] + 1.6;
    const eastBoard = shoot(sides.east, sides.east.length - .08, boardY);
    const cornerBoard = shoot(sides.corner, .08, boardY);
    assert.equal(eastBoard.object.material.name, 'tenantBoards');
    assert.equal(cornerBoard.object.material.name, 'tenantBoards');
    assert.ok(Math.abs(eastBoard.uv.x - cornerBoard.uv.x) < .01);
    assert.ok(Math.abs(eastBoard.uv.y - cornerBoard.uv.y) < .0001);
    assert.equal(shoot(sides.south, 5, floor + 20).object.material.name, 'stone');

    const camera = new PerspectiveCamera(47, 1.6, .8, 2050);
    camera.position.fromArray(views.ga.eye);
    camera.lookAt(new Vector3(...views.ga.target));
    camera.updateMatrixWorld();
    for (const [x, z] of item.ring) for (const y of [floor, roof]) {
      const projected = new Vector3(x, y, z).project(camera);
      assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1);
    }
  } finally {
    for (const mesh of group.children) mesh.geometry.dispose();
    Object.values(materials).forEach(material => material.dispose());
  }
});

test('street glass captures facing buildings once per frame and reuses the result until the light changes', async context => {
  const { CubeCamera, Group, Mesh, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera } = await import('three');
  const { profiles } = await import('./lighting.js');
  const { streetReflection, updateStreetReflections } = await import('./world-real/street-buildings/street-reflection.js');
  const captures = [];
  context.mock.method(CubeCamera.prototype, 'update', function (_, scene) {
    captures.push({ x: this.position.x, names: scene.children.map(child => child.name) });
  });
  const sky = new Mesh();
  const terminal = new Group();
  terminal.name = 'terminal';
  const tower = new Group();
  tower.name = 'tower';
  const terminalGlass = new MeshStandardMaterial();
  const towerGlass = new MeshStandardMaterial();
  const towerDarkGlass = new MeshStandardMaterial();
  const probes = [
    streetReflection({}, [tower], sky, { point: [12, 0, -25], groundY: -8, glazing: [terminalGlass] }, true),
    streetReflection({}, [terminal], sky, { point: [-5, 0, -15], groundY: -8, glazing: [towerGlass, towerDarkGlass] }, true),
  ];
  const camera = new PerspectiveCamera(60, 1.5, .8, 2000);
  try {
    assert.equal(updateStreetReflections(probes, new OrthographicCamera()), false);
    camera.lookAt(0, 0, 20);
    assert.equal(updateStreetReflections(probes, camera), false);
    camera.lookAt(0, 0, -20);
    assert.equal(updateStreetReflections(probes, camera), true);
    assert.deepEqual(captures.map(view => view.x), [-5]);
    assert.ok(captures[0].names.includes('terminal') && !captures[0].names.includes('tower'));
    assert.ok(towerGlass.envMap?.isCubeTexture);
    assert.equal(towerGlass.envMap, towerDarkGlass.envMap);
    assert.equal(terminalGlass.envMap, null);
    assert.equal(updateStreetReflections(probes, camera), true);
    assert.deepEqual(captures.map(view => view.x), [-5, 12]);
    assert.ok(captures[1].names.includes('tower') && !captures[1].names.includes('terminal'));
    assert.equal(updateStreetReflections(probes, camera), false);
    const previous = towerGlass.envMap;
    for (const probe of probes) probe.light(profiles.dusk, true);
    assert.equal(updateStreetReflections(probes, camera), true);
    assert.equal(towerGlass.envMap, previous);
    assert.equal(towerGlass.envMapIntensity, 1);
  } finally {
    for (const probe of probes) probe.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
    for (const material of [terminalGlass, towerGlass, towerDarkGlass]) material.dispose();
  }
  assert.equal(terminalGlass.envMap, null);
  assert.equal(towerGlass.envMap, null);
});

test('Gwangjudaero uses the city curb positions, continuous sidewalks and six lanes in the street scene', async () => {
  const { DoubleSide, Group, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const { assembleRoads, paintLift } = await import('./world-real/roads.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const roads = data.mobility.roads;
  const { carriageway, west_sidewalk: west, east_sidewalk: east, terminal_paving: apron } =
    Object.fromEntries(roads.filter(road => road.source === 'road_edges').map(road => [road.role, road]));
  assert.ok(Math.abs(carriageway.widthM - 29.72) < .04);
  assert.deepEqual(carriageway.boundaryRows, [988, 2806]);
  assert.equal(carriageway.laneCount, 6);
  assert.equal(carriageway.markings.filter(mark => mark.type === 'separator').length, 4);
  assert.equal(carriageway.markings.filter(mark => mark.type === 'median').length, 2);
  assert.ok(carriageway.markings.every(mark => mark.points.every(point => containsPoint(carriageway, point))));
  assert.ok(carriageway.divider.every(point => containsPoint(carriageway, point)));
  assert.ok(data.vegetation.trees.every(tree => !containsPoint(carriageway, tree.point)));
  const original = roads.filter(road => road.sourceId === 'osm/way/278682543');
  assert.ok(original.every(road => !containsPoint(road, [25, 240])));
  for (const [z, rampEnd] of [[179.4, original[0]], [304, original[1]]]) {
    const shared = carriageway.ring.filter(point => point[1] === z);
    const end = rampEnd.ring.filter(point => point[1] === z);
    assert.ok(end.length >= 2 && end.every(point => shared.some(v => Math.abs(point[0] - v[0]) < .04)));
  }
  const footways = data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk');
  for (const x of [9, 43]) assert.ok(footways.some(shape => containsPoint(shape, [x, 240])), `footway at ${x}`);
  const mats = Object.fromEntries(['laneWhite', 'laneYellow', 'darkMetal', 'kerb'].map(name => [name, new MeshBasicMaterial({ name, side: DoubleSide })]));
  const group = new Group();
  try {
    assembleRoads(group, data, () => 10, mats);
    const paint = group.children.find(mesh => mesh.material.name === 'laneYellow');
    const [[ax, az], [bx, bz]] = carriageway.markings.find(mark => mark.type === 'median').points;
    const hit = new Raycaster(new Vector3((ax + bx) / 2, 20, (az + bz) / 2), new Vector3(0, -1, 0)).intersectObject(paint)[0];
    assert.ok(Math.abs(hit.point.y - (10 + paintLift)) < .001);
    assert.ok(group.children.some(mesh => mesh.name === 'Road kerbs'));
    // A tile makes its kerbs and median rails square by square as the eye comes near; the squares together make each stone once.
    const { roadEdges } = await import('./world-real/roads.js');
    const { drain } = await import('./world-real/steps.js');
    const triangles = parts => Object.fromEntries(['Road kerbs', 'Guard fences'].map(name => [name, parts.filter(mesh => mesh.name === name).reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count / 3, 0)]));
    const whole = triangles(group.children), edges = roadEdges(data, () => 10), squares = new Group();
    for (const [x0, x1] of [[-Infinity, 120], [120, Infinity]]) for (const [z0, z1] of [[-Infinity, 240], [240, Infinity]]) drain(edges(squares, mats, [x0, z0, x1, z1]));
    assert.ok(whole['Road kerbs'] > 0 && whole['Guard fences'] > 0);
    assert.deepEqual(triangles(squares.children), whole);
    squares.children.forEach(mesh => mesh.geometry.dispose());
  } finally {
    for (const mesh of group.children) mesh.geometry.dispose();
    Object.values(mats).forEach(material => material.dispose());
  }
});

test('lane lines follow the kerbs the city records', async () => {
  const { areaIndex } = await import('./mapped/area-index.js');
  const data = await complete();
  const paved = areaIndex([...data.street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...data.street.crosswalks]);
  const stretches = data.mobility.roads.flatMap(road => road.middles ?? []);
  assert.ok(stretches.length > 150 && stretches.some(({ stops }) => stops.some(Boolean)));
  const outside = stretches.filter(({ path: [[ax, az], [bx, bz]], widthM }) => {
    const length = Math.hypot(bx - ax, bz - az);
    return ![-.4, 0, .4].every(side => paved((ax + bx) / 2 - (bz - az) / length * widthM * side, (az + bz) / 2 + (bx - ax) / length * widthM * side));
  });
  assert.ok(outside.length < stretches.length * .04, `${outside.length} of ${stretches.length}`);
});

test('the current runs from the weirs towards the east edge of the map', async () => {
  const { currentAt } = await import('./world-real/water-mesh.js');
  const { surface } = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  assert.ok(surface.water[0].weirs.length >= 3);
  const current = currentAt(surface.water[0].flows);
  assert.ok(current(250, 200)[1] < -.8, 'the main river runs north past the park');
  assert.ok(current(-300, -290)[0] > .8, 'the side stream runs east');
});

test('a WGS84 position lands on the sourced scene point and a mission is placed on the map', async () => {
  const { livePlaces, scenePoint } = await import('./mapped/live-places.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  for (const place of data.places.landmarks) {
    const [x, z] = scenePoint(data.manifest, ...place.wgs84);
    assert.ok(Math.hypot(x - place.point[0], z - place.point[1]) < .05, place.id);
  }
  const live = livePlaces(data, new URLSearchParams({ spot: '37.41069,127.257815', name: '경안동우체국' }));
  assert.equal(data.places.landmarks[0], live.mission);
  assert.equal(live.self.point, undefined);
  assert.equal(live.locate({ latitude: 35, longitude: 129 }), false);
  assert.ok(live.locate({ latitude: 37.4116, longitude: 127.2604 }) && Math.hypot(...live.self.point) < .01);
});

test('road bridges stand on piers clear of the paths and every street climbs to its deck', async () => {
  const { pierRows } = await import('./world-real/bridge-supports.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const { roadIsFootpath } = await import('./mapped/road-roles.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const paths = [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)];
  const onPath = point => paths.some(path => containsPoint(path, point));
  for (const id of ['bridges/8', 'bridges/9']) {
    const deck = data.mobility.bridges.find(item => item.sourceId === id);
    const columns = pierRows(deck, data.surface.water, onPath).flat();
    assert.ok(columns.length >= 4, id);
    assert.ok(columns.every(point => containsPoint(deck, point) && !onPath(point)), id);
  }
  const { bridgeGrade } = await import('./mapped/bridge-grade.js');
  const ground = groundSampler(data.elevation), surface = bridgeGrade(data).over(ground);
  for (const id of ['bridges/8', 'bridges/9']) {
    const deck = data.mobility.bridges.find(item => item.sourceId === id);
    const [cx, cz] = deck.point, ends = data.street.roadSurfaces.flatMap(({ ring }) => ring).filter(([x, z]) => deck.ring.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.2));
    assert.ok(ends.length > 1, id);
    for (const [x, z] of ends) {
      const away = Math.hypot(x - cx, z - cz), out = [x + (x - cx) / away * .6, z + (z - cz) / away * .6];
      if (data.street.roadSurfaces.some(shape => containsPoint(shape, out))) assert.ok(Math.abs(surface(...out) - deck.deckY) < .9, id + ' ' + out + ' ' + (surface(...out) - deck.deckY));
    }
  }
  assert.equal(surface(-200, 100), ground(-200, 100));
});

test('woodland leaves buildings, streets, the river and marked places clear', async () => {
  const { woodland } = await import('./mapped/woodland.js');
  const { containsPoint } = await import('./mapped/polygon-coverage.js');
  const data = await complete();
  const trees = woodland(data);
  // The region and 800 m around it.
  assert.ok(trees.length > 2000 && trees.length < 40000, String(trees.length));
  const solid = [...data.structures.buildings, ...data.mobility.roads, ...data.mobility.bikePaths, ...data.surface.water];
  assert.ok(trees.every(({ x, z }) => !solid.some(shape => containsPoint(shape, [x, z]))));
  assert.ok(trees.every(({ x, z }) => data.places.landmarks.every(({ point }) => Math.hypot(x - point[0], z - point[1]) >= 22)));
});

test('every official building has registered floors or is marked as an estimate, and draws its whole outline', async () => {
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const { GeometryBatch } = await import('./world-real/geometry.js');
  const { buildings } = data.structures, official = buildings.filter(item => item.source === 'gis_buildings');
  assert.ok(official.length > 900 && buildings.length - official.length < buildings.length * .03);
  assert.ok(buildings.some(item => item.name === '경안동 행정복지센터'));
  assert.ok(official.filter(item => item.heightQuality === 'display_estimate').length < official.length * .16);
  assert.ok(official.every(item => item.floors >= 1 && item.heightM >= 2.5 && item.heightM <= 90));
  assert.ok(official.filter(item => item.shops?.length).length > 250);
  const area = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], index) => sum + ring[index][0] * z - x * ring[index][1], 0)) / 2;
  for (const item of buildings) {
    const batch = new GeometryBatch(), expected = area(item.ring) - item.holes.reduce((sum, hole) => sum + area(hole), 0);
    batch.floor(item, () => 0);
    let drawn = 0;
    for (let i = 0; i < batch.vertices.length; i += 9) {
      const [ax, , az, bx, , bz, cx, , cz] = batch.vertices.slice(i, i + 9);
      drawn += Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) / 2;
    }
    assert.ok(Math.abs(drawn - expected) < Math.max(.05, expected / 1000), item.id);
  }
});

test('street fixtures keep the recorded positions and carry no staff or phone data', async () => {
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const { street } = data;
  assert.ok(street.crosswalks.length > 150 && street.lamps.length > 300 && street.signals.length > 70 && street.stops.length > 25);
  assert.ok(street.crosswalks.filter(item => item.axis).every(({ axis }) => Math.abs(Math.hypot(...axis) - 1) < .001));
  assert.ok([...street.lamps, ...street.stops, ...street.signals.filter(item => item.toRoad)].every(item => Math.abs(Math.hypot(...item.toRoad) - 1) < .01 || Math.hypot(...item.toRoad) === 0));
  assert.ok(!/\d{2,3}-\d{3,4}-\d{4}/.test(JSON.stringify(street)));
});

test('cutting a merged mesh into squares keeps every triangle and gives each piece its own bounds', async () => {
  const { cutIntoSquares } = await import('./world-real/detail-range.js');
  const { GeometryBatch } = await import('./world-real/geometry.js');
  const { MeshBasicMaterial } = await import('three');
  const batch = new GeometryBatch();
  for (let i = 0; i < 6000; i++) batch.triangle([i % 100 * 9, 0, Math.floor(i / 100) * 9], [i % 100 * 9 + 5, 0, Math.floor(i / 100) * 9], [i % 100 * 9, 2, Math.floor(i / 100) * 9 + 5]);
  const pieces = cutIntoSquares(batch.mesh(new MeshBasicMaterial()));
  assert.ok(pieces.length > 10);
  assert.equal(pieces.reduce((sum, piece) => sum + piece.geometry.index.count / 3, 0), 6000);
  assert.ok(pieces.every(piece => piece.geometry.boundingSphere.radius < 110));
});

test('a batch keeps each direction in four signed bytes within a degree of the face it belongs to', async () => {
  const { MeshBasicMaterial } = await import('three');
  const batch = new GeometryBatch();
  batch.triangle([0, 0, 0], [3, 1, 0], [0, 2, 5]);
  batch.triangle([0, 0, 0], [0, 1, 0], [1, 0, 0]);
  const normal = batch.mesh(new MeshBasicMaterial()).geometry.attributes.normal;
  assert.ok(normal.array instanceof Int8Array && normal.itemSize === 4 && normal.normalized);
  const faces = [[5, -15, 6], [0, 0, -1]].map(v => v.map(c => c / Math.hypot(...v)));
  for (let corner = 0; corner < 6; corner++) {
    const [x, y, z] = [normal.getX(corner), normal.getY(corner), normal.getZ(corner)], length = Math.hypot(x, y, z), face = faces[Math.floor(corner / 3)];
    assert.ok(Math.acos(Math.min(1, (x * face[0] + y * face[1] + z * face[2]) / length)) < Math.PI / 180);
  }
});

test('a print sheet lays its pictures in rows from the tallest down, none on another, and no taller than in the order they came', async () => {
  const { PrintSheet } = await import('./world-real/print-sheet.js');
  const sizes = [[128, 128], [128, 128], [640, 300], [350, 500], [350, 500], ...Array.from({ length: 22 }, () => [900, 76]), ...Array.from({ length: 22 }, () => [200, 262]), [240, 160], [360, 220], [760, 190], [360, 140]];
  const sheet = new PrintSheet(), boxes = sizes.map(([w, h]) => sheet.add(w, h, () => {}));
  sheet.place();
  let x = 4, y = 4, tall = 0, bottom = 4;
  for (const [w, h] of sizes) {
    if (x + w + 4 > 2048) [x, y, tall] = [4, bottom, 0];
    x += w + 4; tall = Math.max(tall, h); bottom = Math.max(bottom, y + h + 4);
  }
  assert.ok(sheet.height <= bottom);
  for (const [i, [ax, ay, aw, ah]] of boxes.entries()) {
    assert.ok(ax >= 4 && ay >= 4 && ax + aw <= 2044 && ay + ah <= sheet.height - 4);
    for (const [bx, by, bw, bh] of boxes.slice(i + 1)) assert.ok(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay);
  }
});

test('the drawing resolution drops for a device that keeps missing frames and comes back when that does not help', async () => {
  const { frameBudget } = await import('./world-real/frame-budget.js');
  const run = (gapAt, count = 600) => {
    const changes = [];
    let ratio = 2;
    const steps = ['reflection', 'mirror', 'air', 'samples'].map(name => () => changes.push(name));
    const budget = frameBudget(ratio, { resize: value => { ratio = value; changes.push(value); }, steps });
    for (let i = 0; i < count; i++) budget.frame(gapAt(ratio, i));
    return changes;
  };
  assert.deepEqual(run(() => 16.7), []);
  assert.deepEqual(run((_, i) => i % 9 ? 16.7 : 900), []);
  // Pixels that do not help come back, then the heavy passes go one by one.
  assert.deepEqual(run(() => 34), [1.6, 2, 'reflection', 'mirror', 'air', 'samples']);
  assert.deepEqual(run(ratio => 34 * ratio * ratio / 4), [1.6, 1.28]);
});

test('a walk exists between every pair of bus stops and does not stray far from the straight line', async () => {
  const { walkingNetwork, walkingRoute } = await import('./mapped/walking-route.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  // Stops past the region's edge reach streets that come with its surroundings.
  const [west, north, east, south] = data.manifest.focus, network = walkingNetwork(data.mobility, data.street.crosswalks);
  const stops = data.street.stops.filter(({ point: [x, z] }) => x > west && x < east && z > north && z < south);
  for (const [index, from] of stops.entries()) for (const to of stops.slice(index + 1)) {
    const straight = Math.hypot(from.point[0] - to.point[0], from.point[1] - to.point[1]);
    if (straight < 2) continue;
    const { points, metres } = walkingRoute(network, from.point, to.point);
    assert.deepEqual([points[0], points.at(-1)], [from.point, to.point]);
    assert.ok(metres >= straight - 1 && metres < straight * 2.5 + 60, from.name + ' → ' + to.name + ' ' + Math.round(metres));
  }
});

test('finished places join the map and a missing server leaves it unchanged', async () => {
  const { addFinishedPlaces } = await import('./mapped/live-places.js');
  const data = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash });
  const before = data.places.landmarks.length;
  await addFinishedPlaces(data, async () => { throw new TypeError('offline'); });
  await addFinishedPlaces(data, async () => new Response('', { status: 404 }));
  assert.equal(data.places.landmarks.length, before);
  const places = [{ name: '경안동우체국', latitude: 37.41069, longitude: 127.257815 }, { name: '부산', latitude: 35.1, longitude: 129 }];
  await addFinishedPlaces(data, async () => Response.json({ places }));
  assert.deepEqual(data.places.landmarks.slice(before).map(({ title, done }) => [title, done]), [['경안동우체국', true]]);
  // Two finished missions at one place, each at its own entrance, mark it once; another place of the same name far away is its own.
  const twice = await loadMappedScene(base.href, { fetcher: fileFetcher(), hash }), count = twice.places.landmarks.length;
  const terminal = [{ name: '광주종합터미널', latitude: 37.408807, longitude: 127.261098 }, { name: '광주종합터미널', latitude: 37.40895, longitude: 127.26125 }, { name: '광주종합터미널', latitude: 37.41069, longitude: 127.257815 }];
  await addFinishedPlaces(twice, async () => Response.json({ places: terminal }));
  assert.deepEqual(twice.places.landmarks.slice(count).map(({ title }) => title), ['광주종합터미널', '광주종합터미널']);
  assert.ok(Math.hypot(...twice.places.landmarks.at(-1).point.map((value, axis) => value - twice.places.landmarks.at(-2).point[axis])) > 60);
});
