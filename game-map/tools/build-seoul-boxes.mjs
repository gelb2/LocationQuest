// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
// 서울 조각의 건물에서 먼 건물 상자를 다시 만든다. 조각이나 건물 설정을 다시 구우면 이 명령을 돌린다.
//   node game-map/tools/build-seoul-boxes.mjs            상자 파일과 목록(far/ground.json)을 새로 쓴다.
//   node game-map/tools/build-seoul-boxes.mjs --check    지금 파일이 조각과 맞는지만 본다. 다르면 1로 끝난다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { applyBuildingSettings, markRidges } from '../src/mapped/building-settings.js';
import { recordedWorks } from '../src/mapped/record-cover.js';
import { namsanTowerFrom, prepareNamsanBuildings } from '../src/world-real/buildings.js';
import { packBoxes } from '../src/world-real/far-box-file.js';
import { farTones } from '../src/world-real/far-tones.js';
import { towerSite } from '../src/world-real/street-buildings/namsan-tower.js';

export const seoulRoot = fileURLToPath(new URL('../public/cities/seoul/', import.meta.url));
const json = path => {
  const bytes = readFileSync(existsSync(path) ? path : path + '.gz');
  return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes);
};
const crossed = ring => ring.reduce((sum, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * z; }, 0) / 2;

/** 윤곽을 감싸는 가장 작은 직사각형: 가운데, 폭, 깊이와 동쪽에서 북쪽으로 돈 각도. */
export function boxOf(ring) {
  let least = Infinity, found;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-3) continue;
    const c = (bx - ax) / length, s = (bz - az) / length;
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (const [x, z] of ring) {
      const along = x * c + z * s, across = z * c - x * s;
      west = Math.min(west, along); east = Math.max(east, along);
      north = Math.min(north, across); south = Math.max(south, across);
    }
    const area = (east - west) * (south - north);
    if (area >= least) continue;
    least = area;
    const u = (west + east) / 2, v = (north + south) / 2;
    found = { x: u * c - v * s, z: u * s + v * c, width: east - west, depth: south - north, turn: (Math.atan2(-s, c) + Math.PI) % Math.PI };
  }
  return found;
}

/** 조각 하나가 상세하게 그리는 건물. 지도와 같은 차례로 남산 자료와 건물 설정을 걸고, 가운데가 이 조각에 있는 것만 남긴다. */
export function buildingsOf(root, index, current, id) {
  const { grid, tiles } = index, [col, row] = id.split('_').map(Number), half = grid.size / 2;
  const layer = name => json(`${root}tiles/${id}/${name}-${tiles[id].layers[name][0].slice(0, 12)}.json`).data;
  const structures = layer('structures'), data = { structures, street: layer('street'), mobility: layer('mobility'), surface: layer('surface'), edge: { buildings: [] },
    manifest: { anchor: [grid.size * (col + .5), grid.size * (row + .5)] } };
  data.manifest.namsanTower = namsanTowerFrom(data.manifest, grid, towerSite);
  if (data.manifest.namsanTower) prepareNamsanBuildings(data);
  const entries = current.tiles[id] ? json(`${root}buildings/tiles/${id}-${current.tiles[id]}.json`).buildings : {};
  applyBuildingSettings(data, entries);
  if (Object.keys(entries).length) markRidges(data);
  const works = recordedWorks(data), east = grid.west + grid.size * (col + .5), north = grid.north - grid.size * (row + .5);
  return structures.buildings.filter(({ id: own, point: [x, z], ring }) => x >= -half && x < half && z >= -half && z < half && !works.has(own) && crossed(ring)).map(item => {
    const box = boxOf(item.ring);
    return { id: item.id, east: east + box.x, north: north - box.z, width: box.width, depth: box.depth, turn: box.turn, height: item.heightM, ...farTones(item) };
  });
}

/** 서울 전체의 상자. 조각 밖에는 상자를 두지 않는다. */
export function seoulBoxes(root = seoulRoot) {
  const index = json(root + 'tiles/index.json'), current = json(root + 'buildings/current.json');
  return Object.keys(index.tiles).flatMap(id => buildingsOf(root, index, current, id));
}

export function buildSeoulBoxes(root = seoulRoot, { check = false } = {}) {
  const manifest = root + 'far/ground.json', meta = json(manifest), { bytes, ...boxes } = packBoxes(seoulBoxes(root));
  const file = `boxes-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.bin`, old = meta.boxes.file;
  if (check) return { file, old, same: file === old && JSON.stringify({ file, ...boxes }) === JSON.stringify(meta.boxes), count: boxes.count };
  writeFileSync(`${root}far/${file}`, bytes);
  writeFileSync(manifest, JSON.stringify({ ...meta, boxes: { file, ...boxes } }, null, 1) + '\n');
  if (old !== file) rmSync(`${root}far/${old}`, { force: true });
  return { file, old, same: file === old, count: boxes.count };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check'), { file, old, same, count } = buildSeoulBoxes(seoulRoot, { check });
  console.log(check ? same ? `먼 건물 상자 ${count}개가 조각과 같다.` : `먼 건물 상자가 조각과 다르다(${old}, 다시 만들면 ${file}). node game-map/tools/build-seoul-boxes.mjs 를 돌린다.` : `먼 건물 상자 ${count}개를 ${file} 에 적었다.`);
  if (check && !same) process.exitCode = 1;
}
