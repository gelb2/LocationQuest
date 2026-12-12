// 정본: [3D 지도 프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#프레임-회귀-검사)
// The machine lock of the frame check, with processes of its own in a throwaway folder: three that ask at once hold it one after
// another, one killed while holding it is passed over, and one that waits longer than its patience gives up.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = mkdtempSync(join(tmpdir(), 'lq-machine-lock-')), lock = join(folder, 'lock');
const module = new URL('machine-lock.mjs', import.meta.url).href;

/** A process that takes the lock, prints when it got it and when it lets go, and holds it `hold` ms. */
function holder(hold, patience = 60_000) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { holdMachineLock } from ${JSON.stringify(module)};
    await holdMachineLock(${JSON.stringify(lock)}, ${patience}, 'test');
    console.log('got ' + Date.now());
    await new Promise(resolve => setTimeout(resolve, ${hold}));
    console.log('left ' + Date.now());
  `], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', data => { out += data; });
  child.stderr.on('data', data => { out += data; });
  const done = new Promise(resolve => child.on('exit', code => resolve({ code, out })));
  return { child, done, output: () => out };
}

try {
  const three = [holder(1200), holder(1200), holder(1200)];
  const results = await Promise.all(three.map(one => one.done));
  const spans = results.map(({ code, out }) => {
    assert.equal(code, 0, out);
    return [Number(out.match(/got (\d+)/u)[1]), Number(out.match(/left (\d+)/u)[1])];
  }).sort((a, b) => a[0] - b[0]);
  for (let index = 1; index < spans.length; index++) assert.ok(spans[index][0] >= spans[index - 1][1], JSON.stringify(spans));
  assert.ok(!existsSync(lock), 'the last holder lets go');

  const killed = holder(60_000);
  while (!killed.output().includes('got')) await new Promise(resolve => setTimeout(resolve, 100));
  killed.child.kill('SIGKILL');
  await killed.done;
  assert.ok(existsSync(lock), 'a killed holder leaves the folder');
  const next = holder(100);
  const after = await next.done;
  assert.equal(after.code, 0, after.out);

  const blocking = holder(60_000);
  while (!blocking.output().includes('got')) await new Promise(resolve => setTimeout(resolve, 100));
  const impatient = await holder(100, 1500).done;
  assert.notEqual(impatient.code, 0);
  assert.match(impatient.out, /test\(LocationQuest, PID \d+\)가 끝나기를 기다립니다/u);
  blocking.child.kill('SIGTERM');
  await blocking.done;

  // The GPU measuring lock other projects take with the shell tool: held by a live process, the check waits; once it ends, the check
  // takes the lock over and writes its own pid, project and start. The tool waits for the check's hold and releases only its own.
  const gpu = join(folder, 'gpu'), tool = new URL('../.agents/team/tools/gpu-lock.sh', import.meta.url).pathname
  const env = { ...process.env, GPU_MEASURE_LOCK: gpu, GPU_MEASURE_PATIENCE: '3' }
  const { execFileSync, spawnSync } = await import('node:child_process')
  // Not a child of this process: a child that ended stays a zombie until this process, blocked below, collects it.
  const other = execFileSync('sh', ['-c', 'sleep 3 >/dev/null 2>&1 & echo $!'], { encoding: 'utf8' }).trim()
  execFileSync('bash', [tool, 'take', 'DuskSortie', other], { env })
  const { readFileSync } = await import('node:fs')
  assert.equal(readFileSync(join(gpu, 'project'), 'utf8').trim(), 'DuskSortie')
  const waited = spawnSync(process.execPath, ['--input-type=module', '-e', `
    process.env.GPU_MEASURE_LOCK = ${JSON.stringify(gpu)};
    const { holdGpuMeasureLock } = await import(${JSON.stringify(module)});
    const waited = await holdGpuMeasureLock(20_000);
    const { readFileSync } = await import('node:fs');
    console.log(waited, readFileSync(${JSON.stringify(join(gpu, 'project'))}, 'utf8'), readFileSync(${JSON.stringify(join(gpu, 'pid'))}, 'utf8') === String(process.pid));
  `], { encoding: 'utf8', env })
  const [ms, project, own] = waited.stdout.trim().split('\n').at(-1).split(' ')
  assert.ok(Number(ms) >= 1500 && project === 'LocationQuest' && own === 'true', waited.stdout + waited.stderr)
  assert.match(waited.stdout, /DuskSortie, PID \d+\)가 끝나기를 기다립니다/u)
  assert.ok(!existsSync(gpu), 'the check lets go when it ends')
  const blocker = spawn('sleep', ['30'])
  execFileSync('bash', [tool, 'take', 'DuskSortie', String(blocker.pid)], { env })
  assert.equal(spawnSync('bash', [tool, 'take', 'Other', String(process.pid)], { env }).status, 75)
  execFileSync('bash', [tool, 'release', String(process.pid)], { env })
  assert.ok(existsSync(gpu), 'release frees only its own hold')
  execFileSync('bash', [tool, 'release', String(blocker.pid)], { env })
  assert.ok(!existsSync(gpu))
  blocker.kill()
  console.log('기기 잠금: 동시에 요청한 세 프로세스가 한 번에 하나씩 잡았고, 잡은 채 강제로 끝난 프로세스의 잠금은 다음 프로세스가 가져갔으며, 기다림 상한을 넘긴 프로세스는 멈췄습니다. GPU 측정 잠금은 다른 프로젝트가 잡은 동안 기다렸다가 그 프로세스가 끝나면 가져갔고, 셸 도구는 상한이 지나면 75로 끝나고 자기 잠금만 놓았습니다.');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
