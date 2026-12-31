// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// node measure.mjs 이전판폴더 새판폴더 [차례] [동네] [부순집] [--check]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { comparison, evidence } from './versions.mjs';
import { remaining, nextFits } from './folders.mjs';
import { serveSide } from './serve.mjs';

const { values, positionals, tokens } = parseArgs({
  allowPositionals: true, tokens: true,
  options: {
    check: { type: 'boolean' }, help: { type: 'boolean' },
    versions: { type: 'string' }, production: { type: 'string' }, candidate: { type: 'string' },
  },
});
if (values.help) {
  console.log('node measure.mjs 이전판폴더 새판폴더 [차례 1~6] [을지로|강남|홍대] [0|20|40|100|128] [--check]');
  console.log('별도 판본을 비교할 때는 --versions=빌드확인.json --production=운영커밋 --candidate=후보커밋을 함께 붙이세요.');
  console.log('빌드확인.json의 a(운영)와 b(후보)에 각각 commit 40자와 assets 64자를 적습니다. --check는 기록을 쓰지 않습니다.');
  process.exit(0);
}
const options = tokens.filter(t => t.kind === 'option').map(t => t.name);
assert.equal(new Set(options).size, options.length, '같은 선택 사항을 두 번 지정했습니다.');
const [old, next, turn = '1', place = '을지로', count = '40'] = positionals;
assert.ok(old && next && positionals.length <= 5, '두 빌드 경로가 필요합니다. --help로 인자를 확인하세요.');
const run = Number(turn), n = Number(count);
assert.ok(Number.isInteger(run) && run >= 1 && run <= 6);
assert.ok([0, 20, 40, 100, 128].includes(n));
assert.ok(['을지로', '강남', '홍대'].includes(place));
const pair = comparison([old, next], values), { builds } = pair;
const key = builds.a.assets.slice(0, 12) + '-' + builds.b.assets.slice(0, 12);
const output = resolve(process.env.RESULTS || resolve(import.meta.dirname, '../../.local-data/ruins-measure'), key);
const check = values.check === true;
console.log('결과', output);
for (const [side, { dir, files, audio }] of Object.entries(builds)) console.log(side, dir, '전투 입력', files, '소리', audio);
evidence(output, pair, check);

// browser.mjs는 불러올 때 결과 폴더를 만든다. --check는 서버로 파일만 확인한다.
process.env.RESULTS = output;
const { runChrome, read, save } = check ? {} : await import('./browser.mjs');
const { record, driveName } = check ? {} : await import('./drive.mjs');
const { timers } = check ? {} : await import('./timers.mjs');
const { compare, report } = check ? {} : await import('./compare.mjs');

async function verify(base) {
  for (const path of ['/game-map/index.html', '/game-map/battle-prefetch.json', '/game-mode/audio/sounds.json',
    '/game-map/cities/seoul/tiles/index.json', '/game-map/cities/seoul/buildings/current.json', '/api/map/argos-copy']) {
    const r = await fetch(base + path, { signal: AbortSignal.timeout(5000) });
    assert.ok(r.ok && (await r.arrayBuffer()).byteLength > 0, path);
  }
}
async function measure(side, origin, name) {
  let data;
  await runChrome(origin, name, true, async (page, version) => {
    await timers(page);
    data = await record(page, version, { origin, run, place, side, n, compare: true });
  });
  return data;
}
const elapsed = () => Math.ceil(performance.now() / 1000);
const alarm = setTimeout(() => {
  console.error('245초를 넘겨 종료합니다. 같은 명령으로 완료한 판 다음부터 잽니다.');
  setTimeout(() => process.exit(124), 27000).unref();
  if (!process.emit('SIGALRM')) process.exit(124);
}, remaining(performance.now()));
try {
  let first = 0;
  for (const side of ['a', 'b']) {
    const name = !check && driveName(place, run, side, n);
    if (!check && read(name)) {
      const prior = read(name);
      assert.deepEqual(read(name + '-chrome').left, []);
      report(prior);
      continue;
    }
    if (!check && first && !nextFits(elapsed(), first)) {
      console.log('이전 판 저장 완료. 다음 GPU 차례에 같은 명령을 다시 실행하면 새 판만 잽니다.');
      process.exitCode = 75;
      break;
    }
    const server = await serveSide(side, builds[side].dir);
    try {
      const origin = 'http://127.0.0.1:' + server.port;
      await verify(origin);
      if (check) continue;
      const data = await measure(side, origin, name);
      report(data);
      save(name, data);
    } finally { await server.close(); }
    if (side === 'a') first = elapsed();
  }
  if (check) console.log('두 폴더 확인. 브라우저와 기기를 열지 않았습니다.');
  else if (!process.exitCode) compare(place, n, run);
} finally {
  clearTimeout(alarm);
  console.log('소요', elapsed(), '초, 최대 메모리', process.resourceUsage().maxRSS, 'KiB (Node)');
}
