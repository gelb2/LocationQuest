// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { callers, door, outputs, sources, strayLab, tainted } from './cheat-free.mjs';
import { arsenalSheet } from './arsenal-sheet.mjs';

const map = fileURLToPath(new URL('../../game-map/', import.meta.url)), repo = fileURLToPath(new URL('../../', import.meta.url));
// 지도 자료 없이 스크립트와 화면만 묶는다. closeBundle 은 자료를 넣는 단계라 뺀다.
const bundle = `
import { build, loadConfigFromFile } from 'vite';
const [, , root, outDir] = process.argv;
const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, root + 'vite.config.js', root, 'error', undefined, 'runner');
config.plugins = config.plugins.filter(each => each && each.name !== 'packed-layers');
await build({ ...config, configFile: false, root, base: '/game-map/', logLevel: 'error', build: { ...config.build, outDir, emptyOutDir: true } });`;
function made(env, folder) {
  const out = folder ?? mkdtempSync(join(tmpdir(), 'lq-free-'));
  const clean = { ...process.env, ...env };
  if (!env.LQ_CHEAT) delete clean.LQ_CHEAT;
  const run = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-', map, out], { cwd: map, input: bundle, env: clean, encoding: 'utf8' });
  return { out, ...run };
}

test('운영 빌드에는 치트가 한 줄도 없고 치트 빌드에는 있다', () => {
  const folders = [];
  try {
    const plain = made({}), cheat = made({ LQ_CHEAT: '1' });
    folders.push(plain.out, cheat.out);
    assert.equal(plain.status, 0, plain.stderr);
    assert.equal(cheat.status, 0, cheat.stderr);
    const files = outputs(plain.out);
    assert.ok(files.length > 50 && files.some(([, text]) => text.includes('lq:breach')), '전투가 든 산출물이 아님');
    assert.deepEqual(tainted(files), []);
    // 손잡이의 이름만 지워서는 모자란다. 검사용으로 모은 객체가 통째로 빠져야 한다.
    assert.deepEqual(files.filter(([, text]) => text.includes('argosTest')).map(([name]) => name), [], '운영 빌드에 전투 검사 객체가 있음');
    const inside = outputs(cheat.out);
    for (const word of ['__battle', 'argosTest']) assert.ok(inside.some(([, text]) => text.includes(word)), '치트 빌드에 ' + word + ' 가 없음');
    assert.deepEqual(strayLab(files), [], '운영 빌드에 시험실이 있음');
    assert.ok(strayLab(outputs(cheat.out)).length, '치트 빌드에 시험실이 없음');
    const names = tainted(outputs(cheat.out));
    assert.ok(names.includes('cheat-wall.js') && names.includes('index.html') && names.some(name => /assets\/cheat.*\.js$/.test(name)), names.join());
  } finally { for (const folder of folders) rmSync(folder, { recursive: true, force: true }); }
});

test('시험실의 단추 이름은 시안 페이지에서만 허용한다', () => {
  const text = 'a.id="btn-lab"';
  assert.deepEqual(strayLab([['game-mode/assets/a.js', text], ['game-map/assets/b.js', text], ['c.js', 'lab-units'], ['d.js', 'label']]), ['game-map/assets/b.js', 'c.js']);
});

test('치트 빌드는 배포 폴더로 나가지 않는다', () => {
  const { status, stderr } = made({ LQ_CHEAT: '1' }, join(repo, 'public/cheat-test'));
  assert.notEqual(status, 0);
  assert.match(stderr, /배포 폴더/);
});

test('표식은 이름과 내용 양쪽에서 찾는다', () => {
  assert.deepEqual(tainted([['a.js', 'let x=1'], ['b.js', 'window.__lqCheat={}'], ['assets/cheat-1.js', ''], ['c.html', '<title>치트 · 지도</title>']]), ['b.js', 'assets/cheat-1.js', 'c.html']);
});

/** 화면은 그대로 두고 일만 줄이는 스위치의 모듈(gate/lean-acts.js 가 모은다). */
const leanModules = ['parts/lean.js', 'gate/lean-acts.js',
  'gate/finish-twin.js', 'gate/glow-mips.js',
  'gate/edges-flat.js',
  'gate/shadow-dirty.js',
  'gate/idle-lists.js',
  'gate/desk-span.js',
  'gate/draw-first.js',
  'gate/wall-pow.js', 'gate/wall-skip.js',
  'parts/precision-colour.js', 'gate/precision-colour-acts.js',
  'gate/cloud-core.js',
  'gate/cover-off.js'];
/** 적과 잔해를 그리는 방법만 바꾸는 스위치의 모듈(gate/wreck-acts.js 가 모은다). */
const wreckModules = ['parts/words.js', 'parts/wrecks.js', 'gate/wreck-acts.js'];

