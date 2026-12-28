// 정본: [아르고스 광고 시안](../../../SKY-ADS-CANON.md#아르고스-광고-시안)
// 지도에서 볼 아르고스 소재별 자리·좌표와 하늘 광고 순서를 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { argosAtlasSize, argosCreative, argosKinds, argosKindOf, argosVariants } from '../../src/ads/argos-ci.js';
import { argosAdvertiser, groundArt } from '../../src/ads/ground-art.js';
import { readSites } from '../../src/ads/sites.js';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const sites = readSites(json('../../public/ads/seoul-ground-sites.json'));
const index = json('../../public/cities/seoul/tiles/index.json');
const assign = groundArt(), examples = new Map();

assert.equal(argosVariants.length, 16);
for (const site of sites) {
  const { layer, variant } = assign(site);
  if (layer !== argosAdvertiser || !argosKindOf(site.kind)) continue;
  const key = `${site.kind}/${variant}`;
  const [lon, lat] = index.tiles[site.tile]?.center ?? [];
  if (!examples.has(key) && lon !== undefined) examples.set(key, {
    id: site.id, source: site.source, lat, lon, at: site.at, view: site.view,
  });
}
for (const kind of ['roof-screen', 'wall-cloth', 'shelter']) {
  for (const [variant] of argosVariants.entries()) assert.ok(examples.has(`${kind}/${variant}`), `${kind} ${variant} 자리가 없습니다`);
}
for (const [variant, art] of argosVariants.entries()) {
  for (const format of argosKinds) {
    const { x, y, width, height } = argosCreative(format, variant);
    assert.ok(x >= 0 && y >= 0 && x + width <= argosAtlasSize && y + height <= argosAtlasSize);
  }
  console.log(JSON.stringify({
    variant, ...art, bannerPass: variant + 1, roof: examples.get(`roof-screen/${variant}`),
    wall: examples.get(`wall-cloth/${variant}`), shelter: examples.get(`shelter/${variant}`),
  }));
}
