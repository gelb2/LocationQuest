// 정본: [브랜치 관리](../BRANCH-MANAGEMENT.md)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  checkCheat,
  checkFrustum,
  checkProtectedOriginals,
  checkSecrets,
  parseNameStatusZ,
  parsePorcelainZ,
  parseSourceIndex,
  runFastCheck,
} from './check-fast-commit.mjs';
import { door as cheatDoor } from './cheat/cheat-free.mjs';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CHECK_SCRIPT = resolve(REPO_ROOT, 'verification/check-fast-commit.mjs');
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function makeTempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'lq-fast-commit-test-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, env: CLEAN_ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '--initial-branch=develop');
  git('config', '--local', 'user.name', 'Test User');
  git('config', '--local', 'user.email', 'test@example.invalid');
  git('config', '--local', 'commit.gpgsign', 'false');
  const write = (rel, content) => {
    const full = join(dir, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
    return full;
  };
  return { dir, git, write, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('frustumCulled 검사: 끄는 코드는 차단하고 true 와 테스트 파일은 통과한다', async () => {
  const bad = await checkFrustum([
    { path: 'game-map/src/world/bad.js', text: 'mesh.frustumCulled = false;\n' },
    { path: 'game-mode/src/unit.ts', text: 'const opts = { perObjectFrustumCulled: false };\n' },
    { path: 'game-map/src/split.mjs', text: "mesh['frustum' + 'Culled'] = false;\n" },
  ]);
  assert.equal(bad.length, 3);
  assert.ok(bad.every(item => item.check === 'frustum-ban'));

  const ok = await checkFrustum([
    { path: 'game-map/src/world/good.js', text: 'mesh.frustumCulled = true;\n' },
    { path: 'game-map/src/world/good.test.js', text: 'mesh.frustumCulled = false;\n' },
    { path: 'game-mode/src/fixture.test.ts', text: 'mesh.frustumCulled = false;\n' },
    { path: 'game-map/src/plain.js', text: 'export const x = 1;\n' },
    { path: 'scripts/other.js', text: 'mesh.frustumCulled = false;\n' },
  ]);
  assert.deepEqual(ok, []);
});

test('치트 오염 검사: 정식 산출물·게임 코드 치트 유입만 차단하고 허용 경로는 통과한다', () => {
  const bad = checkCheat([
    { path: 'public/game-map/cheat-wall.js', text: 'console.log(1);' },
    { path: 'public/game-map/assets/a.js', text: 'window.__battle=game' },
    { path: 'public/game-mode/app.js', text: 'window.__lqCheat = {};' },
    { path: 'tauri/web/boot.js', text: 'const label = "치트";' },
    { path: 'tauri/src-tauri/src/lib.rs', text: 'let flag = "__LQ_CHEAT__";' },
    { path: 'ios/host/mod.rs', text: '// __lqCheat hook' },
    { path: 'game-map/src/battle/sneak.js', text: "import('../cheat/index.js');" },
  ]);
  assert.equal(bad.length, 7);
  assert.ok(bad.every(item => item.check === 'cheat-free'));

  const ok = checkCheat([
    { path: 'game-map/src/cheat/index.js', text: 'window.__lqCheat = {};' },
    { path: 'game-map/src/battle/index.js', text: `${cheatDoor}\n` },
    { path: 'game-map/src/visits.js', text: "if (query.has('cheat')) return false;\n" },
    { path: 'ios/host/validation.rs', text: 'let x = "window.lqDevice = 1";' },
    { path: 'ios/host/validation/report.rs', text: '// 치트 보고' },
    { path: 'ios/host/start.js', text: 'window.__lqCheat;' },
    { path: 'ios/host/first.js', text: '// 치트 문서' },
    { path: 'desktop/tauri/src/validation.rs', text: '// 치트 검증' },
    { path: 'desktop/tauri/src/validation/mod.rs', text: '// __lqCheat' },
    { path: 'tauri/tests/edition.test.mjs', text: '// 치트 테스트' },
    { path: 'tauri/scripts/stage.mjs', text: '// 치트 검사' },
    { path: 'game-map/src/battle/example.test.js', text: "import('../cheat/index.js');" },
    { path: 'public/game-map/main.js', text: 'export const ready = true;' },
  ]);
  assert.deepEqual(ok, []);
});

test('보호 원본 검사: SOURCE-INDEX.md 실제 해시를 읽고 변경·삭제·이동·항목 제거를 차단한다', () => {
  const sourceIndex = readFileSync(join(REPO_ROOT, 'SOURCE-INDEX.md'), 'utf8');
  const realMap = parseSourceIndex(sourceIndex);
  assert.ok(realMap.has('references/Gemini/ht_03_3_3d.html'));
  assert.ok(realMap.has('references/Gemini/ht_01_molot_3d.html'));
  assert.ok(realMap.has('references/Gemini/argos_ci_3_6.html'));

  for (const [rel, expected] of realMap) {
    const actual = sha256(readFileSync(join(REPO_ROOT, rel)));
    assert.equal(actual, expected, `${rel} 해시 일치`);
  }

  const orig = 'references/Gemini/ht_03_3_3d.html';
  const origBytes = Buffer.from('original-bytes');
  const origHash = sha256(origBytes);
  const map = new Map([[orig, origHash]]);

  assert.equal(checkProtectedOriginals([{ status: 'D', kind: 'D', path: orig }], map, () => null).length, 1);
  assert.equal(
    checkProtectedOriginals([{ status: 'R100', kind: 'R', oldPath: orig, path: 'references/Gemini/moved.html' }], map, () => origBytes).length,
    1,
  );
  assert.equal(
    checkProtectedOriginals([{ status: 'M', kind: 'M', path: orig }], map, () => Buffer.from('tampered')).length,
    1,
  );
  assert.equal(
    checkProtectedOriginals([{ status: 'M', kind: 'M', path: orig }], map, () => origBytes).length,
    1,
  );
  assert.deepEqual(
    checkProtectedOriginals([{ status: 'M', kind: 'M', path: orig }], map, () => origBytes, { allowUnchangedFiles: true }),
    [],
  );
  assert.deepEqual(
    checkProtectedOriginals([{ status: 'A', kind: 'A', path: orig }], map, () => origBytes),
    [],
  );
  // SOURCE-INDEX.md 에서 기존 보호 항목을 지우면 차단된다.
  assert.equal(
    checkProtectedOriginals([], new Map(), () => null, { headProtectedMap: map }).length,
    1,
  );
});

test('비밀 보호 검사: 비밀 경로·키 패턴을 차단하고 실제 값은 출력하지 않으며 예시 문자열은 허용한다', () => {
  const anthKey = ['sk', 'ant', 'api03', 'AbCdEf1234567890GhIjKlMnOpQr'].join('-');
  const projKey = ['sk', 'proj', 'XyZ9876543210AbCdEfGhIjKlMn'].join('-');
  const ghToken = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
  const googleKey = 'AIza' + 'SyD9x8K7m6N5p4Q3r2S1t0U9v8W7x6Y5z4A';
  const awsKey = 'AKIA' + 'IOSFODNN7REALKEY';
  const privKey = ['-----BEGIN', 'RSA', 'PRIVATE KEY-----'].join(' ');

  const bad = checkSecrets([
    { path: '.secrets/prod.json', text: '{}' },
    { path: 'sub/.secrets/token.txt', text: 'x' },
    { path: '.env', text: 'FOO=bar' },
    { path: '.env.local', text: 'FOO=bar' },
    { path: 'apps/web/.env.production', text: 'FOO=bar' },
    { path: 'src/a.js', text: `const k = "${anthKey}";\n` },
    { path: 'src/b.js', text: `const k = "${projKey}";\n` },
    { path: 'src/c.js', text: `const k = "${ghToken}";\n` },
    { path: 'src/d.js', text: `const k = "${googleKey}";\n` },
    { path: 'src/e.js', text: `const k = "${awsKey}";\n` },
    { path: 'src/f.pem', text: `${privKey}\n` },
  ]);
  assert.equal(bad.length, 11);
  for (const secret of [anthKey, projKey, ghToken, googleKey, awsKey]) {
    assert.ok(bad.every(item => !item.message.includes(secret)), '실제 키 값은 메시지에 포함되지 않아야 한다');
  }

  const ok = checkSecrets([
    { path: '.env.example', text: 'ANTHROPIC_API_KEY=\n' },
    { path: 'apps/web/.env.example', text: 'OPENAI_API_KEY=\n' },
    { path: 'src/env.ts', text: 'export const env = {};\n' },
    { path: 'docs/aws.md', text: '예시: AKIA' + 'IOSFODNN7EXAMPLE\n' },
    { path: 'docs/token.md', text: '예시: sk-' + 'ant-' + 'x'.repeat(28) + '\n' },
    { path: 'docs/placeholder.md', text: '예시: sk-' + 'proj-YOUR_KEY_' + 'a'.repeat(20) + '\n' },
    { path: 'verification/fast-commit.test.mjs', text: `${privKey}\n` },
  ]);
  assert.deepEqual(ok, []);
});

test('NUL 구분 파서: 공백·한글·이름 변경 항목을 정확히 읽는다', () => {
  const diffEntries = parseNameStatusZ(Buffer.from('M\0한글 파일.js\0R100\0old name.txt\0new name.txt\0D\0gone.js\0'));
  assert.deepEqual(diffEntries, [
    { status: 'M', kind: 'M', path: '한글 파일.js' },
    { status: 'R100', kind: 'R', oldPath: 'old name.txt', path: 'new name.txt' },
    { status: 'D', kind: 'D', path: 'gone.js' },
  ]);

  const statusEntries = parsePorcelainZ(Buffer.from('?? untracked.txt\0R  new.txt\0old.txt\0 M mod.js\0'));
  assert.deepEqual(statusEntries, [
    { status: 'A', kind: 'A', path: 'untracked.txt' },
    { status: 'R', kind: 'R', oldPath: 'old.txt', path: 'new.txt' },
    { status: 'M', kind: 'M', path: 'mod.js' },
  ]);
});

test('실행 모드(--staged, --push, --files, 기본)와 임시 Git 저장소 동작 검증', async () => {
  const repo = makeTempRepo();
  try {
    const origRel = 'references/Gemini/ht_03_3_3d.html';
    const origContent = '<!doctype html><title>ht03</title>\n';
    const origHash = sha256(origContent);
    repo.write('SOURCE-INDEX.md', `- [ht_03_3_3d.html](${origRel}): 원본. SHA-256 \`${origHash}\`\n`);
    repo.write(origRel, origContent);
    repo.write('game-map/src/clean.js', 'export const ok = true;\n');
    repo.git('add', '.');

    // 초기 등록(A) 시 해시가 같으면 통과한다.
    const initial = await runFastCheck({ root: repo.dir, mode: 'staged' });
    assert.equal(initial.ok, true, JSON.stringify(initial.violations));
    repo.git('commit', '-m', 'baseline');

    // 스테이징된 blob 만 검사한다 (작업 트리를 되돌려도 차단되어야 함).
    const badPath = repo.write('game-map/src/bad.js', 'mesh.frustumCulled = false;\n');
    repo.git('add', 'game-map/src/bad.js');
    writeFileSync(badPath, 'mesh.frustumCulled = true;\n');
    const stagedFail = await runFastCheck({ root: repo.dir, mode: 'staged' });
    assert.equal(stagedFail.ok, false);
    assert.equal(stagedFail.violations[0].check, 'frustum-ban');

    // 스테이징을 비우면 기본 모드는 작업 트리(깨끗한 상태)를 검사해 통과한다.
    repo.git('reset', 'HEAD', 'game-map/src/bad.js');
    const autoClean = await runFastCheck({ root: repo.dir, mode: 'auto' });
    assert.equal(autoClean.ok, true);

    // origin/develop 대비 --push 모드에서 커밋된 보호 원본 삭제·수정을 차단한다.
    repo.git('update-ref', 'refs/remotes/origin/develop', repo.git('rev-parse', 'HEAD'));
    unlinkSync(join(repo.dir, origRel));
    repo.git('add', '-u');
    repo.git('commit', '-m', 'delete protected');
    const pushFail = await runFastCheck({ root: repo.dir, mode: 'push' });
    assert.equal(pushFail.ok, false);
    assert.equal(pushFail.violations[0].check, 'protected-original');

    // --files 모드로 삭제된 보호 원본을 바로 확인한다.
    const filesFail = await runFastCheck({ root: repo.dir, files: [origRel] });
    assert.equal(filesFail.ok, false);
    assert.equal(filesFail.violations[0].check, 'protected-original');
  } finally {
    repo.cleanup();
  }
});

test('현재 저장소 깨끗한 파일 검사 통과 및 실행 시간 < 1000ms', () => {
  const start = performance.now();
  const output = execFileSync(
    process.execPath,
    [CHECK_SCRIPT, '--files=verification/check-fast-commit.mjs,references/Gemini/ht_03_3_3d.html,game-map/src/visits.js'],
    { cwd: REPO_ROOT, env: CLEAN_ENV, encoding: 'utf8' },
  );
  const elapsed = performance.now() - start;
  assert.match(output, /fast-commit 통과/);
  assert.ok(elapsed < 1000, `실행 시간이 1000ms 미만이어야 합니다 (실제: ${Math.round(elapsed)}ms)`);

  const stagedStart = performance.now();
  const stagedOut = execFileSync(process.execPath, [CHECK_SCRIPT, '--staged'], {
    cwd: REPO_ROOT,
    env: CLEAN_ENV,
    encoding: 'utf8',
  });
  const stagedElapsed = performance.now() - stagedStart;
  assert.match(stagedOut, /fast-commit 통과/);
  assert.ok(stagedElapsed < 1000, `--staged 실행 시간이 1000ms 미만이어야 합니다 (실제: ${Math.round(stagedElapsed)}ms)`);
});
