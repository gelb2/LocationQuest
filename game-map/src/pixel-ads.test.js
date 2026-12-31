// 정본: [2D 지도 광고](../../SKY-ADS-CANON.md#2d-지도-광고)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { argosAtlasSize, argosCreative, argosKindOf, argosVariants } from './ads/argos-ci.js';
import { advertisers } from './ads/catalog.js';
import { craft } from './ads/flight.js';
import { argosAdvertiser, groundArt, wholeAspect } from './ads/ground-art.js';
import { readSites } from './ads/sites.js';
import { assignSites } from './pixel-real/ads.js';
import { panel } from './pixel-real/ad-art.js';
import { pawnee } from './ads/pawnee.js';
import { roofGrid, roofHeight } from './pixel-real/ad-roofs.js';
import { adFlight, flightArt, hulls } from './pixel-real/ad-flight.js';

const raw = () => JSON.parse(readFileSync(new URL('../public/ads/seoul-ground-sites.json', import.meta.url), 'utf8'));
const noop = () => {};
const atlas = scale => new Map([['ci', { width: argosAtlasSize * scale }]]);
const sixteen = new Set(argosVariants.keys());

test('서울의 자리 순서·광고주·소재는 3D와 같고 두 크기에서 48면을 모두 그린다', async () => {
  const file = raw(), rows = await assignSites(file, new AbortController().signal, noop), pick = groundArt();
  const places = [...rows.values()].flat(), sites = readSites(file);
  const shown = { screen: new Set(), poster: new Set(), banner: new Set() };
  assert.equal(places.length, sites.length);
  for (const [i, site] of sites.entries()) {
    const { layer, shape, variant } = pick(site), entry = places[i], kind = argosKindOf(wholeAspect(site));
    assert.deepEqual([entry.id, entry.layer, entry.shape, entry.variant, entry.kind], [site.id, layer, shape, variant, kind]);
    if (layer !== argosAdvertiser) continue;
    assert.ok(shown[kind], site.id);
    if (site.share || shown[kind].has(variant)) continue;
    const { x, y, width, height } = argosCreative(kind, variant);
    for (const scale of [1, .5]) {
      const calls = [];
      const ctx = { fillRect: noop, drawImage(image, ...args) { calls.push(args.slice(0, 4).map(n => Math.round(n / scale))); } };
      panel(ctx, atlas(scale), entry, 0, 0, site.size[0] / .3, site.size[1] / .3);
      assert.deepEqual(calls, [[x, y, width, height]], site.id);
    }
    shown[kind].add(variant);
  }
  assert.deepEqual(shown, { screen: sixteen, poster: sixteen, banner: sixteen });
});

test('2D에서 접힌 두 면은 한 그림만 이어 읽고 원본을 기다릴 때 구판은 그리지 않는다', () => {
  const pick = groundArt(), source = 'wrap', tile = '0_0', kind = 'wall-screen', size = [6, 4];
  const pair = [[0, .5], [.5, 1]].map((share, i) => pick({ tile, kind, id: 'w' + i, source, size, share, at: [0, 0, 0] }));
  assert.deepEqual(pair[0], pair[1]);
  const pages = atlas(.5), calls = [];
  pages.set(argosAdvertiser, { width: 576 });
  const ctx = { fillRect: noop, drawImage(image, ...args) { assert.equal(image, pages.get('ci')); calls.push(args.slice(0, 4)); } };
  const art = { layer: argosAdvertiser, kind: 'banner', variant: pair[0].variant };
  for (const share of [[0, .5], [.5, 1]]) panel(ctx, pages, { ...art, share }, 0, 0, 60, 40);
  const { x, y, width, height } = argosCreative('banner', art.variant);
  assert.deepEqual(calls, [x, x + width / 2].map(left => [left / 2, y / 2, width / 4, height / 2]));
  pages.delete('ci');
  panel(ctx, pages, art, 0, 0, 120, 40);
  assert.equal(calls.length, 2);
});

