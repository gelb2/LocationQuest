// 정본: [들이받기와 무너짐](../../game-mode/README.md#들이받기와-무너짐)
// 감독이 맥에서 실행한다. node verification/battle-ruins/galaxy.mjs [을지로 강남 홍대]
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { galaxy, inTab } from './phone.mjs';
import { serveSide } from './serve.mjs';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('node verification/battle-ruins/galaxy.mjs [을지로 강남 홍대]\n연결한 갤럭시 Chrome에서 두 판을 여섯 번씩 번갈아 잽니다. --check는 연결 없이 맥의 두 서버만 확인합니다.');
  process.exit(0);
}
process.env.RESULTS ||= '.local-data/galaxy';
const { read, save, output, spots } = await import('./browser.mjs');
const { timers } = await import('./timers.mjs');
const { record, driveName } = await import('./drive.mjs');
const { checkDrive } = await import('./motion.mjs');
const { collect } = await import('./drive-table.mjs');
const places = args.length && !args.includes('--check') ? args : Object.keys(spots);
assert.ok(places.every(place => Object.hasOwn(spots, place)));
const controller = new AbortController();
for (const signal of ['SIGINT', 'SIGHUP', 'SIGTERM']) process.once(signal, () => controller.abort());
console.log('결과 폴더', output);
const sides = ['a', 'b'];
const builds = [];
for (const side of sides) {
  const folder = join(import.meta.dirname, '../../.local-data/dist', side);
  const info = JSON.parse(readFileSync(join(folder, 'build.json')));
  const index = readFileSync(join(folder, 'game-map/battle-prefetch.json'));
  assert.equal(info.side, side);
  assert.equal(info.assets, createHash('sha256').update(index).digest('hex'));
  builds.push(info);
  const server = await serveSide(side);
  try {
    const base = 'http://127.0.0.1:' + server.port;
    for (const path of ['/game-map/index.html', '/game-map/battle-prefetch.json', '/game-mode/audio/sounds.json',
      '/game-map/cities/seoul/tiles/index.json', '/api/map/argos-copy', '/ready-1']) {
      const resp = await fetch(base + path);
      assert.ok(resp.ok && (await resp.arrayBuffer()).byteLength, path);
    }
    console.log(side, '지도·소리·전투 시작 파일 확인');
  } finally { await server.close(); }
}
assert.equal(builds[0].base, builds[1].base);
assert.notEqual(builds[0].assets, builds[1].assets, '비교할 두 빌드가 같음');
if (args.includes('--check')) {
  console.log('갤럭시 연결 없이 종료');
  process.exit(0);
}
const previous = read('빌드');
if (previous) assert.deepEqual(previous, builds, '직전 판의 결과는 다른 폴더에 남기고 RESULTS를 새로 지정하세요');
else save('빌드', builds);
const done = [];
for (const place of places) {
  for (let run = 1; run <= 6; run++) for (const side of sides) for (const n of [40, 128]) {
    controller.signal.throwIfAborted();
    const name = driveName(place, run, side, n);
    if (existsSync(join(output, name + '.json'))) {
      const prior = read(name);
      assert.ok(prior.phone);
      checkDrive(prior.result);
      console.log('기록 유지', name);
      continue;
    }
    console.log('시작', name);
    const server = await serveSide(side);
    try {
      const result = await inTab(galaxy, server.port, async (page, origin) => {
        await timers(page);
        const browser = await page.evaluate(() => navigator.userAgent);
        return record(page, browser, { origin, place, run, side, n, phone: true });
      }, controller.signal);
      save(name, result);
      console.log(name, result.start.gpu, result.start.canvas, result.result.timed ? 'GPU 시간 측정' : 'GPU 시간 미지원');
    } finally { await server.close(); }
  }
  done.push(place);
  collect(done, { phone: true });
}
