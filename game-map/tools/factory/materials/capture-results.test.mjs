import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const execute = promisify(execFile);
const read = file => readFileSync(file, 'utf8');
const tools = 'game-map/tools/factory/materials/';
const keep = 'cache/seoul/factory/materials/before-after/';

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'lq-materials-unit-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  for (const dir of [tools, 'bin', 'node_modules/.bin', 'temp space', 'output/street', 'public/game-map']) mkdirSync(path(dir), { recursive: true });
  const env = { HOME: root, PATH: path('bin') + ':/usr/bin:/bin', TMPDIR: path('temp space'), FACTORY_CACHE: path('cache') };
  async function run(command, args, extra) {
    try {
      return { code: 0, ...await execute(command, args, { cwd: root, env: { ...env, ...extra }, timeout: 10000 }) };
    } catch (error) {
      return error;
    }
  }
  return { path, run };
}

// 실제 지도·브라우저를 열지 않는다. 작은 묶음에 기준 커밋 이름을 넣고, 가짜 촬영기는 어떤 빌드에서 읽었는지 기록한다.
function beforeAfter(t) {
  const { path, run } = fixture(t);
  copyFileSync(new URL('./map-before-after.sh', import.meta.url), path(tools + 'map-before-after.sh'));
  const stub = (file, lines) => writeFileSync(path(file), '#!/bin/bash\nset -eu\n' + lines.join('\n'), { mode: 0o755 });
  writeFileSync(path('public/game-map/keep'), 'original');
  writeFileSync(path('output/stale.png'), 'stale');
  writeFileSync(path('game-map/entry'), 'working');
  stub('bin/git', [
    'shift 2',
    'if [[ $1 == rev-parse ]]; then',
    '  if [[ $MODE == changed && -f "$HOME/revised-$MODE" ]]; then echo changed; else echo "$FAKE_REV"; fi',
    '  exit 0',
    'fi',
    '[[ $1 == archive && $2 == "$FAKE_REV" && $* == *"game-mode/src"* && $* == *"src/shared/server/map-entry.mjs"* ]] || exit 2',
    'mkdir -p "$HOME/$FAKE_REV/game-map"',
    'echo "$FAKE_REV" > "$HOME/$FAKE_REV/game-map/entry"',
    'tar -cf - -C "$HOME/$FAKE_REV" game-map',
    'touch "$HOME/revised-$MODE"',
    'if [[ $MODE == archive ]]; then exit 21; fi',
  ]);
  stub('node_modules/.bin/vite', [
    '[[ $4 == --outDir && $5 == "$TMPDIR/"* ]] || exit 4',
    'mkdir -p "$5"',
    'cp entry "$5/index.html"',
    'echo "$5" >> "$HOME/paths"',
  ]);
  stub('bin/node', [
    'out=$2; served=$3; shift 3; suffix=""',
    'if [[ $* == *"--time=dusk"* ]]; then suffix="-dusk"; fi',
    'for target in "$@"; do',
    '  [[ $target == --time=* ]] && continue',
    '  if [[ $MODE == omit && -n $suffix ]]; then continue; fi',
    '  cp "$served/game-map/index.html" "$out/${target%%=*}$suffix.png"',
    'done',
    'if [[ $MODE == failure ]]; then exit 22; fi',
  ]);
  const check = (FAKE_REV, MODE = '') => run('/bin/bash', [tools + 'map-before-after.sh', 'output'], { FAKE_REV, MODE });
  function preserved(revision) {
    for (const dir of ['output/', keep]) {
      assert.equal(read(path(dir + 'before-head.txt')).trim(), revision);
      assert.equal(read(path(dir + 'before/안국동사거리-dusk.png')).trim(), revision);
      assert.equal(read(path(dir + 'after/안국동사거리.png')), 'working');
      for (const phase of ['before', 'after']) assert.equal(readdirSync(path(dir + phase)).length, 12);
    }
    assert.deepEqual(readdirSync(path('temp space')), []);
    assert.equal(read(path('public/game-map/keep')), 'original');
    assert.equal(read(path('output/stale.png')), 'stale');
    assert.ok(!existsSync(path(keep + 'stale.png')));
  }
  return { path, check, preserved };
}

test('기준 커밋마다 새 사본을 쓰고 직전 실행의 그림과 공용 빌드를 복사하지 않는다', async t => {
  const f = beforeAfter(t);
  for (const rev of ['first', 'second']) {
    const r = await f.check(rev);
    assert.equal(r.code, 0, r.stderr);
    f.preserved(rev);
  }
  assert.equal(new Set(read(f.path('paths')).trim().split('\n')).size, 4);
});