test('도중에 닫으면 다음 조각부터 자리 배정을 멈춘다', async () => {
  const file = raw(), controller = new AbortController();
  const rows = await assignSites(file, controller.signal, () => controller.abort());
  assert.ok(rows.size > 0 && rows.size < Object.keys(file.tiles).length);
});

test('비행선과 견인 현수막은 각자의 아르고스 차례마다 16개 시안을 모두 그린다', () => {
  const pick = flightArt(), seen = { airship: new Set(), banner: new Set() };
  let run = 0;
  for (let i = 0; i < 64; i++) for (const kind of ['transport', 'airship', 'duster']) for (let n = 0; n < craft[kind].runs; n++) {
    const art = pick(kind);
    assert.equal(art.layer, run++ % advertisers.length);
    if (art.layer !== argosAdvertiser) continue;
    const slot = kind === 'airship' ? 'airship' : 'banner', { x, y, width, height } = argosCreative('banner', art.variant);
    panel({ fillRect: noop, drawImage(image, ...source) {
      assert.deepEqual(source.slice(0, 4), [x, y, width, height]);
      seen[slot].add(art.variant);
    } }, atlas(1), art, 0, 0, 60, 20);
  }
  assert.deepEqual(seen, { airship: sixteen, banner: sixteen });
});

test('실제 항로를 따라 견인줄과 비행선이 화면에 든다', () => {
  const sky = adFlight(() => 20), seen = new Set();
  const pages = new Map(advertisers.map((ad, i) => [i, { width: 1152 }]));
  const view = { canvas: { width: 400, height: 240 }, left: -200, top: -120, metres: 1, level: 20, project: (x, z, y) => [x + 200, z - y * .62 + 120] };
  let airship = false;
  const ctx = { save: noop, restore: noop, translate: noop, rotate: noop, fillRect: noop, beginPath: noop, fill: noop, ellipse() { airship = true; },
    moveTo: noop, lineTo: noop, stroke: noop, drawImage(image, sx, sy, sw, sh, x, y, w, h) {
      if (x >= 0 && x + w < 400 && y >= 0 && y + h < 240) seen.add(airship ? 'airship' : 'banner');
    } };
  for (let now = 0; now < 240000 && seen.size < 2; now += 100) {
    airship = false;
    sky(ctx, view, pages, now);
  }
  assert.deepEqual(seen, new Set(['airship', 'banner']));
});

test('2D 비행선과 견인기 치수는 공용 비행 모형과 같다', () => {
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { models } = JSON.parse(bytes.toString('utf8', 4, 4 + bytes.readUInt32LE()));
  for (const name of ['transport', 'airship']) {
    const [x, y, z, right, , end] = models[name].lods[0].bounds;
    assert.deepEqual(hulls[name], { below: -y, halfWidth: Math.max(-x, right), nose: -z, tail: end });
  }
  assert.deepEqual(hulls.duster, { below: pawnee.height, halfWidth: pawnee.span / 2, nose: -pawnee.nose, tail: pawnee.tail });
});

test('하늘 광고가 지붕을 넘도록 조각의 이동량과 칸에서 가장 높은 건물을 반영한다', () => {
  const buildings = [16, 33].map(heightM => ({ heightM, baseY: 100, ring: [[5, 1], [7, 1], [7, 13], [5, 13]] }));
  const grid = roofGrid({ data: { structures: { buildings } }, shift: [-1000, 3000] }, { size: 960 });
  assert.equal(roofHeight(grid, -994, 3012), 133);
  assert.equal(roofHeight(grid, -980, 3012), -Infinity);
  assert.equal(roofHeight(undefined, 0, 0), -Infinity);
});

test('건물이 없는 강에서도 비행 높이를 수면에서 잰다', () => {
  const water = [{ ring: [[0, 0], [12, 0], [12, 12], [0, 12], [0, 0]], holes: [] }];
  const grid = roofGrid({ data: { surface: { water } }, shift: [0, 0], world: { waterAt: () => 37 } }, { size: 960 });
  assert.equal(roofHeight(grid, 6, 6, 'levels'), 37);
  assert.equal(roofHeight(grid, 18, 6, 'levels'), -Infinity);
});