// 산출물에 치트의 글이 하나도 없고 모듈 하나만 섞여 들어도 잡아야 한다. 기여도 분해의 모듈마다 부수 효과가 있는 줄로 표식을 두어 묶는 도구가 지우지 못한다.
const partModules = ['parts/kinds.js', 'parts/plan.js', 'parts/route.js', 'parts/trip.js', 'parts/fit.js', 'parts/run.js', 'parts/pour.js', 'parts/keys.js', 'parts/precision.js', 'gate/switches.js', 'gate/acts.js', 'gate/film-acts.js', 'gate/twins.js', 'gate/cut-acts.js', 'gate/glow-acts.js', 'gate/shadow-reads.js', 'gate/precision-acts.js', 'gate/buttons.js', 'gate/fps.js', 'gate/jobs.js', 'parts/shade.js', 'parts/shares.js', 'parts/merge.js', 'parts/lod.js', 'gate/lod-acts.js', 'gate/unit-cards.js', 'gate/cards.js', 'gate/escort-acts.js', 'gate/repaint.js', 'gate/far-walls.js', 'gate/far-ground.js', 'gate/picking.js', 'gate/solid-order.js', 'gate/tree-acts.js', 'gate/far-props.js', 'gate/box-rows.js'];
test('기여도 분해의 모듈마다 제 이름의 표식이 있고, 표식 하나만 든 산출물도 잡는다', () => {
  assert.deepEqual([...partModules, ...leanModules, ...wreckModules].filter(name => name.startsWith('parts/')).toSorted(), readdirSync(join(map, 'src/cheat/parts')).filter(name => name.endsWith('.js')).map(name => 'parts/' + name).toSorted(), '새 모듈은 이 목록에 넣는다');
  for (const name of [...partModules, ...leanModules, ...wreckModules]) {
    const mark = `(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:${name.split('/')[1].slice(0, -3)}');`;
    assert.ok(readFileSync(join(map, 'src/cheat', name), 'utf8').split('\n').includes(mark), name);
    // 묶는 도구는 따옴표와 이름을 바꾼다. 글자 하나만 남아도 걸린다.
    assert.deepEqual(tainted([['assets/index-1.js', `let a=1;a.add("lq-cheat:${name.split('/')[1].slice(0, -3)}")`], ['assets/other.js', 'let b=2']]), ['assets/index-1.js'], name);
  }
  for (const text of ['globalThis.lqParts', 'lqPartsTell', 'lqDevice', '.cheat-row{}', 'window.__battle={}']) assert.deepEqual(tainted([['a.js', text]]), ['a.js'], text);
});
test('방문 통계의 제외 조건은 허용하고 같은 자리에서 치트를 부르면 검출한다', () => {
  const visits = 'game-map/src/visits.js', skip = "if (query.has('cheat')) return false;";
  assert.deepEqual(callers([[visits, skip]]), []);
  assert.equal(callers([['game-map/src/main.js', skip]]).length, 1);
  for (const code of [skip + " import('./cheat/index.js');", skip + "\nwindow.__lqCheat = {};", "if (query.has('cheat')) return true;"]) {
    assert.equal(callers([[visits, code]]).length, 1, code);
  }
});

test('게임의 코드는 치트를 전투 입구의 한 줄에서만 부른다', () => {
  const real = sources();
  assert.ok(real.some(([, text]) => text.includes(door)), '치트로 들어가는 줄이 없음');
  assert.deepEqual(callers(real), []);
  const entry = 'game-map/src/battle/index.js';
  assert.deepEqual(callers([[entry, '  ' + door], ['game-map/src/world-real/a.js', '// 치트 빌드의 값'], ['game-map/src/cheat/a.js', "import './gate.js';"]]), []);
  for (const line of ["import '../cheat/gate/switches.js';", "const all = import.meta.glob('../cheat/*.js');", "new Worker(new URL('../cheat/run.js', import.meta.url));", 'if (globalThis.lqParts) stop();', "import('../cheat/index.js');"]) {
    assert.equal(callers([['game-map/src/battle/flak.js', line]]).length, 1, line);
    assert.equal(callers([[entry, line]]).length, 1, line);
  }
  assert.equal(callers([['game-map/src/battle/other.js', door]]).length, 1, '같은 줄도 다른 파일에서는 막는다');
});

test('표는 일부만 돌린 검사를 전체 통과로 적지 않는다', () => {
  const sheet = arsenalSheet({ engine: 'chrome', rows: [], count: { 통과: 1, 실패: 0, 미검사: 3, 미구현: 0 }, missing: ['pod'], passed: false });
  assert.match(sheet, /전체 통과 아님/);
  assert.match(sheet, /돌리지 않은 항목: pod/);
});

test('mode CLI requires home and the selected entry, and rejects marked pages, chunks and walls', t => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-cheat-mode-')), scripts = join(folder, 'game-map/assets');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(scripts, { recursive: true });
  const cli = fileURLToPath(new URL('./cheat-free.mjs', import.meta.url));
  const check = (...args) => spawnSync(process.execPath, [cli, folder, ...args], { encoding: 'utf8' });
  const home = join(folder, 'game-map', 'home.html');
  for (const [mode, other] of [['explore', 'battle'], ['battle', 'explore']]) {
    const page = join(folder, 'game-map', mode + '.html');
    writeFileSync(page, '<title>App</title>');
    assert.match(check('--mode=' + mode).stderr, /home\.html/u);
    writeFileSync(home, '<title>Home</title>');
    const result = check('--mode=' + mode);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(check().status, 1);
    assert.match(check('--mode=' + other).stderr, new RegExp(other + '\\.html'));
    for (const [path, text] of [[join(scripts, 'late.js'), 'window.__lqCheat = true;'], [join(scripts, 'late.js'), 'window.__battle = game;'], [join(folder, 'game-map', 'cheat-wall.js'), ''], [home, '<title>치트</title>']]) {
      writeFileSync(path, text);
      assert.equal(check('--mode=' + mode).status, 1);
      rmSync(path);
    }
    rmSync(page);
  }
  assert.equal(check('--mode=home').status, 1);
});