test('묶음·촬영 실패, 파일 누락, 검사 도중 HEAD 변경 시 기존 증거를 유지한다', async t => {
  const f = beforeAfter(t);
  assert.equal((await f.check('first')).code, 0);
  for (const [mode, code] of [['archive', 21], ['failure', 22], ['omit', 1], ['changed', 1]]) {
    const r = await f.check('second', mode);
    assert.equal(r.code, code, mode);
    if (mode === 'changed') assert.match(r.stderr, /HEAD/);
    f.preserved('first');
  }
});

function sheets(t) {
  const { path, run } = fixture(t);
  copyFileSync(new URL('./sheets.mjs', import.meta.url), path(tools + 'sheets.mjs'));
  writeFileSync(path(tools + '../zone-tiles.mjs'), 'export const zoneTileIds = () => ["0_0"];');
  const shape = 'cache/seoul/factory/shape/';
  mkdirSync(path(shape), { recursive: true });
  const facade = { preset: 'brick', levels: [{ preset: 'panel' }] };
  writeFileSync(path(shape + '0_0.json.gz'), gzipSync(JSON.stringify({ buildings: { x: { facade } } })));
  writeFileSync(path('output/street/array-G-far-night.png'), 'old');
  writeFileSync(path(tools + 'street-render.mjs'), [
    'import { mkdirSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    'const [out, mode, keys, times] = process.argv.slice(2), fail = process.env.MODE;',
    'mkdirSync(out, { recursive: true });',
    'const picture = name => writeFileSync(join(out, name + ".png"), name);',
    'picture("unrelated");',
    'if (mode === "T6" || mode === "T7") {',
    '  const six = mode === "T6";',
    '  for (const key of keys.split(",")) {',
    '    for (const side of six ? ["left", "right"] : ["array", "legacy"]) {',
    '      if (fail !== "noPair" || six || side === "array") picture([mode.toLowerCase(), key, side].join("-"));',
    '    }',
    '    const bad = fail === "quality" && six && key === "brick";',
    '    console.log(mode, fail === "duplicate" ? "panel" : key, six ? "줄눈 9" : "비 0.87", bad ? "실패" : "통과");',
    '    if (bad) process.exitCode = 1;',
    '  }',
    '  if (fail === mode) process.exitCode = 1;',
    '} else {',
    '  for (const b of mode.split(",")) for (const v of keys.split(",")) for (const time of times.split(",")) {',
    '    const name = ["array", b, v, time].join("-");',
    '    if (fail !== "missing" || name !== "array-G-far-night") picture(name);',
    '  }',
    '  if (fail === "street") process.exitCode = 1;',
    '  if (fail === "signal") process.kill(process.pid, "SIGTERM");',
    '}',
  ].join('\n'));
  const check = async (MODE, zone = 'here') => {
    const r = await run(process.execPath, [tools + 'sheets.mjs', '--zone', zone, '--out', 'output', '--run', MODE], { MODE });
    const text = read(path('output/' + zone + '.json'));
    assert.equal(text, read(path('cache/seoul/factory/run/sheets/' + zone + '.json')));
    assert.equal(read(path('output/street/array-G-far-night.png')), 'old');
    const report = JSON.parse(text);
    assert.equal(report.run, MODE);
    return { ...r, report };
  };
  return { path, check };
}

test('동시 시트의 필수 그림만 세고, 완전한 기준 미달 측정은 항목 실패로 기록한다', async t => {
  const f = sheets(t);
  const [ok, quality] = await Promise.all([f.check('ok'), f.check('quality', 'there')]);
  for (const r of [ok, quality]) {
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.report.images.length, 26);
    assert.equal(r.report.checks.T7.ok, true);
    assert.equal(r.report.checks.T8.ok, null);
    for (const { file } of r.report.images) assert.ok(existsSync(file) && !file.includes('unrelated'));
  }
  assert.equal(ok.report.checks.T6.ok, true);
  assert.equal(quality.report.checks.T6.ok, false);
  assert.equal(new Set([...ok.report.images, ...quality.report.images].map(i => i.file)).size, 52);
});

test('촬영 종료 오류, 신호, 측정 중복, 그림 누락은 이전 그림과 통과 판정으로 채우지 않는다', async t => {
  const f = sheets(t);
  const previous = await f.check('ok');
  assert.equal(previous.code, 0);
  const originals = readdirSync(f.path('output'));
  for (const mode of ['T6', 'T7', 'street', 'signal', 'duplicate', 'missing', 'noPair', 'bad-input']) {
    if (mode === 'bad-input') writeFileSync(f.path('cache/seoul/factory/shape/0_0.json.gz'), 'corrupt');
    const { code, report } = await f.check(mode);
    assert.equal(code, 1, mode);
    assert.ok(report.error, mode);
    assert.equal(report.checks.T6.ok, null);
    assert.deepEqual(report.images, []);
    assert.deepEqual(readdirSync(f.path('output')), originals);
    for (const { file } of previous.report.images) assert.ok(existsSync(file));
  }
});
