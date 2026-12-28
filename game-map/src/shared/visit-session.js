// 정본: [방문 통계](../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import { snapshotKeys, sources, validSnapshot } from '../../../src/shared/server/visits/snapshot.mjs';
import { observeFrames } from './visit-frames.js';

const dayMs = 86_400_000, offset = 9 * 3_600_000;
const date = now => new Date(now + offset).toISOString().slice(0, 10);
const blank = (page, day) => ({ page, day, explore: 0, battle: 0, follow: 0, armory: 0, seconds: 0, frames: 0, ms: 0, slow: 0 });

/** Active time and counts are cumulative per Korean day. A pass may supply counters but never extra fields. */
export function session({ facts, previous, make, send, now = Date.now }) {
  const start = now(), day = date(start);
  const resume = previous?.id === facts.id && sources.includes(previous.source) && validSnapshot(previous) && previous.day === day;
  const source = resume ? previous.source : facts.source;
  let data = resume ? Object.fromEntries(snapshotKeys.map(key => [key, previous[key]])) : blank(make(), day);
  let mode, step = resume && previous.battle ? 'battle' : resume && previous.explore ? 'explore' : 'open', last = start, duration = data.seconds * 1000;

  function update() {
    const at = now(), today = date(at);
    if (data.day !== today) {
      data = blank(make(), today);
      duration = 0;
      step = mode || 'open';
      if (mode) {
        data[mode] = 1;
        observeFrames(data);
      }
      last = at - ((at + offset) % dayMs);
    }
    if (mode) duration += Math.max(0, at - last);
    last = at;
  }
  function read() {
    update();
    return { ...facts, source, ...data, step, seconds: Math.min(86400, Math.floor(duration / 1000)),
      ms: data.frames ? Math.max(1, Math.round(data.ms)) : 0 };
  }
  function flush() {
    try { Promise.resolve(send(read())).catch(() => {}); } catch { /* No retry queue. */ }
  }
  function enter(next) {
    if (mode === next) return;
    update();
    mode = next;
    if (next) { step = next; data[next] = 1; }
    observeFrames(next ? data : undefined);
    flush();
  }
  function click(target) {
    if (!mode) return;
    const action = mode === 'explore' ? 'follow' : 'armory';
    if (!target?.closest?.(mode === 'explore' ? '#follow' : '.command-armory')) return;
    update();
    data[action] = Math.min(10000, data[action] + 1);
  }
  return { read, flush, enter, click, resumed: resume };
}
