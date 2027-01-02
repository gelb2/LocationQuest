// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 평면도의 블러와 겹침. 8×8 표본으로 칠하는 작은 캔버스로 drawStreetPlan 을 돌리고, GPU 처럼 이중선형으로 읽어 .5 에서 자른다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileFetch } from './file-fetch.js';
import { loadMappedScene } from './mapped/load-scene.js';
import { pixelWorld } from './pixel-real/world.js';
import { drawStreetPlan } from './world-real/street-plan.js';

const load = region => loadMappedScene(new URL('../public/data/' + region + '/', import.meta.url).href, { fetcher: fileFetch });
const samples = 8;
class Canvas {
  constructor(width, height) { this.width = width; this.height = height; }
  getContext() { return this.context ??= new Context(this); }
  /** 화소마다 R G B. 검은 바탕에서 시작한다. */
  get pixels() { return this.data ??= new Float64Array(this.width * this.height * 3); }
}
class Context {
  constructor(canvas) { this.canvas = canvas; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.fillStyle = '#000'; this.setTransform(1, 0, 0, 1, 0, 0); this.paths = []; }
  setTransform(a, b, c, d, e, f) { this.m = [a, d, e, f]; }
  beginPath() { this.paths = []; }
  moveTo(x, z) { this.paths.push([this.at(x, z)]); }
  lineTo(x, z) { this.paths.at(-1).push(this.at(x, z)); }
  arc(x, z, r, from, to) { for (let i = 0; i <= 32; i++) this.lineTo(x + r * Math.cos(from + (to - from) * i / 32), z + r * Math.sin(from + (to - from) * i / 32)); }
  at(x, z) { const [a, d, e, f] = this.m; return [x * a + e, z * d + f]; }
  fill() {
    const { width, height, pixels } = this.canvas, hex = this.fillStyle.slice(1), color = [...hex].map(digit => parseInt(digit, 16) / 15), covered = new Uint8Array(width * height);
    for (let row = 0; row < height * samples; row++) {
      const y = (row + .5) / samples, crossings = [];
      for (const path of this.paths) for (let i = 0; i < path.length; i++) {
        const [ax, ay] = path[i], [bx, by] = path[(i + 1) % path.length];
        if (ay > y !== by > y) crossings.push(ax + (bx - ax) * (y - ay) / (by - ay));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const first = Math.max(0, Math.ceil(crossings[i] * samples - .5)), last = Math.min(width * samples - 1, Math.floor(crossings[i + 1] * samples - .5));
        for (let column = first; column <= last; column++) covered[Math.floor(row / samples) * width + Math.floor(column / samples)]++;
      }
    }
    for (let i = 0; i < covered.length; i++) if (covered[i]) {
      const share = covered[i] / samples ** 2 * this.globalAlpha;
      for (let c = 0; c < 3; c++) pixels[i * 3 + c] = this.globalCompositeOperation === 'lighter' ? Math.min(1, pixels[i * 3 + c] + color[c] * share) : pixels[i * 3 + c] * (1 - share) + color[c] * share;
    }
  }
  drawImage(image, x, y) {
    const { width, height, pixels } = this.canvas, source = image.pixels.slice();
    for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
      const u = column - x, v = row - y, left = Math.floor(u), top = Math.floor(v), tu = u - left, tv = v - top, sum = [0, 0, 0];
      let alpha = 0;
      for (const [i, j, share] of [[0, 0, (1 - tu) * (1 - tv)], [1, 0, tu * (1 - tv)], [0, 1, (1 - tu) * tv], [1, 1, tu * tv]]) {
        const p = left + i, q = top + j;
        if (!share || p < 0 || q < 0 || p >= width || q >= height) continue;
        alpha += share;
        for (let c = 0; c < 3; c++) sum[c] += source[(q * width + p) * 3 + c] * share;
      }
      for (let c = 0, at = (row * width + column) * 3; c < 3; c++) {
        const add = sum[c] * this.globalAlpha;
        pixels[at + c] = this.globalCompositeOperation === 'lighter' ? Math.min(1, pixels[at + c] + add) : pixels[at + c] * (1 - alpha * this.globalAlpha) + add;
      }
    }
  }
}
globalThis.OffscreenCanvas = Canvas;

