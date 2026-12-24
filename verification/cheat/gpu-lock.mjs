// 이 맥에서 그래픽을 재는 세션이 하나씩 돌게 하는 잠금. 주인이 사라진 잠금은 지우지 않고 알린다.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const lock = join(homedir(), '.gpu-measure.lock');
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
export async function holdGpu(project, say = console.log) {
  // 부른 쪽이 줄을 서서 이미 잠금을 잡았다. 다시 잡으면 자기 잠금을 기다린다.
  if (process.env.LQ_GPU_HELD === '1') return () => {};
  for (let told = false, dead = 0; ;) {
    try { mkdirSync(lock); break; } catch (error) { if (error.code !== 'EEXIST') throw error; }
    let pid = 0;
    try { pid = Number(readFileSync(join(lock, 'pid'), 'utf8')); } catch { /* 적는 중이다 */ }
    if (!told) { say('그래픽 측정 차례를 기다립니다. 지금은 ' + pid); told = true; }
    // 막 끝난 주인이 치우는 중일 수 있어 1분을 더 본다.
    dead = pid && !alive(pid) ? dead + 1 : 0;
    if (dead > 240) throw new Error('주인 없는 측정 잠금이 남았습니다. pid ' + pid);
    await new Promise(done => setTimeout(done, 250));
  }
  for (const [name, value] of Object.entries({ project, pid: process.pid, started: new Date().toISOString() })) writeFileSync(join(lock, name), String(value));
  let held = true;
  const free = () => {
    if (!held) return;
    held = false;
    try { if (Number(readFileSync(join(lock, 'pid'), 'utf8')) === process.pid) rmSync(lock, { recursive: true }); } catch { /* 이미 없다 */ }
  };
  process.once('exit', free);
  return free;
}
