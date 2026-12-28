// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 두 지도에서 실제로 불러오는 코드만 센다. 테스트나 주석에 이름을 적은 파일은 그리는 곳이 아니다.
import { readSource } from '../map-structure/read.mjs';

const root = 'game-map/src/';
const parts = [
  ['도로와 다리', /(?:road|paving|bridge|track|rail|viaduct|tunnel|crossing|street-plan|street-surface)/, /^(?:ground|city-world|grade|tile|landmarks|plan|route|street)/],
  ['나무와 녹지', /(?:tree|vegetation|wood|garden|grove|park|landscap|planting|scenery)/, /^(?:tree|world|tile|ground|landmarks|furniture)/],
  ['지면과 물', /(?:terrain|ground|shore|water|river|stream|far-han|bank-join)/, /(?:ground|world|grade|tile|landmarks)/],
  ['거리 시설', /(?:street-|lamp|fixture|traffic|bus-|car-model|fence|sign|post|prop|bench|furniture|stop|people)/, /(?:street|furniture|board|landmarks|world|signs|life|tile)/],
  ['건물과 명소', /(?:building|facade|tower|landmark|hanok|factory|roof|civic|temple|village|fortress|palace|dongdaemun|ddp|bongeunsa|jongno|monument|stadium|terminal|hospital|sculpture)/, /(?:building|landmark|board|solid|street|part-model|wall-|exterior|world)/],
];

/** 마감과 도형을 두 보기에서 함께 쓰는 대표 경로. 파일을 나누면 양쪽에서 새 경로가 실제로 이어져야 한다. */
export const shared = [
  'mapped/load-tiles.js', 'mapped/building-settings.js', 'mapped/road-paving.js', 'mapped/bridge-grade.js',
  'mapped/viaducts.js', 'mapped/tunnel-mouths.js', 'world-real/hanok.js', 'world-real/seoul-landmarks.js',
  'world-real/street-buildings/namsan-tower.js', 'world-real/street-buildings/chamjoeun-hospital.js',
  'world-real/street-buildings/ga-tower.js', 'world-real/street-buildings/terminal-mesh.js',
  'world-real/street-records.js', 'world-real/tile-grounds.js',
].map(path => root + path);

export const source = path => /^game-map\/src\/(?:world-real|pixel-real|mapped|shared)\/.+\.(?:m?js|json)$/.test(path) && !/\.(?:test|fixture)\./.test(path);
const starting = {
  flat: ['pixel-real/tile-worker.js', 'pixel-real/map.js'],
  spatial: ['world-real/tile-world.js', 'world-real/plan-worker.js', 'world-real/scene.js'],
};

export function links(files) {
  const edges = new Map();
  function follow(where) {
    const live = new Set(), pending = starting[where].map(name => root + name);
    while (pending.length) {
      const file = pending.pop();
      if (live.has(file) || !files.has(file)) continue;
      live.add(file);
      if (file.endsWith('.json')) continue;
      if (!edges.has(file)) {
        const { imports } = readSource(file, files.get(file), path => files.has(path));
        edges.set(file, imports.map(one => one.to));
      }
      for (const next of edges.get(file)) {
        // 열기 화면의 보기 전환 단추를 통해 다른 지도 전체가 연결된 것으로 세지 않는다.
        if (next.startsWith(root + 'pixel-real/') && where === 'spatial') continue;
        if (next.startsWith(root + 'world-real/') && where === 'flat' && starting.spatial.includes(next.slice(root.length))) continue;
        pending.push(next);
      }
    }
    return live;
  }
  return { flat: follow('flat'), spatial: follow('spatial') };
}

export function lostLinks({ flat, spatial }, list = shared) {
  return list.flatMap(file => [!flat.has(file) && '2D', !spatial.has(file) && '3D'].filter(Boolean).map(mode => mode + '에서 더는 읽지 않습니다. ' + file));
}

/** 같은 소스를 읽는 변경은 그 자체가 양쪽 변경이다. 별도 도형과 도트 그림을 쓸 때는 해당 종류의 2D 그리기도 함께 고친다.
 * 삭제한 파일은 변경 전 연결을 보고, 새 파일은 기존 분류에 이름이 없어도 지도에 붙인 모형이라면 확인한다. */
export function missingView(changed, before, after) {
  const was = path => before.flat.has(path) || before.spatial.has(path);
  const drawn = (path, side) => after[side].has(path) || !after.files.has(path) && before[side].has(path);
  const flat = changed.filter(path => path.startsWith(root + 'pixel-real/') && drawn(path, 'flat')).map(path => path.slice((root + 'pixel-real/').length));
  const gaps = [];
  for (const path of changed) {
    if (!source(path) || !path.startsWith(root + 'world-real/')) continue;
    const name = path.slice((root + 'world-real/').length);
    const part = parts.find(([, pattern]) => pattern.test(name));
    if (!part && (was(path) || !after.spatial.has(path))) continue;
    if (drawn(path, 'flat')) continue;
    if (!part && !/(?:Geometry|Mesh|\.addFace\b|\.triangle\b|\.box\b)/.test(after.files.get(path))) continue;
    const [title, , companion] = part ?? ['새 지도 모형', null, /(?:landmark|solid|building|world|street|ground|tree|furniture)/];
    if (!flat.some(file => companion.test(file))) gaps.push(title + ' 변경에 맞는 2D 그림이 없습니다. ' + path);
  }
  return gaps;
}