const size = 48, shape = (ring, extra = {}) => ({ ring: [...ring, ring[0]], holes: [], ...extra });
const box = (w, n, e, s, extra) => shape([[w, n], [e, n], [e, s], [w, s]], extra);
const carriage = (w, n, e, s, id) => box(w, n, e, s, { role: 'carriageway', id }), walk = (w, n, e, s) => box(w, n, e, s, { role: 'sidewalk' });
const ribbon = (w, n, e, s, extra) => box(w, n, e, s, { source: 'osm', role: 'residential', ...extra });
/** 1m 가 1텍셀인 조각. 돌려주는 함수는 (x, z) 를 이중선형으로 읽는다. */
function plan({ surfaces = [], roads = [], crosswalks = [], bikePaths = [], trees = [] }) {
  const canvas = drawStreetPlan({ manifest: { bounds: [0, 0, size, size] }, street: { roadSurfaces: surfaces, crosswalks }, mobility: { roads, bikePaths }, vegetation: { trees } }, size);
  const { pixels } = canvas, texel = (i, j, c) => pixels[(Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))) * 3 + c];
  return Object.assign((x, z, c = 0) => {
    const i = Math.floor(x - .5), j = Math.floor(z - .5), u = x - .5 - i, v = z - .5 - j;
    return (texel(i, j, c) * (1 - u) + texel(i + 1, j, c) * u) * (1 - v) + (texel(i, j + 1, c) * (1 - u) + texel(i + 1, j + 1, c) * u) * v;
  }, { texel });
}
/** 길 안(`from` 쪽)에서 밖으로 나가며 .5 아래로 내려가는 거리. */
function reach(read, [x, z], [dx, dz], from, to) {
  for (let t = from; t <= to; t += .01) if (read(x + dx * t, z + dz * t) < .5) return t;
  return to;
}

test('폭 1.6텍셀 길은 어느 각도에서도 끊기지 않는다', () => {
  for (const degrees of [0, 10, 27, 45]) for (const shift of [0, .25, .5, .75]) {
    const angle = degrees * Math.PI / 180, dx = Math.cos(angle), dz = Math.sin(angle), at = (along, across) => [24 + shift + dx * along - dz * across, 24 + shift + dz * along + dx * across];
    const read = plan({ surfaces: [{ ...shape([at(-16, -.8), at(16, -.8), at(16, .8), at(-16, .8)]), role: 'carriageway' }] });
    for (let along = -14; along <= 14; along += .1) assert.ok(read(...at(along, 0)) > .5, `${degrees}° ${shift} ${along.toFixed(1)}: ${read(...at(along, 0)).toFixed(2)}`);
  }
});

test('90° 모서리 깎임은 .8텍셀, 비스듬한 직선의 물결은 .1텍셀을 넘지 않는다', () => {
  for (const shift of [0, .25, .5, .75]) {
    const corner = 30 + shift, read = plan({ surfaces: [carriage(8, 8, corner, corner)] }), diagonal = Math.SQRT1_2;
    const cut = -reach(read, [corner, corner], [diagonal, diagonal], -3, 1);
    assert.ok(cut > 0 && cut <= .8, `${shift}: ${cut.toFixed(2)}`);
  }
  for (const degrees of [10, 27, 45]) {
    const angle = degrees * Math.PI / 180, dx = Math.cos(angle), dz = Math.sin(angle), at = (along, across) => [24 + dx * along - dz * across, 24 + dz * along + dx * across];
    const read = plan({ surfaces: [{ ...shape([at(-18, -6), at(18, -6), at(18, 0), at(-18, 0)]), role: 'carriageway' }] }), edge = [];
    for (let along = -12; along <= 12; along += .13) edge.push(reach(read, at(along, 0), [-dz, dx], -2, 2));
    const wave = (Math.max(...edge) - Math.min(...edge)) / 2;
    assert.ok(wave <= .1, `${degrees}°: ${wave.toFixed(3)}`);
  }
});

