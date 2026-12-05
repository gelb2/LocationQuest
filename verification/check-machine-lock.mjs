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
  assert.match(impatient.out, /test\(PID \d+\)가 끝나기를 기다립니다/u);
  blocking.child.kill('SIGTERM');
  await blocking.done;
  console.log('기기 잠금: 동시에 요청한 세 프로세스가 한 번에 하나씩 잡았고, 잡은 채 강제로 끝난 프로세스의 잠금은 다음 프로세스가 가져갔으며, 기다림 상한을 넘긴 프로세스는 멈췄습니다.');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
