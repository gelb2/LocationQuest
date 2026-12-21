import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { distribution } from './observe.mjs';
import { assess, musicStep } from './assess.mjs';

/** Ignore only an interrupted final write. Invalid complete records are evidence errors. */
export function eventsOf(text) {
  const lines = text.split('\n');
  const tail = lines.pop();
  if (tail.trim()) {
    try { JSON.parse(tail); lines.push(tail); }
    catch { /* A writer can still be appending this line. */ }
  }
  return lines.map(line => JSON.parse(line));
}

// Align backwards from the last animation callback in each one-second packet.
// The host receipt time includes message latency. Keep a 100 ms margin around
// screenshot intervals and report both populations. Overlap is not causation.
export function timing(samples, shots, start) {
  const other = [], overlapping = [], slowest = [];
  let index = 0;
  for (const row of samples.slice(1)) {
    if (row.hidden || !Number.isFinite(row.t) || !Number.isFinite(row.lastFrame)) continue;
    let at = row.ms + row.lastFrame - row.t - row.gaps.reduce((a,b) => a+b, 0);
    for (const gap of row.gaps) {
      const next = at + gap;
      while (index < shots.length && shots[index].ms + 100 < at) index++;
      const shot = shots[index];
      const overlaps = shot && shot.ms - shot.cost - 100 <= next;
      (overlaps ? overlapping : other).push(gap);
      if (gap > 250) slowest.push({ ms: Math.round(at - start), gap, tile: row.motion?.tile,
        captureMs: overlaps ? shot.cost : null });
      at = next;
    }
  }
  return { awayFromCapture: distribution(other), nearCapture: distribution(overlapping),
    cost: distribution(shots.map(r => r.cost).filter(Number.isFinite)),
    slowest: slowest.sort((a,b) => b.gap - a.gap).slice(0, 12) };
}

function resourceSample(e, start) {
  if (!e) return null;
  const resources = Object.fromEntries(Object.entries(e.resources ?? {}).map(([type, c]) =>
    [type, c.created - c.released - c.collected]));
  return { second: Math.round((e.ms - start) / 1000), tile: e.motion?.tile, tiles: e.tiles,
    geometries: e.renderer?.geometries, textures: e.renderer?.textures, programs: e.renderer?.programs,
    glBuffers: resources.glBuffer, glTextures: resources.glTexture, glPrograms: resources.glProgram,
    contexts: e.devices?.length, bufferSources: resources.audioBufferSource };
}

export function chromeStats(rows, postGc) {
  const readings = rows.filter(e => e.kind === 'cdp');
  if (!readings.length) return null;
  function series(select) {
    const values = readings.map(select).filter(Number.isFinite);
    return values.length ? { first: values[0], peak: Math.max(...values), last: values.at(-1) } : null;
  }
  const windows = rows.filter(e => e.kind === 'gc-window' && e.measured);
  return {
    samples: readings.length, heapBytes: series(s => s.heap.usedSize),
    backingBytes: series(s => s.heap.backingStorageSize),
    documents: series(s => s.dom.documents), nodes: series(s => s.dom.nodes), listeners: series(s => s.dom.jsEventListeners),
    scriptSeconds: series(s => s.stats.ScriptDuration), taskSeconds: series(s => s.stats.TaskDuration),
    gc: { windows: windows.length, observedMs: windows.reduce((n, e) => n + e.durationMs, 0),
      totalMs: windows.length ? windows.reduce((n, e) => n + e.totalMs, 0) : null,
      longestMs: windows.length ? Math.max(...windows.map(e => e.longestMs)) : null,
      postRun: postGc && [postGc.before, postGc.after].map(s => ({ used: s.heap.usedSize, ...s.dom })) }
  };
}

