import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isProjectDocument } from './document-authority.mjs';
import { inspectTerrain, isTerrainArtifact } from './check-map-data.mjs';

const [root, phase, candidate] = process.argv.slice(2);
if (!root || !['plan', 'feature', 'merge'].includes(phase) || !/^[a-f0-9]{40,64}$/.test(candidate ?? '')) {
  throw new Error('저장소 경로, 검사 단계, Git 후보를 지정하세요.');
}
const harness = fileURLToPath(new URL('.', import.meta.url));
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
env.COPYFILE_DISABLE = '1';

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { cwd: root, env, timeout: 90_000, maxBuffer: 32 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr?.toString().trim() || result.stdout?.toString().trim() || `${program} 실행 실패 (${result.status})`);
  return result.stdout;
}

const scratch = mkdtempSync(join(tmpdir(), 'locationquest-verification-'));
try {
  const entries = run('git', ['ls-tree', '-r', '-z', candidate]).toString().split('\0').filter(Boolean);
  const selected = entries.filter(entry => {
    const path = entry.slice(entry.indexOf('\t') + 1);
    return isProjectDocument(path) || path === 'lubyanka.json' || path === 'package-lock.json' ||
      (phase !== 'plan' && (path.startsWith('db/migrations/') || isTerrainArtifact(path)));
  });
  if (selected.some(file => !/^100(?:644|755) blob [a-f0-9]+\t/.test(file))) {
    throw new Error('후보의 문서·마이그레이션·지도 인계본은 일반 파일이어야 합니다.');
  }
  const paths = selected.map(entry => entry.slice(entry.indexOf('\t') + 1));
  const archive = run('git', ['archive', '--format=tar', candidate, '--', ...paths]);
  run('tar', ['-xf', '-', '-C', scratch], { input: archive });
  const algorithm = run('git', ['rev-parse', '--show-object-format']).toString().trim();
  for (const [index, entry] of selected.entries()) {
    const bytes = readFileSync(join(scratch, paths[index]));
    const expected = entry.slice(0, entry.indexOf('\t')).split(' ')[2];
    const observed = createHash(algorithm).update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (observed !== expected) throw new Error('추출한 후보 파일 내용이 바뀌었습니다 · ' + paths[index]);
  }
  const checks = join(scratch, 'verification');
  cpSync(harness, checks, { recursive: true, filter: path => !path.endsWith('verify-tree.mjs') });
  const observations = JSON.parse(run(process.execPath, [join(checks, 'workflow-observations.mjs')], { cwd: scratch }));
  if (phase !== 'plan') {
    try {
      inspectTerrain(scratch);
      observations['MAP-SCENE-DATA'] = true;
    } catch (error) {
      console.error('지도 인계 검사 · ' + error.message);
      observations['MAP-SCENE-DATA'] = false;
    }
    const image = run('docker', ['image', 'inspect', '--format', '{{.Id}}', 'locationquest-postgres-check:16']).toString().trim();
    const data = run('tar', ['-cf', '-', '-C', scratch, 'db', 'verification/check-postgres.py', 'verification/fixtures']);
    const result = run('docker', [
      'run', '--rm', '-i', '--pull=never', '--network=none', '--read-only',
      '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=128',
      '--memory=512m', '--cpus=2', '--user=postgres',
      '--tmpfs=/tmp:rw,mode=1777,size=128m', '--env=TMPDIR=/tmp',
      '--entrypoint=/bin/sh', image, '-eu', '-c',
      'mkdir /tmp/candidate && tar -xf - -C /tmp/candidate && python3 /tmp/candidate/verification/check-postgres.py',
    ], { input: data });
    Object.assign(observations, JSON.parse(result));
  }
  const inputPath = join(scratch, 'observations.json');
  writeFileSync(inputPath, JSON.stringify(observations), { mode: 0o600 });

  const oracle = join(checks, 'lubyanka-oracle.json');
  const cli = join(root, 'node_modules/lubyanka-oracle-scaffold/managed.mjs');
  const result = spawnSync(process.execPath, [cli, 'judge', oracle, phase, inputPath], {
    cwd: root, env, timeout: 20_000, encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status === 0) {
    process.stdout.write(result.stdout);
  } else if (result.stdout) {
    const verdict = JSON.parse(result.stdout);
    const rejected = verdict.results.filter(row => row.status !== 'pass').map(row => row.id + ' ' + row.status);
    console.error('루비얀카 ' + phase + ' · ' + rejected.join(', '));
    process.exitCode = result.status ?? 1;
  } else {
    throw new Error(result.stderr.trim() || '루비얀카 실행 실패');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
