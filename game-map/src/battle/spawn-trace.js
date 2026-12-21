// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
const size = 8192, mask = size - 1;
const uploads = ['bufferData', 'bufferSubData', 'texImage2D', 'texStorage2D', 'linkProgram'];
const cpuStages = ['wave', 'roster', 'planPositions', 'spawn', 'ground', 'tree', 'pool', 'lod', 'collect', 'batches', 'tileCompile', 'gunCamera', 'film'];
const fields = ['at', 'ms', 'failed', ...uploads, ...cpuStages, 'gpuMs'];
const rounded = value => +value.toFixed(3);

export function spawnTrace(renderer) {
  const gl = renderer.getContext(), canvas = renderer.domElement;
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const rows = Object.fromEntries(fields.map(name => [name, new Float64Array(size)]));
  rows.gpuMs.fill(-1);
  const changes = [], seen = new Set(), faults = [], modelSteps = {}, restore = [];
  const queries = ext ? Array.from({ length: 8 }, () => ({ query: gl.createQuery(), frame: -1 })).filter(item => item.query) : [];
  let frame = -1, last, active, lost = false;
  const add = (name, value) => { if (frame >= 0) rows[name][frame & mask] += value; };
  for (const name of uploads) {
    const original = gl[name], own = Object.hasOwn(gl, name);
    gl[name] = function (...args) { add(name, 1); return original.apply(this, args); };
    restore.push(() => { if (own) gl[name] = original; else delete gl[name]; });
  }
  const fault = (kind, detail = '') => { if (faults.length < 64) faults.push({ frame, kind, detail }); };
  const contextLost = () => { lost = true; fault('contextLost'); };
  canvas.addEventListener('webglcontextlost', contextLost);
  const oldShaderError = renderer.debug.onShaderError;
  renderer.debug.onShaderError = (...args) => {
    fault('shaderError');
    if (oldShaderError) oldShaderError(...args);
    else console.error('전투 셰이더 링크 오류', gl.getProgramInfoLog(args[1]));
  };

  function report() {
    const first = Math.max(0, frame - size + 1);
    const recent = rows.ms, intervals = [];
    for (let i = first; i < frame; i++) if (recent[i & mask] > 0) intervals.push(recent[i & mask]);
    intervals.sort((a, b) => a - b);
    return {
      fields: fields.slice(), timeOrigin: performance.timeOrigin, p95: intervals.length ? rounded(intervals[Math.ceil(intervals.length * .95) - 1]) : null,
      gpuTimer: !!ext, faults: faults.slice(), modelSteps: structuredClone(modelSteps),
      windows: changes.filter(event => event.frame >= first).map(event => {
        const from = Math.max(first, event.frame - 30), to = Math.min(frame - 1, event.frame + 60);
        const frames = [], sums = Object.fromEntries(uploads.map(name => [name, 0]));
        let max = 0, over25 = 0, over33 = 0, consecutive = 0, failed = 0, previous = 0;
        for (let i = from; i <= to; i++) {
          const slot = i & mask, ms = recent[slot];
          frames.push(fields.map(name => rounded(rows[name][slot])));
          max = Math.max(max, ms); over25 += Number(ms > 25); over33 += Number(ms > 33.3);
          consecutive += Number(ms > 25 && previous > 25); previous = ms;
          failed += rows.failed[slot];
          for (const name of uploads) sums[name] += rows[name][slot];
        }
        return { ...event, units: event.units.slice(), from, complete: from === event.frame - 30 && to === event.frame + 60 && frames.every(row => row[1] > 0),
          max: rounded(max), over25, over33, consecutive, failed, uploads: sums, frames };
      }),
    };
  }
  return {
    frame(now) {
      if (frame >= 0 && last !== undefined) rows.ms[frame & mask] = now - last;
      last = now; frame++;
      const slot = frame & mask;
      for (const name of fields) rows[name][slot] = name === 'gpuMs' ? -1 : 0;
      rows.at[slot] = now;
      if (!queries.length || lost) return;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      for (const item of queries) {
        if (item.frame === -1 || !gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)) continue;
        if (!disjoint && item.frame >= frame - size + 1) rows.gpuMs[item.frame & mask] = gl.getQueryParameter(item.query, gl.QUERY_RESULT) / 1e6;
        item.frame = -1;
      }
      if (disjoint) for (const item of queries) if (item.frame >= 0) item.frame = -Infinity;
    },
    pause() { last = undefined; },
    beginGpu() {
      if (lost || !queries.length) return;
      active = queries.find(item => item.frame === -1);
      if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active.query);
    },
    endGpu() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      active.frame = frame; active = undefined;
    },
    cost(name, start) { add(name, performance.now() - start); },
    fail() { add('failed', 1); },
    spawn(spec, wave, group) {
      if (frame < 0) return;
      const first = !seen.has(spec.id);
      seen.add(spec.id);
      let event = changes.at(-1);
      if (event?.frame !== frame || event.wave !== wave || event.group !== group) {
        if (changes.length === 160) changes.shift();
        changes.push(event = { frame, wave, group, units: [] });
      }
      event.units.push({ kind: spec.id, first });
    },
    step(spec, stage, start) {
      const byStage = modelSteps[spec.id] ??= {};
      const item = byStage[stage] ??= { count: 0, max: 0, total: 0 };
      const ms = performance.now() - start;
      item.count++; item.max = Math.max(item.max, ms); item.total += ms;
    },
    report,
    dispose() {
      canvas.removeEventListener('webglcontextlost', contextLost);
      renderer.debug.onShaderError = oldShaderError;
      for (const undo of restore) undo();
      for (const { query } of queries) gl.deleteQuery(query);
    },
  };
}
