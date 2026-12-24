// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { outputs, tainted } from './cheat-free.mjs';
import { arsenalSheet } from './arsenal-sheet.mjs';

const map = fileURLToPath(new URL('../../game-map/', import.meta.url)), repo = fileURLToPath(new URL('../../', import.meta.url));
// 지도 자료 없이 스크립트와 화면만 묶는다. closeBundle 은 자료를 넣는 단계라 뺀다.
const bundle = `
import { build, loadConfigFromFile } from 'vite';
const [, , root, outDir] = process.argv;
const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, root + 'vite.config.js');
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
    const names = tainted(outputs(cheat.out));
    assert.ok(names.includes('cheat-wall.js') && names.includes('index.html') && names.some(name => /assets\/cheat.*\.js$/.test(name)), names.join());
  } finally { for (const folder of folders) rmSync(folder, { recursive: true, force: true }); }
});

test('치트 빌드는 배포 폴더로 나가지 않는다', () => {
  const { status, stderr } = made({ LQ_CHEAT: '1' }, join(repo, 'public/cheat-test'));
  assert.notEqual(status, 0);
  assert.match(stderr, /배포 폴더/);
});

test('표식은 이름과 내용 양쪽에서 찾는다', () => {
  assert.deepEqual(tainted([['a.js', 'let x=1'], ['b.js', 'window.__lqCheat={}'], ['assets/cheat-1.js', ''], ['c.html', '<title>치트 · 지도</title>']]), ['b.js', 'assets/cheat-1.js', 'c.html']);
});

test('표는 일부만 돌린 검사를 전체 통과로 적지 않는다', () => {
  const sheet = arsenalSheet({ engine: 'chrome', rows: [], count: { 통과: 1, 실패: 0, 미검사: 3, 미구현: 0 }, missing: ['pod'], passed: false });
  assert.match(sheet, /전체 통과 아님/);
  assert.match(sheet, /돌리지 않은 항목: pod/);
});
