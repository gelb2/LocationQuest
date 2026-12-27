// 맥 치트판을 새로 만들고 각 실행을 따로 판정한다. 실행 하나가 4분을 넘지 않는다.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statfsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { gate, runs } from './stress-report.mjs';
import { versionOf } from './version.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url)), own = join(root, 'desktop/tauri');
const base = join(root, '.local-data/tauri'), team = process.env.LQ_TEAM_DIR;
if (process.platform !== 'darwin') throw new Error('이 시험은 macOS에서 실행합니다.');
if (process.argv.length > 2) throw new Error('모든 시험을 순서대로 실행합니다. npm run stress');
const key = new Date().toISOString().replace(/[:.]/g, '-');
const group = join(base, 'stress'), out = join(group, key);
mkdirSync(group, { recursive: true });
mkdirSync(out);
console.log('동시 시험 기록', out);
const source = versionOf(root);
const env = { ...process.env };
for (const name of ['FIRST', 'FRONT', 'NEXT', 'BUILD', 'APPLE_ID', 'APPLE_PASSWORD', 'APPLE_TEAM_ID',
  'APPLE_API_KEY', 'APPLE_API_ISSUER', 'APPLE_API_KEY_PATH', 'APPLE_SIGNING_IDENTITY']) delete env[name];

function waiting() {
  if (existsSync(join(base, 'yielding')) || existsSync(join(base, 'no-windows'))) return true;
  if (!team) return false;
  return ['heavy-line', 'heavy-line-build', 'make-line', 'make-running', 'alone-line', 'alone-running', 'gpu-line'].some(lane => {
    const folder = join(team, lane);
    return existsSync(folder) && readdirSync(folder).some(name => {
      if (lane === 'heavy-line' && name.startsWith('0-')) return true;
      try { return /^(ship|live)/.test(readFileSync(join(folder, name), 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; return false; }
    });
  });
}

async function step(name, args) {
  const build = name === 'build', id = 'tauri-stress-' + name;
  while (waiting()) await wait(5000);
  const disk = statfsSync(base);
  if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('디스크 여유가 10GB 아래입니다.');
  const command = [process.execPath, ...args];
  const chain = !team ? command : build ?
    ['zsh', join(team, 'make.sh'), id, 'env', 'BUILD=1', 'zsh', join(team, 'heavy.sh'), ...command] :
    ['zsh', join(team, 'alone.sh'), id, 'zsh', join(team, 'gpu.sh'), id, '239', ...command];
  const log = openSync(join(out, name + '.log'), 'wx');
  console.log(name, '시작');
  try {
    const { error, signal, status } = spawnSync(chain[0], chain.slice(1), { cwd: own, env, stdio: ['ignore', log, log] });
    if (error) throw error;
    if (signal || status == null) throw new Error(name + ' 중단 ' + (signal ?? ''));
    return status;
  } finally { closeSync(log); }
}

function closed(events) {
  const pids = events.filter(row => row.event === 'started').map(row => row.pid);
  return pids.length > 0 && pids.every(pid => Number.isSafeInteger(pid) && pid > 1 &&
    spawnSync('ps', ['-p', String(pid), '-o', 'pid='], { stdio: 'ignore' }).status === 1);
}

const results = {};
let failure;
try {
  if (await step('build', ['scripts/app.mjs', 'cheat', '--stress'])) throw new Error('치트 앱 빌드 실패');
  for (let i = 0; i < runs(results).length; i++) {
    const name = runs(results)[i];
    const script = name === 'arsenal' ? 'arsenal' : 'stress', folder = join(out, name);
    const code = await step(name, ['scripts/play.mjs', 'app', script, folder, '--cheat', '--seconds=226', '--case=' + name]);
    const saved = join(folder, script + '-app', 'result.json');
    if (!existsSync(saved)) throw new Error(name + ' 실행 결과 없음');
    const result = JSON.parse(readFileSync(saved, 'utf8'));
    results[name] = { ...result, code, closed: closed(result.events) };
    if (!results[name].closed) throw new Error(name + ' 종료를 확인할 수 없어 다음 창을 열지 않습니다.');
    console.log(name, code ? '실패' : '종료', result.failed);
  }
} catch (error) { failure = error.message; }
const report = { source, ...gate(results) };
if (failure) { report.passed = false; report.reasons.unshift(failure); }
writeFileSync(join(out, 'verdict.json'), JSON.stringify(report, null, 2) + '\n');
console.table(report.all.map(({ label, total, memoryMiB }) => ({
  구간: label, fps: total.fps, 중앙: total.median, p95: total.p95, p99: total.p99, 최장: total.max,
  '34ms초과': total.over34, '50ms초과': total.over50, 드로우콜: total.calls, 최고MiB: memoryMiB?.peak,
})));
console.log(report.passed ? '동시 시험 통과' : '동시 시험 실패', ...report.reasons);
process.exitCode = report.passed ? 0 : 1;
