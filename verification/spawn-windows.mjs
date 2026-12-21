// 정본: [등장 전후의 시간](../design/BATTLE-CANON.md#웨이브)
// 같은 프레임을 여러 무리가 가리키면 가장 가까운 무리와의 거리만 남긴다.
export function spawnWindows({ fields, windows }) {
  const intervals = new Map(), missing = [], late = [];
  const index = fields.indexOf('ms');
  if (index < 0) throw new Error('프레임 시간 열이 없습니다.');
  for (const { frame, from, frames, wave, group } of windows) {
    if (wave < 1 || wave > 6) continue;
    const begin = Math.max(0, frame - 30);
    if (from !== begin || frames.length !== frame + 61 - begin)
      missing.push({ wave, group, frame, from, count: frames.length });
    for (const [i, row] of frames.entries()) {
      const at = from + i, ms = row[index], offset = at - frame;
      const last = intervals.get(at);
      if (!(Number.isFinite(ms) && ms > 0) || last && last.ms !== ms) {
        missing.push({ wave, group, frame, at, ms });
      } else if (!last || Math.abs(offset) < Math.abs(last.offset)) {
        intervals.set(at, { wave, group, at, offset, ms, row });
      }
    }
  }
  if (!intervals.size) missing.push({ count: 0 });
  for (const { wave, group, at, offset, ms, row } of intervals.values()) {
    const previous = intervals.get(at - 1);
    const repeated = ms > 25 && previous?.ms > 25;
    if (ms > 50 || repeated || (offset === 0 && ms > 25)) {
      const work = Object.fromEntries(fields.map((name, i) => [name, row[i]]).filter(([name]) => !['at', 'ms'].includes(name)));
      late.push({ wave, group, at, offset, ms, previous: previous?.ms, work });
    }
  }
  return { measured: intervals.size, missing, late };
}
