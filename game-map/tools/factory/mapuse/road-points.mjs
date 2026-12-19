// 새 구역 조각의 도로면 안쪽 점(EPSG:5186 미터)을 찍을 자리 둘레에서 모아 JSON으로 쓴다. 촬영 자리를 길 위로 정할 때 쓴다.
//   node tools/factory/mapuse/road-points.mjs <구역 이름> <E,N> <반경 m> <출력.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { containsPoint } from '../../../src/mapped/polygon-coverage.js';

const [area, centre, radius, out] = process.argv.slice(2), [ce, cn] = centre.split(',').map(Number), r = Number(radius);
const dir = `${process.env.HOME}/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/run/tiles/${area}/public/tiles/`, index = JSON.parse(readFileSync(dir + 'index.json'));
const points = [];
for (const id of Object.keys(index.tiles)) {
  const [col, row] = id.split('_').map(Number), tileE = index.grid.west + index.grid.size * col + index.grid.size / 2, tileN = index.grid.north - index.grid.size * row - index.grid.size / 2;
  if (Math.hypot(tileE - ce, tileN - cn) > r + 800) continue;
  const layers = Object.fromEntries(tileLayers.map(n => [n, JSON.parse(gunzipSync(readFileSync(`${dir}${id}/${n}-${index.tiles[id].layers[n][0].slice(0, 12)}.json.gz`)))]));
  const data = tileScene(index, id, layers), [ae, as] = data.manifest.anchor;
  for (const surface of data.street.roadSurfaces) {
    if (!surface.ring) continue;
    const [minx, maxx] = [Math.min(...surface.ring.map(p => p[0])), Math.max(...surface.ring.map(p => p[0]))], [minz, maxz] = [Math.min(...surface.ring.map(p => p[1])), Math.max(...surface.ring.map(p => p[1]))];
    for (let x = minx; x <= maxx; x += 6) for (let z = minz; z <= maxz; z += 6) {
      const E = index.grid.west + ae + x, N = index.grid.north - as - z;
      if (Math.hypot(E - ce, N - cn) <= r && containsPoint(surface, [x, z])) points.push([+E.toFixed(1), +N.toFixed(1)]);
    }
  }
}
writeFileSync(out, JSON.stringify(points));
console.log('도로면 점', points.length);
