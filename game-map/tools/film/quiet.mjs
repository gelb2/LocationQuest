// 그래픽을 쓰기 전에 다른 일이 끝나기를 기다린다. 사용률이 높게 이어지면 사용자가 게임을 하는 중이므로 그리지 않는다.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const lock = join(homedir(), '.gpu-measure.lock'), wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const usage = () => Math.max(0, ...[...execFileSync('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator'], { encoding: 'utf8' }).matchAll(/"Device Utilization %"=(\d+)/g)].map(match => Number(match[1])));

export async function quiet(say = console.log, busy = 60) {
  for (let told = false; ; await wait(20000)) {
    if (!existsSync(lock)) {
      let high = 0;
      for (let i = 0; i < 6; i++) { if (usage() > busy) high++; await wait(700); }
      if (high < 5) return;
    }
    if (!told) { say('다른 일이 그래픽을 쓰고 있어 기다립니다.'); told = true; }
  }
}
