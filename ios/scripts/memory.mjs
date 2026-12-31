// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 맥에서 도는 앱(시뮬레이터, iPad 앱)의 물리 메모리를 재는 동안 1초마다 읽는다. 게임이 도는 웹 화면과 GPU 프로세스를 따로 적는다.
// 실기기의 웹 프로세스는 이렇게 읽을 수 없다. trace.mjs 의 activity 로 본다.
import { join } from 'node:path';
import { processes, root, run } from './local.mjs';
import { legsOf, plain } from './scaled.mjs';

const footprint = ids => JSON.parse(run('python3', ['-I', join(root, 'verification/web-instruments/footprint.py'), ...ids.map(String)]));
const roles = ['app', 'web', 'gpu'], measures = [...roles, 'total'], round1 = n => Math.round(n * 10) / 10;
const meanOf = list => list.length ? round1(list.reduce((sum, n) => sum + n, 0) / list.length) : null;
const processAt = line => { const m = /^\[프로세스\]\s+([\d.]+)(?:\s|$)/.exec(line); return m ? Number(m[1]) : undefined; };
const isComplete = s => Number.isFinite(s.now.web) && s.now.web > 0 && Number.isFinite(s.now.gpu) && s.now.gpu > 0;

function excludedLaps(report, samples, lapMs) {
  const attempts = report?.thrown ?? [], reportStart = Date.parse(report?.at);
  const terminal = (report?.spans ?? []).filter(span => span.kind === '버림');
  const excluded = attempts.map(attempt => ({ ...terminal.find(span => span.at === attempt.at), ...attempt }));
  for (const span of terminal) if (!attempts.some(attempt => attempt.at === span.at)) excluded.push(span);
  return excluded.map(({ at, left, end, off, faults, done }) => {
    const start = left ?? (Number.isFinite(reportStart) && Number.isFinite(at) ? reportStart + at * 1000 : null);
    const finish = end ?? (start === null ? null : start + lapMs);
    const slice = start === null || finish === null ? [] : samples.filter(s => s.at >= start && s.at <= finish);
    return { at, left: start, end: finish, estimated: left == null || end == null, off, faults, done, samples: slice };
  });
}

