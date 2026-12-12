// 정본: [3D 지도 프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#프레임-회귀-검사)
// A lock for this Mac: a folder only one process at a time can make. Checks whose numbers depend on having the GPU to themselves
// hold it while they measure, from any worktree or ship folder.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/**
 * Waits until no other process holds the lock folder, then holds it until this process ends, and returns the milliseconds waited.
 * A holder that has ended is passed over. Throws after `patience` milliseconds. `who` names the other holder in the message.
 */
export async function holdMachineLock(folder, patience, who) {
  const began = Date.now(), pidFile = join(folder, 'pid');
  let told = false;
  for (;;) {
    try {
      mkdirSync(folder);
      writeFileSync(pidFile, String(process.pid));
      writeFileSync(join(folder, 'project'), 'LocationQuest');
      writeFileSync(join(folder, 'started'), new Date().toISOString());
      process.on('exit', () => { try { if (readFileSync(pidFile, 'utf8') === String(process.pid)) rmSync(folder, { recursive: true, force: true }); } catch {} });
      return Date.now() - began;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    let owner = 0;
    try { owner = Number(readFileSync(pidFile, 'utf8')); } catch {}
    // The holder writes its PID right after it makes the folder; a folder without one for 10 seconds was left by a killed process.
    const made = existsSync(folder) ? statSync(folder).mtimeMs : Date.now();
    if (owner ? !alive(owner) : Date.now() - made > 10_000) {
      rmSync(folder, { recursive: true, force: true });
      continue;
    }
    let project = '';
    try { project = readFileSync(join(folder, 'project'), 'utf8').trim(); } catch {}
    if (!told) console.log(`${who}(${project ? project + ', ' : ''}PID ${owner || '?'})가 끝나기를 기다립니다.`);
    told = true;
    if (Date.now() - began > patience) throw new Error(`${who}가 ${Math.round(patience / 60_000)}분 동안 끝나지 않았습니다: ${folder}`);
    await sleep(1000);
  }
}

/**
 * The GPU measuring lock every project on this Mac shares (user instruction 2026-12-12): a folder with `pid`, `project` and `started`.
 * A frame measurement waits for it up to `patience` and holds it until it ends. [GPU 측정 잠금](../INFRASTRUCTURE-MIGRATION-CANON.md#gpu-측정-잠금)
 */
export const gpuMeasureLock = process.env.GPU_MEASURE_LOCK ?? join(homedir(), '.gpu-measure.lock');
export const holdGpuMeasureLock = patience => holdMachineLock(gpuMeasureLock, patience, '다른 프로젝트의 GPU 측정');
