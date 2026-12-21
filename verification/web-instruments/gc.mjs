// Non-forcing, time-limited CDP trace. Keep only durations from the marked
// main thread of this map, not iframe activity, event arguments or call stacks.
import { setTimeout as delay } from 'node:timers/promises';

export const marker = 'lq-instruments-gc-window';
export function mergeGc(events, thread) {
  if (!thread) return { measured: false, reason: 'missing-thread-marker' };
  const spans = events.filter(e => e.pid === thread.pid && e.tid === thread.tid)
    .sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  let last = -Infinity, totalUs = 0, longestUs = 0, count = 0, begin;
  for (const e of spans) {
    if (e.ts > last) { count++; begin = e.ts; }
    totalUs += Math.max(0, e.ts + e.dur - Math.max(last, e.ts));
    last = Math.max(last, e.ts + e.dur);
    longestUs = Math.max(longestUs, last - begin);
  }
  // An empty trace may indicate unavailable categories. It is not proof that
  // no GC occurred on the page.
  return { measured: spans.length > 0, count, totalMs: totalUs / 1000, longestMs: longestUs / 1000, pid: thread.pid };
}

export async function traceGc(session, durationMs = 8000) {
  const spans = [];
  let thread, active = false, complete;
  const done = new Promise(resolve => { complete = resolve; });
  const receive = ({ value }) => {
    for (const e of value) {
      if (e.name === marker) thread = { pid: e.pid, tid: e.tid };
      if (e.ph === 'X' && /^(MajorGC|MinorGC|V8\.GC)/u.test(e.name) && Number.isFinite(e.dur) && Number.isFinite(e.ts))
        spans.push({ pid: e.pid, tid: e.tid, ts: e.ts, dur: e.dur });
    }
  };
  session.on('Tracing.dataCollected', receive);
  session.on('Tracing.tracingComplete', complete);
  try {
    await session.send('Tracing.start', {
      transferMode: 'ReportEvents',
      traceConfig: {
        recordMode: 'recordContinuously', traceBufferSizeInKb: 4096, enableArgumentFilter: true,
        includedCategories: ['v8', 'blink.user_timing'], excludedCategories: ['*']
      }
    });
    active = true;
    await session.send('Runtime.evaluate', {
      expression: "performance.mark('" + marker + "'); performance.clearMarks('" + marker + "')",
      returnByValue: true
    });
    await delay(durationMs, null, { ref: false });
    await session.send('Tracing.end');
    active = false;
    const end = await Promise.race([done, delay(3000, null, { ref: false })]);
    if (!end || end.dataLossOccurred) return { measured: false, reason: end ? 'incomplete-trace' : 'trace-deadline' };
    return { ...mergeGc(spans, thread), durationMs };
  } finally {
    if (active) await session.send('Tracing.end').catch(() => {});
    session.off('Tracing.dataCollected', receive);
    session.off('Tracing.tracingComplete', complete);
  }
}
