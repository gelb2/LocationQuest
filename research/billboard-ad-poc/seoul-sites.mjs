// 정본: [하늘 광고와 서울 광고 메쉬 기록](../../records/BILLBOARD-ADS-AERIAL-20261212.md#서울-지면-광고-메쉬)
// 서울 지형 타일에서 새 광고판·전광판 메쉬를 놓을 후보 자리를 센다. 운영 코드는 읽기만 한다.
// 사용: node research/billboard-ad-poc/seoul-sites.mjs [서울 타일 폴더] [결과 JSON]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { stopSites } from '../../game-map/src/mapped/stop-sites.js';

const base = resolve(process.argv[2] ?? 'game-map/public/cities/seoul/tiles');
const output = process.argv[3] && resolve(process.argv[3]);
const index = JSON.parse(readFileSync(resolve(base, 'index.json'), 'utf8'));
// N서울타워(남산 정상) 위치. 남산 구역 자료(namsan manifest)의 원점 둘레다.
const summit = [126.98818, 37.55118], summitReach = 600;
const major = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const rule = { roofHeight: 20, roofArea: 300, roofRoad: 40, wallHeight: 15, wallLength: 12, wallRoad: 25, crossing: 35 };

const read = (id, name, digest) => {
  const file = resolve(base, id, `${name}-${digest}.json`);
  return JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));
};
const toWgs = ([lon, lat], [x, z]) => [lon + x / (111320 * Math.cos(lat * Math.PI / 180)), lat - z / 110574];
const metresTo = ([lon, lat], [tlon, tlat]) => Math.hypot((tlon - lon) * 111320 * Math.cos(lat * Math.PI / 180), (tlat - lat) * 110574);
const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;
function segmentDistance([px, pz], [[ax, az], [bx, bz]]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
}

const tiles = [], total = { shelters: 0, roofs: 0, walls: 0, wallMetres: 0, crossings: 0 }, near = { shelters: 0, roofs: 0, walls: 0, crossings: 0 };
for (const [id, entry] of Object.entries(index.tiles)) {
  const layers = {};
  for (const name of tileLayers) layers[name] = read(id, name, entry.layers[name][0].slice(0, 12));
  const data = tileScene(index, id, layers);
  const segments = data.mobility.roads.filter(road => major.has(road.role)).flatMap(road =>
    (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, i) => [line[i], b])));
  const nearRoad = (point, reach) => segments.some(segment => segmentDistance(point, segment) < reach);
  const inSummit = point => metresTo(summit, toWgs(entry.center, point)) < summitReach;
  const roofs = [], walls = [];
  for (const item of data.structures.buildings) {
    if (item.roof === 'hanok' || !item.ring?.length) continue;
    if (item.heightM >= rule.roofHeight && area(item.ring) >= rule.roofArea && nearRoad(item.point, rule.roofRoad)) roofs.push(item.point);
    if (item.heightM < rule.wallHeight) continue;
    for (let i = 1; i < item.ring.length; i++) {
      const [a, b] = [item.ring[i - 1], item.ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < rule.wallLength) continue;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
      // 바깥쪽: 건물 중심의 반대편.
      const sign = (item.point[0] - mid[0]) * n[0] + (item.point[1] - mid[1]) * n[1] > 0 ? -1 : 1;
      const probe = [mid[0] + n[0] * sign * 8, mid[1] + n[1] * sign * 8];
      if (nearRoad(probe, rule.wallRoad)) { walls.push(mid); total.wallMetres += length; }
    }
  }
  // 신호등(역할 없는 신호 기둥)을 35m로 묶은 무리 하나를 교차로 하나로 센다.
  const lights = data.street.signals.filter(signal => !signal.role).map(signal => signal.point), crossings = [];
  for (const point of lights) if (!crossings.some(c => Math.hypot(c[0] - point[0], c[1] - point[1]) < rule.crossing)) crossings.push(point);
  const shelters = stopSites(data).filter(stop => stop.roofed).map(stop => stop.point);
  Object.assign(total, { shelters: total.shelters + shelters.length, roofs: total.roofs + roofs.length, walls: total.walls + walls.length, crossings: total.crossings + crossings.length });
  for (const [key, list] of Object.entries({ shelters, roofs, walls, crossings })) near[key] += list.filter(inSummit).length;
  tiles.push({ id, shelters: shelters.length, roofs: roofs.length, walls: walls.length, crossings: crossings.length });
}
total.wallMetres = Math.round(total.wallMetres);
const result = { observedAt: new Date().toISOString(), base, revision: index.revision ?? null, tileCount: tiles.length, rule, summit: { wgs84: summit, reachM: summitReach, ...near }, total,
  topTiles: [...tiles].sort((a, b) => b.roofs + b.walls - a.roofs - a.walls).slice(0, 8), tiles };
if (output) writeFileSync(output, JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify({ ...result, tiles: undefined }, null, 1));
