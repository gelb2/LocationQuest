import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const featureTypes = {
  surface: { water: ['osm', 'streams'], green: ['osm', 'street_objects'], riverZone: ['river_zone'] },
  mobility: { roads: ['osm', 'road_edges'], bikePaths: ['bike_paths'], bridges: ['bridges', 'osm'] },
  structures: { buildings: ['osm', 'gis_buildings'] },
  vegetation: { trees: ['street_trees'] },
  places: { landmarks: ['osm', 'bridges'] },
  street: { ...Object.fromEntries(['roadSurfaces', 'crosswalks', 'humps', 'parkingLots', 'lamps', 'stops', 'signals']
    .map(name => [name, ['street_objects']])), fences: ['street_objects', 'osm'] },
};
// The other regions may have no river, bicycle path or bridge.
const everywhere = new Set(['roads', 'buildings', 'roadSurfaces', 'landmarks']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digestPattern = /^[a-f0-9]{64}$/;
const roadArchive = 'source/gwangjudaero-20251120.json';

export function isTerrainArtifact(path) {
  return /^game-map\/geodata\/[a-z-]+\.json$/.test(path) ||
    path === `game-map/geodata/${roadArchive}` ||
    /^game-map\/geodata\/source\/[a-z0-9.-]+\.(?:osm|geojson)\.gz$/.test(path) ||
    /^game-map\/public\/data\/[a-z-]+\/[^/]+$/.test(path);
}

/** Checks every region the map can open. */
export function inspectTerrain(root) {
  const list = join(root, 'game-map/geodata/regions.json');
  // A branch that started before the list was added has the first region only.
  const listed = existsSync(list) ? JSON.parse(readFileSync(list)) : [{ id: 'gyeongan' }];
  assert.deepEqual(readdirSync(join(root, 'game-map/public/data')).sort(), listed.map(region => region.id).sort());
  const checked = listed.map(region => inspectRegion(root, region));
  return { revision: checked[0].revision, regions: checked.length, features: checked.reduce((sum, { features }) => sum + features, 0) };
}

function inspectRegion(root, { id, bbox }) {
  const first = id === 'gyeongan';
  const catalogRoot = join(root, 'game-map/geodata');
  const outputRoot = join(root, 'game-map/public/data', id);
  const catalog = JSON.parse(readFileSync(join(catalogRoot, id + '.json')));
  assert.deepEqual([catalog.id, catalog.bbox], [id, bbox ?? catalog.bbox]);
  const manifest = JSON.parse(readFileSync(join(outputRoot, 'manifest.json')));
  assert.equal(manifest.id, id);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.projection, 'EPSG:5186');
  assert.equal(manifest.units, 'm');
  assert.deepEqual(manifest.bboxWgs84, catalog.bbox);
  assert.deepEqual(manifest.originWgs84, catalog.origin);
  assert.deepEqual(manifest.axes, { x: 'east', y: 'up', z: 'south' });
  assert.deepEqual(manifest.sources, catalog.sources);

  const official = { bridges: '15120675', river_zone: '15121086', bike_paths: '15121070', street_trees: '15120830' };
  for (const [key, id] of Object.entries(official)) {
    const source = catalog.sources[key];
    assert.equal(source.catalog, `https://www.data.go.kr/data/${id}/fileData.do`);
    assert.equal(source.publisher, '경기도 광주시');
    assert.equal(source.crs, 'EPSG:5186');
  }
  for (const source of Object.values(catalog.sources)) {
    assert.match(source.sha256, digestPattern);
    if (!source.archive) continue;
    if (source.archive !== roadArchive) assert.match(source.archive, /^source\/[a-z0-9.-]+\.(?:osm|geojson)\.gz$/);
    assert.equal(hash(readFileSync(join(catalogRoot, source.archive))), source.sha256);
  }

  const layers = {}, checks = {};
  const layerNames = ['elevation', ...Object.keys(featureTypes)];
  assert.deepEqual(Object.keys(manifest.layers), layerNames);
  assert.deepEqual(readdirSync(outputRoot).sort(), ['manifest.json', ...Object.values(manifest.layers).map(layer => layer.file)].sort());
  for (const name of layerNames) {
    const entry = manifest.layers[name];
    assert.match(entry.sha256, digestPattern);
    assert.equal(entry.file, name + '-' + entry.sha256.slice(0, 12) + '.json');
    const buffer = readFileSync(join(outputRoot, entry.file));
    assert.equal(buffer.length, entry.bytes);
    assert.equal(hash(buffer), entry.sha256);
    const layer = JSON.parse(buffer);
    assert.equal(layer.layer, name);
    assert.equal(layer.schemaVersion, 1);
    checks[name] = entry.sha256;
    layers[name] = layer.data;
  }
  assert.equal(manifest.revision, hash(JSON.stringify({ catalog, layers: checks }) + '\n'));

  const grid = layers.elevation;
  assert.match(grid.verticalReference, /^EGM2008 water level/u);
  assert.equal(grid.kind, 'dtm');
  assert.equal(grid.source, 'contours');
  assert.ok((!first || grid.datumM > 31 && grid.datumM < 36) && grid.pitch === catalog.elevationPitch);
  assert.equal(grid.heights.length, grid.rows * grid.cols);
  assert.ok(grid.heights.every(Number.isFinite));
  const [west, north, east, south] = manifest.bounds;
  assert.ok(grid.origin[0] < west && grid.origin[1] < north);
  assert.ok(grid.origin[0] + (grid.cols - 1) * grid.pitch > east);
  assert.ok(grid.origin[1] + (grid.rows - 1) * grid.pitch > south);

  const seen = new Set();
  for (const [name, categories] of Object.entries(featureTypes)) {
    for (const [type, providers] of Object.entries(categories)) {
      const features = layers[name][type];
      assert.ok(features.length > 0 || !first && !everywhere.has(type), id + ' ' + type);
      assert.equal(features.length, manifest.counts[type]);
      for (const feature of features) {
        assert.ok(feature.id && !seen.has(feature.id), feature.id);
        seen.add(feature.id);
        assert.ok(providers.includes(feature.source) && Object.hasOwn(catalog.sources, feature.source), feature.id);
        assert.ok(inside(feature.point, manifest.bounds), feature.id);
        if ('ring' in feature) {
          for (const ring of [feature.ring, ...feature.holes]) {
            assert.ok(ring.length >= 4 && ring.every(point => inside(point, manifest.bounds)), feature.id);
            assert.deepEqual(ring[0], ring.at(-1), feature.id);
          }
        }
      }
    }
  }
  if (catalog.sources.road_edges) {
    const source = catalog.sources.road_edges;
    assert.equal(source.archive, roadArchive);
    assert.equal(source.catalog, 'https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y');
    assert.equal(source.publisher, '경기도 광주시');
    assert.equal(source.crs, 'EPSG:5186');
    const archived = JSON.parse(readFileSync(join(catalogRoot, roadArchive)));
    assert.equal(archived.sourceSha256, 'c451794ab053099744c6ecbc0492eb313902b123f70967b7ff162c1017cad774');
    const surveyed = layers.mobility.roads.filter(road => road.source === 'road_edges');
    assert.deepEqual(surveyed.map(road => road.role).sort(), ['carriageway', 'east_sidewalk', 'terminal_paving', 'west_sidewalk']);
    for (const road of surveyed) {
      assert.equal(road.sourceVersion, source.edition);
      assert.ok(road.boundaryRows.every(row => Object.hasOwn(archived.rows, row)), road.id);
    }
    const carriageway = surveyed.find(road => road.role === 'carriageway');
    assert.ok(carriageway.widthM > 29 && carriageway.widthM < 31);
    assert.equal(carriageway.laneCount, 6);
    assert.equal(carriageway.markings.length, 6);
  }
  if (first) {
    const bridge = layers.places.landmarks.find(item => item.id === 'songjeong');
    const outline = layers.mobility.bridges.find(item => item.source === 'bridges' && item.sourceId === bridge.ref);
    assert.equal(bridge.title, '송정교');
    assert.equal(bridge.ref, 'bridges/9');
    assert.ok(outline);
    assert.deepEqual(bridge.point, outline.point);
    assert.ok(inside(bridge.wgs84, [127.25997, 37.41354, 127.26047, 37.41404], 0));
  }
  for (const place of layers.places.landmarks) {
    assert.ok(inside(place.wgs84, manifest.bboxWgs84, 0));
    assert.equal(place.use, 'map_landmark');
    assert.equal(place.fieldValidated, false);
  }
  return { revision: manifest.revision, features: seen.size };
}

function inside(point, bounds, rounding = .03) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    point[0] >= bounds[0] - rounding && point[1] >= bounds[1] - rounding &&
    point[0] <= bounds[2] + rounding && point[1] <= bounds[3] + rounding;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(inspectTerrain(process.argv[2] ?? process.cwd())));
}
