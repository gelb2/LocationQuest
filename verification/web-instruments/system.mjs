// Adapted from verification/check-map-frames.mjs. macOS launches WebKit
// helpers under launchd. Match only this installation, excluding existing PIDs.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright-core';
import { traceGc } from './gc.mjs';
const run = promisify(execFile);
const command = async (file, args) => (await run(file, args, { timeout: 4000, maxBuffer: 8 << 20 })).stdout;
const webkitRoot = dirname(webkit.executablePath()) + '/';
const seconds = time => time.split(/[-:]/u).reverse().reduce((sum, part, i) => sum + Number(part) * [1, 60, 3600, 86400][i], 0);

export function processes(text, root, previous, engine, wk = webkitRoot) {
  const rows = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d:.-]+)\s+(.+)$/u);
    if (!m) continue;
    const [, pid, parent, rss, cpu, binary] = m;
    if (previous.has(+pid)) continue;
    const helper = engine === 'webkit' && binary.includes(wk);
    if (!helper && !/Chrome|Chromium|Playwright|WebKit|MiniBrowser|chrome|headless_shell/u.test(binary)) continue;
    const role = /GPU|Graphics/u.test(binary) ? 'gpu' : /Renderer|WebContent/u.test(binary) ? 'web'
      : /Networking/u.test(binary) ? 'network' : 'browser';
    rows.push({ pid: +pid, parent: +parent, rssKiB: +rss, cpuSeconds: seconds(cpu), role, helper });
  }
  const own = new Set([root]);
  let n;
  do {
    n = own.size;
    for (const r of rows) if (own.has(r.parent) || r.helper) own.add(r.pid);
  } while (own.size !== n);
  return rows.filter(r => own.has(r.pid));
}

export function gpuTimes(text, rows) {
  const ids = new Set(rows.map(r => r.pid)), totals = new Map();
  for (const block of text.split('+-o AGXDeviceUserClient').slice(1)) {
    const pid = Number(block.match(/"IOUserClientCreator" = "pid (\d+),/u)?.[1]);
    if (!ids.has(pid)) continue;
    for (const m of block.matchAll(/"accumulatedGPUTime"=(\d+)/gu)) totals.set(pid, (totals.get(pid) ?? 0) + +m[1] / 1e9);
  }
  return rows.map(r => ({ ...r, gpuSeconds: totals.get(r.pid) ?? null }));
}

export function footprints(rows, text) {
  let values;
  try { values = JSON.parse(text); } catch { /* Helper unavailable or stopped. */ }
  return rows.map(r => {
    const value = values?.[r.pid];
    return { ...r, footprintBytes: Number.isSafeInteger(value) && value >= 0 ? value : null };
  });
}

export async function sampleFootprints(rows) {
  if (!rows.length) return [];
  const script = fileURLToPath(new URL('./footprint.py', import.meta.url));
  const text = await command('python3', ['-B', script, ...rows.map(r => String(r.pid))]).catch(() => '');
  return footprints(rows, text);
}

export async function macMonitor(engine) {
  if (process.platform !== 'darwin') return null;
  const table = () => command('ps', ['-axww', '-o', 'pid=,ppid=,rss=,time=,comm=']);
  const previous = new Set((await table()).trim().split('\n').map(s => parseInt(s, 10)));
  const own = new Set();
  return {
    async sample({ memoryOnly = false } = {}) {
      const text = await table();
      const rows = processes(text, process.pid, previous, engine);
      for (const r of rows) own.add(r.pid);
      const measured = sampleFootprints(rows);
      if (memoryOnly) return { pids: await measured };
      const [gpu, pressure, memory] = await Promise.all([
        command('ioreg', ['-c', 'AGXDeviceUserClient', '-r', '-d', '1']).catch(() => ''),
        command('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']).catch(() => null),
        measured
      ]);
      return { pids: gpuTimes(gpu, memory), pressure: pressure === null ? null : Number(pressure), observerCpu: process.cpuUsage() };
    },
    async remaining() {
      const live = new Set((await table()).trim().split('\n').map(s => parseInt(s, 10)));
      return [...own].filter(pid => live.has(pid));
    }
  };
}

// No forced GC during a drive. A post-run before/after pair is opt-in.
export async function devTools(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  const metrics = async () => {
    const [{ metrics }, dom, heap] = await Promise.all([
      session.send('Performance.getMetrics'), session.send('Memory.getDOMCounters'), session.send('Runtime.getHeapUsage')
    ]);
    const stats = Object.fromEntries(metrics.filter(m => [
      'JSHeapUsedSize', 'JSHeapTotalSize', 'TaskDuration', 'ScriptDuration', 'LayoutDuration',
      'RecalcStyleDuration', 'ThreadTime', 'ProcessTime', 'Frames', 'Nodes', 'JSEventListeners'
    ].includes(m.name)).map(m => [m.name, m.value]));
    return { stats, dom, heap };
  };
  return {
    metrics,
    trace: () => traceGc(session),
    async collect() {
      const before = await metrics();
      await session.send('HeapProfiler.collectGarbage');
      return { before, after: await metrics() };
    }
  };
}