test('미등록 리본은 측량이 비운 곳에만 칠한다', () => {
  const read = plan({ surfaces: [walk(16, 4, 32, 44)], roads: [ribbon(2, 22, 46, 28)] });
  assert.ok(read(24, 25) < .1 && read(24, 25, 1) > .9, `보도 위 ${read(24, 25)}, ${read(24, 25, 1)}`);
  assert.ok(read(8, 25) > .9 && read(40, 25) > .9);
  // 맞닿은 자리는 이어진다.
  assert.ok(read(16, 25) + read(16, 25, 1) > .9);
  const footway = plan({ surfaces: [carriage(16, 4, 32, 44)], roads: [ribbon(2, 22, 46, 28, { role: 'footway' })], bikePaths: [box(2, 34, 46, 38)] });
  assert.ok(footway(24, 25, 1) < .1 && footway(24, 25) > .9 && footway(8, 25, 1) > .9);
  const cycle = plan({ roads: [ribbon(2, 22, 46, 28, { role: 'cycleway' })], crosswalks: [box(16, 20, 32, 30)] });
  assert.ok(cycle(24, 25, 2) < .1 && cycle(24, 25) > .9 && cycle(8, 25, 2) > .9);
});

test('맞닿은 측량 도형은 이어지고, 추가 포장은 남으며, 나무 구멍과 블록 길은 그대로다', () => {
  const seam = plan({ surfaces: [carriage(4, 4, 20.5, 40), carriage(20.5, 4, 40, 40)] });
  assert.ok(seam(20.5, 20) > .9);
  const filled = plan({ surfaces: [carriage(4, 4, 20.5, 40, 'street_objects/ngii-fill/1')], roads: [ribbon(20.5, 4, 40, 40)], trees: [{ source: 'street_trees', point: [10, 10] }] });
  assert.ok(filled(20.5, 20) > .9 && filled(12, 30) > .9);
  // 구멍(지름 1.7m)은 이 텍셀(1m)에서 한 칸 남짓이라 값이 다 비지는 않는다.
  assert.ok(filled(10, 10) < filled(12, 30) - .25, `나무 구멍 ${filled(10, 10)}`);
  const block = plan({ surfaces: [carriage(4, 4, 40, 40)], roads: [ribbon(10, 16, 34, 24, { block: true })] });
  assert.ok(block(20, 20, 1) > .9 && block(20, 20) < .1);
});

test('모두 차도인 조각은 바깥 줄의 텍셀도 어두워지지 않는다', () => {
  const read = plan({ surfaces: [carriage(-4, -4, size + 4, size + 4)] });
  for (let i = 0; i < size; i++) for (const value of [read.texel(i, 0, 0), read.texel(i, size - 1, 0), read.texel(0, i, 0), read.texel(size - 1, i, 0)]) assert.equal(Math.round(value * 255), 255);
});

test('2D 지도도 리본을 먼저, 측량한 차도와 보도를 나중에 칠한다', async () => {
  const kinds = pixelWorld(await load('gyeongan')).plan([-1e6, -1e6, 1e6, 1e6]), ranks = new Map(kinds.map(({ kind, rank }) => [kind, rank]));
  assert.ok(ranks.has('lane') && ranks.has('road') && ranks.has('walk'));
  for (const name of ['lane', 'trail', 'bike']) if (ranks.has(name)) assert.ok(ranks.get(name) < ranks.get('road') && ranks.get(name) < ranks.get('walk'), name);
});
