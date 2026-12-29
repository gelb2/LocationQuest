// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import { areaNamer, checkIndex, tileFrame, tileName, tileOf } from './mapped/tile-index.js';
import { tileLayers } from './mapped/load-tiles.js';

const root = new URL('../public/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const half = index.grid.size / 2;
const read = (id, name) => {
  const [hash, bytes] = index.tiles[id].layers[name], file = readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json`, root));
  return { file, hash, bytes, layer: JSON.parse(file) };
};
const layers = new Map(Object.keys(index.tiles).map(id => [id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)]))]));

test('every tile layer is the file the list names, with its hash and size', () => {
  assert.deepEqual(readdirSync(root).filter(name => statSync(new URL(name, root)).isDirectory()).sort(), Object.keys(index.tiles).sort());
  for (const [id, found] of layers) for (const [name, { file, hash, bytes, layer }] of Object.entries(found)) {
    assert.equal(file.length, bytes, id + ' ' + name);
    assert.equal(createHash('sha256').update(file).digest('hex'), hash, id + ' ' + name);
    assert.deepEqual([layer.schemaVersion, layer.layer, layer.tile], [1, name, id]);
  }
});

test('neighbouring tiles meet at the same height along their whole edge', () => {
  const at = (height, x, z) => height.heights[Math.round((z - height.origin[1]) / height.pitch) * height.cols + Math.round((x - height.origin[0]) / height.pitch)];
  let edges = 0;
  for (const [id, found] of layers) {
    const [east, south] = tileOf(id), own = found.elevation.layer.data;
    for (const [next, shift] of [[tileName(east + 1, south), [half, 0]], [tileName(east, south + 1), [0, half]]]) {
      if (!layers.has(next)) continue;
      const other = layers.get(next).elevation.layer.data;
      for (let along = -half; along <= half; along += own.pitch) {
        const [x, z] = shift[0] ? [half, along] : [along, half];
        assert.equal(at(own, x, z), at(other, x - 2 * shift[0], z - 2 * shift[1]), `${id} | ${next} at ${along}`);
      }
      edges++;
    }
  }
  assert.ok(edges > 100);
});

test('ground is cut at the tile edge and what stands on it belongs to one tile only', () => {
  const owners = new Map();
  const within = ([x, z]) => x >= -half - .01 && x <= half + .01 && z >= -half - .01 && z <= half + .01;
  for (const [id, found] of layers) {
    const { surface, mobility, street, structures } = Object.fromEntries(Object.entries(found).map(([name, { layer }]) => [name, layer.data]));
    for (const item of [...surface.water, ...surface.green, ...mobility.roads, ...street.roadSurfaces]) assert.ok(item.ring.every(within), id + ' ' + item.id);
    for (const item of structures.buildings) {
      assert.ok(item.point[0] >= -half && item.point[0] < half && item.point[1] >= -half && item.point[1] < half, id + ' ' + item.id);
      assert.ok(!owners.has(item.id) || owners.get(item.id) === id, `${item.id} in ${owners.get(item.id)} and ${id}`);
      owners.set(item.id, id);
    }
  }
});

test('the river level of the map is each tile\'s own level at its middle', () => {
  const region = Object.keys(index.regions)[0], frame = tileFrame(index, region);
  for (const [id, entry] of Object.entries(index.tiles)) if (entry.level !== null) assert.ok(Math.abs(frame.level(...frame.middle(id)) - entry.level) < 1e-6, id);
});

test('the tiles stay well inside the 300 MB a deployment may hold', () => {
  const bytes = [...layers.values()].reduce((sum, found) => sum + Object.values(found).reduce((part, { bytes: size }) => part + size, 0), 0);
  assert.ok(bytes < 150e6, Math.round(bytes / 1e6) + ' MB');
});

test('a WGS84 position lands on its EPSG:5186 point anywhere on the tiles, and places stay on the map of tiles outside the region', async () => {
  const { livePlaces } = await import('./mapped/live-places.js');
  const frame = tileFrame(index, 'gyeongan');
  for (const [id, { center }] of Object.entries(index.tiles)) {
    const [x, z] = frame.point(...center), [mx, mz] = frame.middle(id);
    assert.ok(Math.hypot(x - mx, z - mz) < .02, id);
  }
  const data = { manifest: { originWgs84: [127.2575, 37.41], bounds: [-500, -500, 500, 500] }, elevation: { origin: [-500, -500], pitch: 500, cols: 3, rows: 3, heights: Array(9).fill(40) }, places: { landmarks: [] } };
  const spot = new URLSearchParams({ spot: '37.3468404,127.1751579', name: '오포' });
  assert.equal(livePlaces(structuredClone(data), spot).mission, undefined, 'outside the region alone');
  const onTiles = { point: frame.point, holds: (x, z) => Boolean(index.tiles[frame.at(x, z)]) };
  const live = livePlaces(data, spot, onTiles);
  assert.equal(frame.at(...live.mission.point), '5_24');
  assert.equal(live.locate({ latitude: 35, longitude: 129 }), false);
});

test('every part of every tile names its neighbourhood: a course region in its frame, a dong in the city, nothing outside', () => {
  const areas = JSON.parse(readFileSync(new URL('areas.json', root)));
  assert.deepEqual(Object.keys(areas.tiles).sort(), Object.keys(index.tiles).sort());
  for (const [id, row] of Object.entries(areas.tiles)) assert.ok(row.length === areas.cells ** 2 && [...row].every(digit => areas.names[parseInt(digit, 36)] !== undefined), id);
  const frame = tileFrame(index, 'gyeongan'), named = areaNamer(areas, frame);
  assert.equal(named(0, 0), '경안천 수변');
  assert.equal(named(...frame.point(127.1751579, 37.3468404)), '능평동');
  // Hills far from any shop take the dong whose boundary holds them; the nearest shop named them 남한산성면, 퇴촌면 and 초월읍.
  assert.equal(named(...frame.point(127.29273, 37.45635)), '퇴촌면');
  assert.equal(named(...frame.point(127.35531, 37.49727)), '남종면');
  assert.equal(named(...frame.point(127.33845, 37.36757)), '곤지암읍');
  assert.equal(named(...frame.point(127.10, 37.40)), '', 'Seongnam, past the city boundary');
  assert.equal(named(1e6, 1e6), '', 'no tile');
});

test('wide water of the stream records lies level, meets its neighbours at the same height and never stands above its shore', async () => {
  const { tileScene } = await import('./mapped/load-tiles.js');
  const { isWide, waterLevel, wideLevels } = await import('./mapped/water-level.js');
  const { areaIndex } = await import('./mapped/area-index.js');
  const { groundSampler } = await import('./mapped/spatial.js');
  // 팔당호의 원본은 광주시 하천 기록이다. 지도를 열면 위성 물 칸을 합친 외곽을 쓴다.
  assert.ok(layers.get('16_6').surface.layer.data.water.some(item => item.sourceId === 'streams/water/21'));
  const scenes = new Map([...layers].map(([id, found]) => [id, tileScene(index, id, Object.fromEntries(Object.entries(found).map(([name, { layer }]) => [name, layer])))]));
  const wide = new Map([...scenes].map(([id, data]) => [id, data.surface.water.filter(isWide)]).filter(([, list]) => list.length));
  for (const id of ['16_5', '16_6', '17_4', '18_3']) assert.ok(scenes.get(id).surface.water.some(item => item.source === 'cover'), id + ' past the city boundary');
  const north = areaIndex(wide.get('16_5')), south = areaIndex(wide.get('16_6'));
  for (let x = -half + .5; x < half; x += 1) {
    assert.ok(north(x, half - .01) && south(x, -half + .01), `Paldang water ends at the tile edge at x=${x}`);
  }
  let seams = 0, worst = 0;
  for (const [id, list] of wide) {
    const [east, south] = tileOf(id), here = { inside: areaIndex(list), level: waterLevel(scenes.get(id)) };
    for (const [next, dx] of [[tileName(east + 1, south), 1], [tileName(east, south + 1), 0]]) {
      if (!wide.has(next)) continue;
      const there = { inside: areaIndex(wide.get(next)), level: waterLevel(scenes.get(next)) };
      for (let along = -476; along <= 476; along += 8) {
        const [ax, az, bx, bz] = dx ? [half - .5, along, -half + .5, along] : [along, half - .5, along, -half + .5];
        if (!here.inside(ax, az) || !there.inside(bx, bz)) continue;
        worst = Math.max(worst, Math.abs(here.level(ax, az) - there.level(bx, bz)));
        seams++;
      }
    }
    // At its own shore the water lies below the ground.
    const data = scenes.get(id), levels = wideLevels(data), ground = groundSampler(data.elevation);
    for (const item of list) for (let i = 1; i < item.ring.length; i += 7) {
      const [x, z] = item.ring[i];
      if (Math.abs(x) < half - 130 && Math.abs(z) < half - 130) assert.ok(levels(item)(x, z) < ground(x, z) + .3, `${id} ${item.id} at ${x},${z}`);
    }
  }
  assert.ok(seams > 1000, String(seams));
  assert.ok(worst < .5, worst.toFixed(2) + ' m');
});
