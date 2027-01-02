// 정본: [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 여의도 샛강의 실제 조각으로 먼 땅의 길 그림을 만들어, 수면과 주차장이 측량 외곽선 그대로 담기는지 본다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { areaIndex } from './mapped/area-index.js';
import { paintedTile } from './mapped/load-tiles.js';
import { levelsOf } from './world-real/plan-levels.js';
import { drawRoadMarks, packRoads, roadLength } from './world-real/plan-roads.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
const read = (id, layer) => {
  const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file)).data;
};
/** 지면을 칠할 때와 같이 이웃의 주차장과 횡단보도까지 더한 조각. */
const scene = id => paintedTile(Object.fromEntries(['surface', 'mobility', 'structures', 'vegetation', 'street', 'edge'].map(layer => [layer, read(id, layer)])));

/** 색 칸을 더해 가며 도형을 화소 가운데에서 채우는 캔버스(evenodd). 선은 이 시험이 보지 않는다. */
class Raster {
  constructor(width, height) { Object.assign(this, { width, height }); }
  getContext() { return this.context ??= this.open(); }
  open() {
    const canvas = this, pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
    let scale = [1, 1, 0, 0], rings = [];
    const colour = style => style.startsWith('#') ? [...style.slice(1)].map(digit => parseInt(digit, 16) * 17) : style.match(/\d+/g).map(Number);
    return { canvas, fillRect() {}, setLineDash() {}, stroke() {}, beginPath() { rings = []; }, closePath() {},
      setTransform(a, _b, _c, d, e, f) { scale = [a, d, e, f]; },
      moveTo(x, z) { rings.push([[x * scale[0] + scale[2], z * scale[1] + scale[3]]]); },
      lineTo(x, z) { rings.at(-1).push([x * scale[0] + scale[2], z * scale[1] + scale[3]]); },
      fill() {
        const add = colour(this.fillStyle);
        for (let y = 0; y < canvas.height; y++) {
          const at = y + .5, cuts = [];
          for (const ring of rings) ring.forEach(([x1, y1], i) => {
            const [x2, y2] = ring[(i + 1) % ring.length];
            if ((y1 > at) !== (y2 > at)) cuts.push(x1 + (at - y1) / (y2 - y1) * (x2 - x1));
          });
          cuts.sort((a, b) => a - b);
          for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil(cuts[k] - .5)); x < canvas.width && x + .5 < cuts[k + 1]; x++)
            for (let c = 0; c < 3; c++) pixels[(y * canvas.width + x) * 4 + c] += add[c];
        }
      },
      getImageData: () => ({ data: pixels.slice() }) };
  }
}

const bounds = [-480, -480, 480, 480], size = 512;
/** 길이 없는 평면도의 모든 단계. */
const bare = () => levelsOf({ data: new Uint8Array(roadLength(size) * 4), width: size });
const parts = texel => ({ water: Math.max(0, (texel & 15) - (texel >> 12)) / 15, lot: Math.min(texel >> 12, texel >> 4 & 15) / 15, red: texel >> 12, alpha: texel & 15 });

const saetgang = ['-19_4', '-18_4', '-18_5', '-17_4'];

test('여의도 샛강 조각의 수면과 주차장은 측량 외곽선 그대로이고, 마른 땅은 어느 단계에서도 물이 되지 않는다', t => {
  const saved = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = Raster;
  t.after(() => { if (saved === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = saved; });
  let waterTexels = 0, lotTexels = 0, waterfront = 0;
  for (const id of saetgang) {
    const data = scene(id), wet = areaIndex(data.surface.water), parked = areaIndex(data.street.parkingLots);
    const texels = packRoads(bare(), drawRoadMarks(data, bounds, size), size);
    let wrong = 0, missedLot = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = bounds[0] + (x + .5) * 960 / size, pz = bounds[1] + (y + .5) * 960 / size, got = parts(texels[y * size + x]);
      const water = Boolean(wet(px, pz)), lot = Boolean(parked(px, pz)) && !water;
      if ((got.water === 1) !== water) wrong++;
      if (lot && got.lot !== 1) missedLot++;
      if (!water) assert.equal(got.water, 0, `${id} ${px} ${pz} 마른 땅`);
      if (water) waterTexels++;
      if (lot) {
        lotTexels++;
        if (wet(px + 40, pz) || wet(px - 40, pz) || wet(px, pz + 40) || wet(px, pz - 40)) waterfront++;
      }
    }
    assert.ok(wrong < size * size * .001, `${id} 수면 ${wrong}`);
    assert.ok(missedLot < 40, `${id} 주차장 ${missedLot}`);
    // 모든 밉 단계: 칠의 알파는 빨강을 넘지 않으므로 알파 − 빨강은 수면에서만 난다.
    for (let width = size / 2, at = size * size, level = 1; width >= 1; at += width * width, width /= 2, level++) {
      const block = 1 << level;
      for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
        const { water } = parts(texels[at + y * width + x]);
        if (water <= 0) continue;
        let under = false;
        for (let dy = 0; dy < block && !under; dy++) for (let dx = 0; dx < block && !under; dx++) under = parts(texels[(y * block + dy) * size + x * block + dx]).water > 0;
        assert.ok(under, `${id} 단계 ${level} ${x} ${y}`);
      }
    }
  }
  assert.ok(waterTexels > 20000, `수면 ${waterTexels}`);
  assert.ok(lotTexels > 1000, `주차장 ${lotTexels}`);
  assert.ok(waterfront > 0, `물가 주차장 ${waterfront}`);
});
