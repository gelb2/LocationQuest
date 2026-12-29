// 정본 [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 같은 장면의 앞 구간에서 확인한 종류만 다음 구간에 넘긴다. 이전 실행의 답은 재사용하지 않는다.
import { isDeepStrictEqual } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chains, runPart } from '../draw-rules/run.mjs';

// 입력과 관측 결과가 이어져야 한다. 다른 화면의 성공 결과를 복사해 여덟 칸을 채울 수 없다.
export function allScenesPassed(parts) {
  if (parts?.length !== 8) return false;
  const expected = new Set(['walk', 'stream', 'lap', 'sights']);
  for (const device of ['phone', 'desktop']) {
    const rows = parts.filter(p => p.device === device);
    if (rows.length !== expected.size || !isDeepStrictEqual(new Set(rows.map(p => p.part)), expected)) return false;
    for (const row of rows) {
      const previous = { stream: 'walk', sights: 'lap' }[row.part];
      const input = previous ? rows.find(r => r.part === previous).view?.seen : [];
      if (row.error || !isDeepStrictEqual(row.view?.found, []) ||
        !Array.isArray(row.view?.seen) || !row.view.seen.length || !isDeepStrictEqual(row.input, input)) return false;
    }
  }
  return true;
}

export async function scenes(output) {
  await mkdir(output);
  const parts = [];
  for (const [device, ids] of chains()) {
    const seen = new Set();
    for (const part of ids) {
      const entry = { device, part, input: [...seen] };
      parts.push(entry);
      try {
        const { view } = await runPart({ device, part, seen: entry.input });
        for (const kind of view.seen) seen.add(kind);
        entry.view = view;
        console.log(device, part, view.name, '경고', view.found.length);
        for (const row of view.found) console.log(row.slot, row.label ?? row.kind, row.why);
      } catch (error) {
        entry.error = String(error).slice(-4000);
        console.error(entry.error);
      }
      await writeFile(join(output, device + '-' + part + '.json'), JSON.stringify(entry, null, 2) + '\n');
    }
  }
  const passed = allScenesPassed(parts);
  const result = { passed, parts };
  await writeFile(join(output, 'scenes.json'), JSON.stringify(result, null, 2) + '\n');
  return result;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await scenes(process.argv[2])).passed) process.exitCode = 1;
}
