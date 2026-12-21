import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const execute = promisify(execFile);
const script = fileURLToPath(new URL('./mapuse/pr-check.sh', import.meta.url));
const read = file => readFileSync(file, 'utf8');

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'lq-check-unit-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = file => join(root, file);
  for (const dir of ['temp space', 'external', 'node_modules', 'bin', 'shape']) mkdirSync(path(dir));
  for (const dir of ['external', 'node_modules']) writeFileSync(path(dir + '/keep'), 'original');
  const env = {
    HOME: root, TMPDIR: path('temp space'), BASE: path('external'), LOG: path('runs'),
    PATH: path('bin') + ':/usr/bin:/bin', LQ_FACTORY_CACHE: path('cache'),
  };
  async function run(command, args, mode = '') {
    try {
      const job = execute(command, args, { cwd: root, env: { ...env, MODE: mode }, timeout: 10000 });
      if (mode === 'cancel') {
        // 검사 대상이 임시 출력에 쓰기 시작한 다음, 이 시험이 띄운 검사만 취소한다.
        job.child.stderr.once('data', () => {
          job.child.kill('SIGTERM');
          job.child.stdin.end();
        });
      }
      return { code: 0, ...await job };
    } catch (error) {
      return error;
    }
  }
  function checkClean() {
    for (const dir of ['external', 'node_modules']) assert.equal(read(path(dir + '/keep')), 'original');
    assert.deepEqual(readdirSync(env.TMPDIR), []);
  }
  function distinctRuns(count) {
    const paths = read(env.LOG).trim().split('\n');
    assert.equal(paths.length, count);
    assert.equal(new Set(paths).size, count);
    for (const dir of paths) assert.ok(dir.startsWith(env.TMPDIR + '/') && !existsSync(dir));
  }
  return { run, path, checkClean, distinctRuns };
}

function mapCheck(t) {
  const f = fixture(t);
  const stub = (name, body) => writeFileSync(f.path('bin/' + name), '#!/bin/bash\nset -e\n' + body + '\n', { mode: 0o755 });
  // 유효한 묶음을 다 보낸 뒤 git만 실패해도 검사 전체가 실패해야 한다.
  writeFileSync(f.path('entry'), 'data');
  stub('git', 'tar -cf - entry\nif [[ $MODE == archive ]]; then exit 17; fi');
  stub('npm', [
    'if [[ $PWD != "$HOME" ]]; then',
    '  [[ -L node_modules && -f entry ]] || exit 19',
    '  echo "$PWD" >> "$LOG"',
    '  if [[ $MODE == build ]]; then exit 23; fi',
    'fi',
  ].join('\n'));
  stub('node', 'if [[ $MODE == capture ]]; then exit 31; fi\nif [[ $MODE == cancel ]]; then echo ready >&2; read -r -t 2 _ || :; fi');
  return { ...f, check: (out, mode) => f.run('/bin/bash', [script, out], mode) };
}

test('지도 검사 두 개가 외부 BASE와 의존성을 보존하고 서로 다른 사본만 정리한다', async t => {
  const f = mapCheck(t);
  const results = await Promise.all(['run a', 'run b'].map(out => f.check(out)));
  for (const r of results) assert.equal(r.code, 0, r.stderr);
  for (const out of ['run a', 'run b']) assert.ok(existsSync(f.path(out + '.base-build.log')));
  f.distinctRuns(2);
  f.checkClean();
});

test('원본 묶기·빌드·촬영이 실패하거나 검사를 취소하면 해당 코드를 유지하고 사본만 지운다', async t => {
  const f = mapCheck(t);
  for (const [mode, code] of [['archive', 17], ['build', 23], ['capture', 31], ['cancel', 143]]) {
    const result = await f.check(mode, mode);
    assert.equal(result.code, code, result.stderr);
    f.checkClean();
  }
});

