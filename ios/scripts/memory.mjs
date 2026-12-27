// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 맥에서 도는 앱(시뮬레이터, iPad 앱)의 물리 메모리를 재는 동안 1초마다 읽는다. 게임이 도는 웹 화면과 GPU 프로세스를 따로 적는다.
// 실기기의 웹 프로세스는 이렇게 읽을 수 없다. trace.mjs 의 activity 로 본다.
import { join } from 'node:path';
import { processes, root, run } from './local.mjs';

const footprint = ids => JSON.parse(run('python3', ['-I', join(root, 'verification/web-instruments/footprint.py'), ...ids.map(String)]));

/** 앱의 말을 들으며 잰다. `[구간]` 이 올 때마다 그때의 값과 앞 구간부터 그때까지의 최고를 적는다. 첫 구간 `열림` 의 최고가 로딩의 최고다. 끝난 프로세스는 읽히지 않아 빈다. */
export function watchMemory(read = footprint, every = 1000) {
  const marks = [];
  let ids = {}, peak = {}, timer;
  function take() {
    const bytes = read(Object.values(ids)), now = {};
    for (const [name, id] of Object.entries(ids)) if (bytes[id]) { now[name] = Math.round(bytes[id] / 1048576); peak[name] = Math.max(peak[name] ?? 0, now[name]); }
    return now;
  }
  return {
    marks,
    hear(line) {
      const found = processes(line);
      if (found) { ids = found; take(); timer ??= setInterval(take, every); }
      const mark = /^\[구간\] [\d.]+ (.+)$/.exec(line)?.[1];
      if (mark) { const now = take(); marks.push({ mark, now, peak }); peak = {}; }
    },
    stop() { clearInterval(timer); },
  };
}
