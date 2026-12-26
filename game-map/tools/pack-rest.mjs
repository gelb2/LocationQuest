// 정본: [클라우드플레어 워커](../../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// pack-flight.mjs 가 담지 않은 조각도 조각마다 묶음 하나로 rest/ 에 잇고, 모든 조각의 묶음 이름을 tiles/bundles.json 에 적는다.
// 배포본은 조각 파일을 하나씩 싣지 않는다(cloudflare/keep.mjs). pack-flight.mjs 뒤에 돌린다.
//   node game-map/tools/pack-rest.mjs <빌드한 cities/seoul 폴더>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack, tileFiles } from './pack-flight.mjs';

export function packRest(root) {
  const index = JSON.parse(readFileSync(join(root, 'tiles/index.json'))), list = join(root, 'buildings/current.json');
  const buildings = existsSync(list) ? JSON.parse(readFileSync(list)) : undefined;
  const launch = [index.flight, index.starts, index.wide].flatMap(group => group?.packs ?? []), held = new Set(launch.flatMap(({ tiles }) => tiles));
  const rest = pack(root, 'rest', Object.keys(index.tiles).filter(id => !held.has(id)), id => tileFiles(root, index, buildings, id));
  const tiles = Object.fromEntries([...launch, ...rest].flatMap(({ file, tiles }) => tiles.map(id => [id, file])));
  writeFileSync(join(root, 'tiles/bundles.json'), JSON.stringify({ v: 1, tiles }));
  return rest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rest = packRest(process.argv[2]);
  console.log(`rest 묶음 ${rest.length}개`, (rest.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toFixed(1) + 'MB');
}
