import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { pictures } from './pictures.mjs';
import { inspect } from './scene.mjs';
import { review } from './review.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(readFileSync(file));
const local = file => read(new URL(file, import.meta.url));
const baseline = local('baseline.json');
const city = 'game-map/public/cities/seoul';
const geo = 'game-map/geodata/cities/seoul';
const config = read(geo + '/namsan.json');
const manifest = read(city + '/data/namsan/manifest.json');
assert.deepEqual(config.bbox, manifest.bboxWgs84);
assert.deepEqual(read(geo + '/regions.json').find(r => r.id === 'namsan').bbox, config.bbox);
for (const layer of Object.values(manifest.layers)) {
  const data = readFileSync(city + '/data/namsan/' + layer.file);
  assert.equal(hash(data), layer.sha256, layer.file);
  assert.equal(data.length, layer.bytes);
}
for (const id of baseline.places) assert.ok(pictures.has(id), '남산 장소 삭제 ' + id);
const { observed, footprints, generic, tiles, buildings, stops } = await inspect(pictures);
const missing = Object.keys(generic);
const newlyGeneric = missing.filter(k => !baseline.generic.includes(k));
assert.deepEqual(newlyGeneric, [], '새 공용 현관 ' + newlyGeneric.join(', '));
const stale = [...pictures].filter(([, p]) => baseline.rejectedPictures.includes(p.sha256)).map(([id]) => id);
assert.deepEqual(stale.filter(id => !baseline.generic.includes(id)), [], '교체 전 장소 그림이 다시 들어왔습니다.');
console.log('남산 조각', tiles.length, '공용 현관', missing.length);
assert.ok(['feature', 'release'].includes(process.argv[2]));
{
  const errors = [];
  const pins = local('sources.json');
  for (const [file, expected] of Object.entries(pins)) {
    const sum = createHash('sha256');
    try {
      for await (const bytes of createReadStream(join(process.argv[3] ?? 'game-map/.terrain-cache', file))) sum.update(bytes);
      assert.equal(sum.digest('hex'), expected);
    } catch { errors.push('원자료 누락 또는 변경 ' + file); }
  }
  const bus = spawnSync('python3', ['-B', 'verification/namsan/stops.py', process.argv[3] ?? 'game-map/.terrain-cache'],
    { input: JSON.stringify(stops), stdio: ['pipe', 'inherit', 'inherit'] });
  if (bus.status !== 0) errors.push('정류장 원자료 불일치');
  const gis = spawnSync('python3', ['-B', 'verification/namsan/buildings.py', process.argv[3] ?? 'game-map/.terrain-cache', process.argv[2] === 'release' ? 'all' : process.argv[4] ?? '', ...(process.argv[4] ? ['--report'] : [])],
    { input: JSON.stringify({ buildings, observed, footprints }), stdio: ['pipe', 'inherit', 'inherit'] });
  if (gis.status !== 0) errors.push('브이월드·대장 불일치');
  if (errors.length && process.argv[2] === 'feature') throw Error(errors.join('\n'));
  if (!errors.length) console.log('원자료 해시', Object.keys(pins).length, '건 확인');
  if (process.argv[2] === 'release') {
    const sum = createHash('sha256');
    function add(path) { sum.update(path + '\0' + hash(readFileSync(path)) + '\n'); }
    for (const dir of ['game-map/src', city + '/data/namsan', city + '/rings/namsan', city + '/far',
      ...tiles.map(id => city + '/tiles/' + id)]) {
      for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
        .map(f => join(f.parentPath, f.name)).sort()) add(f);
    }
    for (const f of ['db/places/seoul/namsan.json', 'game-map/geodata/closeups/namsan.json', city + '/tiles/index.json',
      'game-map/tools/pack-seoul-distance.mjs', 'game-map/tools/namsan-park-maps.mjs', 'game-map/vite.config.js', 'game-map/index.html', 'game-map/package.json', 'package-lock.json',
      ...['namsan', 'landmarks/namsan', 'regions', 'sources', 'tiles'].map(k => geo + '/' + k + '.json'),
      ...['place-still.tsx', 'place-stills.ts', 'spot-stills.ts'].map(k => 'src/entities/quest/' + k)]) add(f);
    for (const [id, p] of pictures) sum.update(id + '\0' + p.sha256);
    const digest = sum.update(JSON.stringify(pins)).digest('hex');
    console.log('남산 판본', digest);
    if (stale.length) errors.push('기존 공용 그림 ' + stale.length + '장');
    if (missing.length) errors.push('공용 현관 ' + missing.length + '곳 · ' + Object.values(generic).map(v => v[0]).join(', '));
    const path = 'evidence/namsan-review';
    if (!existsSync(path + '/review.json')) errors.push('실물·2D·3D·장소별 대조 및 성능 기록 누락');
    else {
      const images = new Set();
      try {
        review(read(path + '/review.json'), { digest, pictures,
          landmarks: read('game-map/geodata/closeups/namsan.json').map(x => x.id),
          image(key) {
            assert.match(key, /^[0-9a-f]{64}$/);
            const file = path + '/' + key + '.webp';
            assert.equal(hash(readFileSync(file)), key);
            images.add(file);
            return key;
          } });
        for (const file of images) {
          const meta = await sharp(file).metadata();
          assert.ok(meta.format === 'webp' && meta.width >= 360 && meta.height >= 240, file);
          await sharp(file).stats();
        }
      } catch (error) { errors.push(error.message); }
    }
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
}
