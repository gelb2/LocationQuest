export const layerNames = ['elevation', 'surface', 'mobility', 'structures', 'vegetation', 'places', 'street'];

const categories = {
  surface: ['water', 'green', 'riverZone'],
  mobility: ['roads', 'bikePaths', 'bridges'],
  structures: ['buildings'],
  vegetation: ['trees'],
  places: ['landmarks'],
  street: ['roadSurfaces', 'crosswalks', 'humps', 'parkingLots', 'lamps', 'stops', 'signals', 'fences'],
};

const withoutArea = new Set(['trees', 'landmarks', 'lamps', 'stops', 'signals', 'fences']);
const pointIsFinite = point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
const hex = /^[a-f0-9]{64}$/;

export function validateManifest(manifest) {
  if (manifest?.schemaVersion !== 1 || !/^[a-z-]+$/.test(manifest.id) ||
      manifest.projection !== 'EPSG:5186' || manifest.units !== 'm' ||
      manifest.axes?.x !== 'east' || manifest.axes.y !== 'up' || manifest.axes.z !== 'south' ||
      !hex.test(manifest.revision) || !pointIsFinite(manifest.originWgs84) ||
      !Array.isArray(manifest.bounds) || manifest.bounds.length !== 4 || !manifest.bounds.every(Number.isFinite) ||
      manifest.bounds[0] >= manifest.bounds[2] || manifest.bounds[1] >= manifest.bounds[3] ||
      !manifest.sources || Object.values(manifest.sources).some(item => !hex.test(item.sha256))) {
    throw new Error('지도 장면의 좌표계 또는 출처를 확인할 수 없습니다.');
  }
  for (const name of layerNames) {
    const item = manifest.layers?.[name];
    if (!item || !hex.test(item.sha256) || item.file !== name + '-' + item.sha256.slice(0, 12) + '.json' ||
        !Number.isInteger(item.bytes) || item.bytes < 20 || item.bytes > 2_000_000) {
      throw new Error('장면 레이어의 판본을 확인할 수 없습니다.');
    }
  }
  return manifest;
}

// records.py stores the measured minimum rotated rectangle for hump_area.
// Only the two-dimensional paint path needs corners. Keep surveyed rings intact.
// The 2D map paints the tiles of Seoul, whose humps are written the same way.
export function humpBoundary(item) {
  if ('ring' in item || 'holes' in item || item.role !== 'hump' || item.source !== 'street_objects' ||
      !item.id?.startsWith?.('street_objects/hump/hump_area/')) return item;
  const { center, axis, lengthM, widthM } = item;
  if (!pointIsFinite(center) || !pointIsFinite(axis) || !pointIsFinite(item.point) ||
      ![lengthM, widthM].every(n => Number.isFinite(n) && n > 0) ||
      center[0] !== item.point[0] || center[1] !== item.point[1]) throw new Error('과속방지턱 위치와 크기를 확인할 수 없습니다.');
  const magnitude = Math.hypot(...axis);
  // The source rounds the two components of this unit vector to four decimals.
  if (Math.abs(magnitude - 1) > .0001) throw new Error('과속방지턱 방향이 잘못됐습니다.');
  const x = axis[0] / magnitude, z = axis[1] / magnitude;
  const corner = (i, j) => [center[0] + (i * x * lengthM - j * z * widthM) / 2,
    center[1] + (i * z * lengthM + j * x * widthM) / 2];
  const ring = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  return { ...item, ring: [...ring, ring[0]], holes: [] };
}

export function validateScene(manifest, layers) {
  validateManifest(manifest);
  const height = layers.elevation;
  if (height?.kind !== 'dtm' || height.source !== 'contours' || !Number.isFinite(height.datumM) ||
      !pointIsFinite(height.origin) || !Number.isFinite(height.pitch) || height.pitch < 5 ||
      !Number.isInteger(height.rows) || !Number.isInteger(height.cols) ||
      height.rows < 2 || height.cols < 2 || height.rows * height.cols > 120_000 ||
      !Array.isArray(height.heights) || height.heights.length !== height.rows * height.cols ||
      !height.heights.every(Number.isFinite)) throw new Error('표고 격자가 장면 규격과 다릅니다.');

  if (Array.isArray(layers.street?.humps))
    layers = { ...layers, street: { ...layers.street, humps: layers.street.humps.map(humpBoundary) } };
  const seen = new Set();
  for (const [layer, lists] of Object.entries(categories)) {
    for (const category of lists) {
      const features = layers[layer]?.[category];
      if (!Array.isArray(features) || features.length !== manifest.counts[category]) {
        throw new Error('장면 지물 집계가 인계본과 다릅니다.');
      }
      for (const item of features) {
        if (!item.id || seen.has(item.id) || !Object.hasOwn(manifest.sources, item.source) || !pointIsFinite(item.point)) {
          throw new Error('장면 지물 ID, 위치 또는 출처가 잘못됐습니다.');
        }
        seen.add(item.id);
        if (!withoutArea.has(category)) validateRings(item);
        if (category === 'buildings' && ![item.baseY, item.heightM].every(Number.isFinite)) throw new Error('건물 높이 데이터 오류');
        if (category === 'bridges' && !Number.isFinite(item.deckY)) throw new Error('교량 바닥 데이터 오류');
        if (category === 'roads' && item.source === 'road_edges') validateSurveyedRoad(item);
        if (category === 'landmarks' && (!pointIsFinite(item.wgs84) || item.use !== 'map_landmark' || item.fieldValidated !== false)) {
          throw new Error('지도 표시점은 현장 인증점과 분리합니다.');
        }
      }
    }
  }
  return { manifest, ...layers };
}

function validateSurveyedRoad(road) {
  const path = points => Array.isArray(points) && points.length >= 2 && points.every(pointIsFinite);
  if (!['carriageway', 'west_sidewalk', 'east_sidewalk', 'terminal_paving'].includes(road.role) ||
      !Array.isArray(road.boundaryRows) || !road.boundaryRows.length || !road.boundaryRows.every(Number.isInteger)) {
    throw new Error('공공 도로 경계와 포장 용도를 확인할 수 없습니다.');
  }
  if (road.role === 'carriageway' && (!Number.isFinite(road.widthM) || road.widthM <= 0 ||
      !Number.isInteger(road.laneCount) || road.laneCount < 2 || !Array.isArray(road.markings) ||
      !road.markings.every(item => ['median', 'separator'].includes(item.type) && path(item.points)) || !path(road.divider))) {
    throw new Error('광주대로 차선과 중앙 난간의 위치를 확인할 수 없습니다.');
  }
}

function validateRings(item) {
  if (!Array.isArray(item.ring) || !Array.isArray(item.holes)) throw new Error('폴리곤 경계가 없습니다.');
  for (const ring of [item.ring, ...item.holes]) {
    if (ring.length < 4 || !ring.every(pointIsFinite) || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
      throw new Error('닫힌 폴리곤과 홀을 사용합니다.');
    }
  }
}