/** 앱의 말을 들으며 잰다. `[구간]` 이 올 때마다 그때의 값과 앞 구간부터 그때까지의 최고를 적는다. 첫 구간 `열림` 의 최고가 로딩의 최고다. 끝난 프로세스는 읽히지 않아 빈다. */
export function watchMemory(read = footprint, every = 1000, clock = Date.now) {
  if (typeof every === 'object' && every !== null) ({ every = 1000, clock = Date.now } = every);
  const marks = [], samples = [];
  let ids = {}, peak = {}, timer, lastProcessAt;
  function take() {
    const list = Object.values(ids).filter(Boolean);
    if (!list.length) return {};
    const bytes = read(list) ?? {}, now = {}, pids = {};
    for (const [name, id] of Object.entries(ids)) {
      if (bytes[id] > 0) {
        now[name] = Math.round(bytes[id] / 1048576);
        pids[name] = id;
        peak[name] = Math.max(peak[name] ?? 0, now[name]);
      }
    }
    if (Object.keys(now).length) {
      const total = (now.app ?? 0) + (now.web ?? 0) + (now.gpu ?? 0);
      samples.push({ at: clock(), pids, now, total });
    }
    return now;
  }
  function summary(report) {
    const value = (sample, key) => key === 'total' ? sample.total : sample.now[key];
    const pick = (list, key) => list.map(sample => value(sample, key)).filter(Number.isFinite);
    const runPeak = {}, runPeakDetails = {};
    for (const key of measures) {
      let highest = -Infinity, reached;
      for (const sample of samples) {
        const size = value(sample, key);
        if (Number.isFinite(size) && size > highest) { highest = size; reached = sample; }
      }
      runPeak[key] = reached ? highest : null;
      runPeakDetails[key] = reached ? { at: reached.at, ...(key === 'total' ? { pids: reached.pids } : { pid: reached.pids[key] }) } : null;
    }
    const spans = Array.isArray(report?.spans) ? plain(report).filter(span => Number.isFinite(span?.left)) : [];
    const legs = report?.scene ? legsOf(report) : undefined;
    const lapMs = Array.isArray(legs) && legs.length ? legs.at(-1)[1] * 1000 : 15_000;
    const slices = spans.map((span, i) => {
      const end = span.left + lapMs, next = spans[i + 1]?.left;
      return samples.filter(s => s.at >= span.left && (Number.isFinite(next) && next <= end ? s.at < next : s.at <= end));
    });
    const laps = spans.map((span, i) => {
      const slice = slices[i];
      const stats = fn => Object.fromEntries(measures.map(key => [key, fn(pick(slice, key))]));
      return { lap: i, warmup: i === 0, left: span.left, count: slice.length, mean: stats(meanOf), peak: stats(vals => vals.length ? Math.max(...vals) : null) };
    });
    const steadyPairs = laps.map((lap, i) => ({ lap, slice: slices[i], complete: slices[i].filter(isComplete) })).slice(1).filter(({ lap }) => lap.count > 0);
    const completePairs = steadyPairs.filter(({ complete }) => complete.length > 0);
    const steady = Object.fromEntries(measures.map(key => {
      if (key === 'total' && completePairs.length) return [key, meanOf(completePairs.map(({ complete }) => meanOf(pick(complete, 'total'))).filter(Number.isFinite))];
      return [key, meanOf(steadyPairs.map(({ lap }) => lap.mean[key]).filter(Number.isFinite))];
    }));
    const missing = roles.filter(role => {
      const hasRun = samples.some(s => Number.isFinite(s.now[role]) && s.now[role] > 0);
      if (!hasRun) return true;
      return steadyPairs.length > 0 && !(steady[role] > 0);
    });
    const growth = Object.fromEntries(roles.map(key => {
      const rolePairs = steadyPairs.filter(({ lap }) => Number.isFinite(lap.mean[key]));
      if (rolePairs.length >= 2) return [key, round1(rolePairs.at(-1).lap.mean[key] - rolePairs[0].lap.mean[key])];
      if (rolePairs.length === 1) {
        const vals = pick(rolePairs[0].slice, key);
        return [key, vals.length >= 2 ? round1(vals.at(-1) - vals[0]) : vals.length === 1 ? 0 : null];
      }
      return [key, null];
    }));
    if (completePairs.length >= 2) {
      growth.total = round1(meanOf(pick(completePairs.at(-1).complete, 'total')) - meanOf(pick(completePairs[0].complete, 'total')));
    } else if (completePairs.length === 1) {
      const vals = pick(completePairs[0].complete, 'total');
      growth.total = vals.length >= 2 ? round1(vals.at(-1) - vals[0]) : 0;
    } else if (Number.isFinite(growth.web) && Number.isFinite(growth.gpu)) {
      growth.total = round1((growth.app ?? 0) + growth.web + growth.gpu);
    } else {
      growth.total = null;
    }
    return { unit: 'MiB', runPeak, runPeakDetails, steady, growth, laps, excludedLaps: excludedLaps(report, samples, lapMs), marks, samples: samples.slice(), missing };
  }
  return {
    marks,
    samples,
    hear(line) {
      const found = processes(line);
      if (found) {
        const at = processAt(line);
        if (Number.isFinite(at)) {
          if (lastProcessAt !== undefined && at < lastProcessAt) return;
          lastProcessAt = at;
        }
        ids = found; take(); timer ??= setInterval(take, every);
      }
      const mark = /^\[구간\] [\d.]+ (.+)$/.exec(line)?.[1];
      if (mark) { const now = take(); marks.push({ mark, now, peak }); peak = {}; }
    },
    summary,
    stop() { clearInterval(timer); timer = undefined; },
  };
}