function shapeCheck(t) {
  const f = fixture(t);
  for (const file of ['verify.mjs', 'io.mjs']) copyFileSync(new URL('./shape/' + file, import.meta.url), f.path(file));
  writeFileSync(f.path('shared.mjs'), 'export const canonicalJson = JSON.stringify, checkSettings = () => ({ok: true}), facadePreset = () => ({});');
  writeFileSync(f.path('landmarks.mjs'), 'export const loadLandmarkKeys = () => ({keys: new Set()});');
  writeFileSync(f.path('paths.mjs'), 'export const OUT = "./shape", factsFile = () => "facts.json", hasFacts = () => false, zoneTiles = () => ["0_0"];');
  writeFileSync(f.path('decide.mjs'), 'export const readFacts = () => ({});');
  writeFileSync(f.path('facts.json'), JSON.stringify({ buildings: { a: {} } }));
  writeFileSync(f.path('shape/0_0.json.gz'), gzipSync(JSON.stringify({ buildings: { a: { facade: { preset: 'plain' } } } })));
  writeFileSync(f.path('shape/0_0.why.json.gz'), gzipSync(JSON.stringify({ a: { facade: '1/direct' } })));
  writeFileSync(f.path('index.mjs'), [
    'import { appendFileSync, copyFileSync, writeFileSync } from "node:fs";',
    'import { dirname, join } from "node:path";',
    'import { gzipSync } from "node:zlib";',
    'const out = process.argv[process.argv.indexOf("--out") + 1];',
    'const { TMPDIR, LOG, MODE } = process.env;',
    'if (dirname(out) !== TMPDIR) process.exit(99);',
    'appendFileSync(LOG, out + "\\n");',
    'copyFileSync("shape/0_0.json.gz", join(out, "0_0.json.gz"));',
    'const why = join(out, "0_0.why.json.gz");',
    'if (MODE !== "missing") copyFileSync("shape/0_0.why.json.gz", why);',
    'if (MODE === "wrong") writeFileSync(why, gzipSync("{}"));',
    'if (MODE === "corrupt") writeFileSync(why, "bad");',
    'if (MODE === "failed") process.exit(3);',
    'if (MODE === "signal") process.kill(process.pid, "SIGTERM");',
    'if (MODE === "cancel") { console.error("ready"); setTimeout(() => process.exit(97), 2000); }',
  ].join('\n'));
  const baseline = f.path('shape/baseline-test.json');
  const seed = JSON.stringify({ buildings: 1, rules: { 1: 1 }, preset: { plain: 100 }, hanokShare: null, searching: 0, original: true });
  async function check(mode, accept = false) {
    const result = await f.run(process.execPath, ['verify.mjs', '--zone', 'test', '--rerun', ...(accept ? ['--accept'] : [])], mode);
    assert.ok(result.stdout, result.stderr);
    return { code: result.code, report: JSON.parse(result.stdout) };
  }
  return { ...f, check, baseline, seed };
}

test('외벽 재검사 두 개가 독립된 폴더에서 설정과 근거 해시를 모두 확인한다', async t => {
  const f = shapeCheck(t);
  writeFileSync(f.baseline, f.seed);
  for (const { code, report } of await Promise.all([f.check(), f.check()])) {
    assert.equal(code, 0);
    assert.equal(report.rerunExit, 0);
    assert.equal(report.rerunSame, true);
  }
  assert.equal(read(f.baseline), f.seed);
  f.distinctRuns(2);
  f.checkClean();
});

test('결과가 같아도 명령이 실패하거나 끊기면 통과하지 않고 기준을 보존한다', async t => {
  const f = shapeCheck(t);
  const first = await f.check('failed');
  assert.equal(first.report.rerunExit, 3);
  assert.equal(first.code, 1);
  assert.ok(!existsSync(f.baseline));
  writeFileSync(f.baseline, f.seed);
  for (const mode of ['failed', 'signal', 'cancel', 'missing', 'wrong', 'corrupt']) {
    const { code, report } = await f.check(mode, true);
    assert.equal(code, 1, mode);
    assert.equal(report.rerunSame, false, mode);
    if (mode === 'signal' || mode === 'cancel') {
      assert.equal(report.rerunSignal, 'SIGTERM');
      assert.equal(report.rerunExit, null);
    }
    if (mode === 'corrupt') assert.ok(report.rerunError);
    assert.equal(read(f.baseline), f.seed);
    f.checkClean();
  }
  assert.equal((await f.check('', true)).code, 0);
  assert.notEqual(read(f.baseline), f.seed);
  f.distinctRuns(8);
  f.checkClean();
});
