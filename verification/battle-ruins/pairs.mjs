// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// RESULTS=.local-data/photos node verification/battle-ruins/pairs.mjs 을지로-외벽-summer 강남-필로티-summer
// 원본 두 장을 자르지 않는다. 왼쪽이 변경 전, 오른쪽이 변경 후다.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { output, read, spots } from './browser.mjs';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import index from '../../game-map/public/cities/seoul/tiles/index.json' with { type: 'json' };

sharp.concurrency(1);
sharp.cache(false);
const result = join(output, 'pairs'), small = join(output, 'views');
for (const path of [result, small]) mkdirSync(path, { recursive: true });
const rows = [], evidence = [];

function gps(place, picked) {
  const [region, start] = spots[place], frame = tileFrame(index, region);
  return picked.map(({ x, z, key }) => {
    let [lat, lng] = start.split(',').map(Number);
    for (let i = 0; i < 6; i++) {
      const [east, south] = frame.point(lng, lat);
      lng += (x - east) / 88500;
      lat -= (z - south) / 111000;
    }
    const [east, south] = frame.point(lng, lat);
    assert.ok(Math.hypot(x - east, z - south) < .001);
    assert.equal(frame.at(x, z), key.split('|')[0]);
    return { key, lat: +lat.toFixed(7), lng: +lng.toFixed(7) };
  });
}

for (const key of process.argv.slice(2)) {
  const [a, b] = ['a', 'b'].map(side => read(key + '-' + side));
  assert.equal(a.browser, b.browser);
  assert.equal(a.picked.length, 8);
  assert.deepEqual(a.picked, b.picked);
  assert.deepEqual(a.ring, b.ring);
  assert.deepEqual(a.eyes, b.eyes);
  assert.deepEqual(a.stats.canvas, b.stats.canvas);
  assert.equal(a.ruined.n, 8);
  assert.equal(b.ruined.n, 8);
  assert.equal(a.ruined.ground.active, b.ruined.ground.active);
  assert.equal(a.ruined.walls, b.ruined.walls);
  for (const side of [a, b]) assert.deepEqual(read(side.name + '-chrome').left, []);
  const locations = gps(key.split('-')[0], a.picked), shots = [];
  console.log(key, locations[0]);
  for (const [i, s] of a.shots.entries()) {
    const t = b.shots[i], label = s.label, file = key + '-' + label;
    assert.equal(label, t.label);
    if (label !== '직후') {
      assert.deepEqual(s.camera, t.camera);
      assert.deepEqual(s.status, t.status);
    }
    const files = [a, b].map(({ name }) => join(output, name + '-' + label + '.png'));
    const [first, second] = await Promise.all(files.map(path => sharp(path).metadata()));
    const { width, height } = first;
    assert.deepEqual([width, height], [2360, 1640]);
    assert.deepEqual([second.width, second.height], [width, height]);
    const gallery = sharp({ create: { width: width * 2 + 8, height, channels: 3, background: '#233146' } })
      .composite(files.map((input, i) => ({ input, top: 0, left: i * (width + 8) })));
    const path = join(result, file + '.webp');
    await gallery.webp({ quality: 94, effort: 3, smartSubsample: true }).toFile(path);
    await sharp(path).resize({ width: 1770 }).jpeg({ quality: 90 }).toFile(join(small, file + '.jpg'));
    rows.push([file, ...s.camera, ...t.camera, s.calls, t.calls, s.triangles, t.triangles]);
    shots.push({ label, before: s, after: t });
  }
  evidence.push({ key, browser: a.browser, locations, buildings: a.picked, eyes: a.eyes, original: a.stats, changed: b.stats, shots });
}
writeFileSync(join(result, 'camera.json'), JSON.stringify(evidence, null, 2) + '\n');
writeFileSync(join(result, 'photos.tsv'), [['사진', '앞 x', '앞 y', '앞 z', '뒤 x', '뒤 y', '뒤 z', '앞 호출', '뒤 호출', '앞 삼각형', '뒤 삼각형'], ...rows].map(r => r.join('\t')).join('\n') + '\n');