// The manual retry request precedes Playwright's click. A successful click
// need not restore playback. Record only progress validated on the same
// provider and track. Older traces lack a click receipt; never invent one.
export function musicRetries(rows) {
  const attempts = [];
  let error, attempt, previous;
  for (const row of rows) {
    if (row.kind === 'player-error') {
      error = row;
      attempt = undefined;
    } else if (row.kind === 'music-retry') {
      attempt = { retry: row.retry, requestedMs: row.ms, clickedMs: null, errorMs: error?.ms ?? null,
        priorSeconds: error?.lastTime ?? null, resumed: null };
      attempts.push(attempt);
      previous = error = undefined;
    } else if (row.kind === 'music-clicked' && attempt && row.retry === attempt.retry) {
      attempt.clickedMs = row.ms;
    } else if (row.kind === 'sample' && attempt && !attempt.resumed) {
      if (musicStep(previous, row) === 'advanced') {
        attempt.resumed = { firstMs: previous.ms, secondMs: row.ms, generation: row.music.generation,
          firstSeconds: previous.music.player.seconds, secondSeconds: row.music.player.seconds };
      }
      previous = row;
    }
  }
  return attempts;
}

export function summarize(events) {
  const start = events.find(e => e.kind === 'start')?.ms;
  const finish = events.find(e => e.kind === 'finish')?.ms;
  if (start == null) return { start: null, phase: 'navigation', ...assess(events) };
  const rows = events.filter(e => e.ms >= start && (finish == null || e.ms <= finish));
  const samples = rows.filter(e => e.kind === 'sample');
  const running = samples.filter(e => !e.hidden);
  const gaps = samples.slice(1).filter(e => !e.hidden).flatMap(e => e.gaps);
  const cells = [];
  for (const sample of running) {
    const id = sample.motion?.tile;
    if (!id || cells.at(-1)?.id === id) continue;
    cells.push({ id, s: (sample.ms - start) / 1000, visible: sample.motion.displayed });
  }
  const shots = rows.filter(e => e.kind === 'pixels');
  const received = shots.filter(e => e.change != null);
  const visits = rows.filter(e => e.kind === 'waypoint').map(e => ({
    index: e.index, distance: e.distance,
    ...resourceSample(running.findLast(s => s.ms <= e.ms), start)
  }));
  const processes = new Map();
  for (const row of rows.filter(e => e.kind === 'system')) {
    for (const p of row.pids) {
      const existing = processes.get(p.pid);
      const count = existing?.count ?? 0;
      const data = existing ?? { pid: p.pid, role: p.role, count, first: row.ms, initial: p.rssKiB, peak: p.rssKiB,
        initialCPU: p.cpuSeconds, initialGPU: p.gpuSeconds, footprintBytes: null };
      data.count++;
      data.last = row.ms;
      data.peak = Math.max(data.peak, p.rssKiB);
      data.final = p.rssKiB;
      if (Number.isSafeInteger(p.footprintBytes) && p.footprintBytes >= 0) {
        const value = p.footprintBytes;
        const memory = data.footprintBytes ??= { initial: value, peak: value, last: value, samples: 0 };
        memory.samples++;
        memory.peak = Math.max(memory.peak, value);
        memory.last = value;
      }
      data.cpuSeconds = p.cpuSeconds - data.initialCPU;
      data.gpuSeconds = data.initialGPU == null || p.gpuSeconds == null ? null : p.gpuSeconds - data.initialGPU;
      processes.set(p.pid, data);
    }
  }
  const graphics = events.find(e => e.kind === 'graphics-counts');
  return { start, finish, duration: ((finish ?? rows.at(-1)?.ms) - start) / 1000, frameGaps: distribution(gaps),
    musicRetries: musicRetries(rows),
    graphics: graphics && { total: graphics.total, overflow: graphics.overflow, groups: graphics.groups },
    samples: samples.length, hidden: samples.length - running.length, cells, visits,
    frameTiming: timing(samples, shots, start), endResources: resourceSample(running.at(-1), start),
    cdp: chromeStats(rows, events.find(e => e.kind === 'post-gc')),
    visibleChanges: received.filter(e => e.change.fraction > .02).length, imageComparisons: received.length,
    processes: [...processes.values()], freezes: rows.filter(e => e.kind === 'freeze' && e.reason !== 'hidden').length,
    ...assess(events) };
}

export const summarizeDirectory = folder => summarize(eventsOf(readFileSync(join(folder, 'events.ndjson'), 'utf8')));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const folder of process.argv.slice(2)) {
    const report = summarizeDirectory(folder);
    console.log(JSON.stringify(report, null, 2));
    if (report.exitCode) process.exitCode = report.exitCode;
  }
}
