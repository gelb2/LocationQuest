// node verification/measure-map-size.mjs [game-map/public] [조각 수=404] [건물 수=81896]
// 구역마다 구역·둘레 파일의 원본, gzip 9, br 11 크기를 재고, 크기 = a·km² + b·건물 수로 맞춰 광주시 전체 조각의 크기를 추정한다.
// 정본: [지도 조각 전달](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const [root = 'game-map/public', tiles = 404, buildings = 81896] = process.argv.slice(2);
const MB = bytes => (bytes / 1e6).toFixed(2);
const regions = readdirSync(`${root}/data`).map(id => {
  const manifest = JSON.parse(readFileSync(`${root}/data/${id}/manifest.json`));
  const [x0, z0, x1, z1] = manifest.bounds;
  const region = { id, km2: (x1 - x0) * (z1 - z0) / 1e6, buildings: 0, files: 0, raw: 0, gz: 0, br: 0 };
  for (const folder of [`${root}/data/${id}`, `${root}/rings/${id}`].filter(existsSync)) {
    region.buildings += JSON.parse(readFileSync(`${folder}/manifest.json`)).counts.buildings;
    for (const name of readdirSync(folder).filter(name => name.endsWith('.json'))) {
      const bytes = readFileSync(`${folder}/${name}`);
      region.files++;
      region.raw += bytes.length;
      region.gz += gzipSync(bytes, { level: 9 }).length;
      region.br += brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
    }
  }
  return region;
});

console.log('구역 km² 건물 파일 원본MB gzipMB brMB 원본MB/km²');
for (const r of regions) console.log(r.id, r.km2.toFixed(2), r.buildings, r.files, MB(r.raw), MB(r.gz), MB(r.br), MB(r.raw / r.km2));
const total = key => regions.reduce((sum, r) => sum + r[key], 0);
console.log('합계', total('km2').toFixed(1), total('buildings'), total('files'), MB(total('raw')), MB(total('gz')), MB(total('br')), MB(total('raw') / total('km2')));

// Least squares without an intercept: bytes = a·km² + b·buildings.
for (const key of ['raw', 'gz', 'br']) {
  let s11 = 0, s12 = 0, s22 = 0, t1 = 0, t2 = 0;
  for (const r of regions) {
    s11 += r.km2 ** 2; s12 += r.km2 * r.buildings; s22 += r.buildings ** 2;
    t1 += r.km2 * r[key]; t2 += r.buildings * r[key];
  }
  const det = s11 * s22 - s12 ** 2, a = (t1 * s22 - t2 * s12) / det, b = (s11 * t2 - s12 * t1) / det;
  const worst = Math.max(...regions.map(r => Math.abs(a * r.km2 + b * r.buildings - r[key]) / r[key]));
  console.log(`${key}: 1km²당 ${(a / 1e3).toFixed(0)}KB, 건물당 ${(b / 1e3).toFixed(2)}KB, 구역별 오차 최대 ${(worst * 100).toFixed(0)}%,`,
    `조각 ${tiles}개·건물 ${buildings}채 ${MB(a * tiles + b * buildings)}MB`);
}
