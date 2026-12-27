// node scripts/shaders.mjs <shaders-app/result.json> 로 첫 준비 구간의 자료를 모은다. 시간은 ms다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** 같은 시각에 여러 셰이더가 끝나기를 기다렸으면 한 번만 센다. */
export function span(intervals, low, high) {
  let total = 0, last = low;
  for (const [from, to] of intervals.filter(([a, b]) => a != null && b != null).sort(([a], [b]) => a - b)) {
    const end = Math.min(to, high);
    total += Math.max(0, end - Math.max(last, from));
    last = Math.max(last, end);
  }
  return total;
}

export function shaderSummary(events) {
  const find = name => events.find(row => row.event === name), list = name => events.filter(row => row.event === name).flatMap(row => row.rows);
  const ready = find('ready'), timing = find('timing'), codes = list('codes'), programs = list('programs'), waits = list('waits'), slow = list('slow');
  if (!ready || !timing || codes.length !== timing.sources || programs.length !== timing.made) throw new Error('셰이더 검사 기록이 빠졌습니다.');
  const source = new Map(codes.map(code => [code.id, code]));
  const rows = programs.map(row => {
    const vs = source.get(row.vertex?.source), fs = source.get(row.fragment?.source);
    if (!vs || !fs) throw new Error('셰이더 소스 번호가 없습니다. ' + row.id);
    return { ...row, name: fs.name || vs.name || fs.type || vs.type || '이름 없음', shape: [vs.shape, fs.shape].join('/'),
      pair: [vs.id, fs.id].join('/'), type: fs.type || vs.type };
  });
  const pending = rows.map(row => [row.pending, row.ready]);
  const gpu = waits.map(row => [row.start, row.end]);
  const points = ['작전 지도 준비 완료', '전투 물체 준비', '전투 셰이더 준비', '전투 평면도 준비 완료', '서울 비행 화면 제출'].map(label => [label, ready.marks[label]]);
  points.push(['투입 단추', ready.now], ['전투 3초', timing.now]);
  const stages = [], order = [[0, '준비 시작']];
  for (const [name, end] of points) {
    const from = order.at(-1)[0];
    if (end == null || end < from) throw new Error('구간 시각 오류 ' + name);
    const within = time => time >= from && time < end;
    const links = rows.filter(row => within(row.start));
    const draws = rows.filter(row => within(row.first?.[0]));
    const compiled = links.flatMap(row => [row.vertex, row.fragment]);
    const held = {};
    for (const [start, key, ms] of slow) if (within(start)) held[key] = (held[key] ?? 0) + ms;
    stages.push({ name, from, end, duration: end - from, linked: links.length, firstDraws: draws.length,
      compileMs: compiled.reduce((total, shader) => total + (shader.ms ?? 0), 0),
      pollMs: links.reduce((total, row) => total + (row.pollMs ?? 0), 0),
      linkMs: links.reduce((total, row) => total + row.ms, 0), drawMs: draws.reduce((total, row) => total + row.first[1], 0),
      pendingMs: span(pending, from, end), fenceMs: span(gpu, from, end), held });
    order.push([end, name]);
  }
  const names = {};
  for (const { name, start } of rows) if (start < ready.now) names[name] = (names[name] ?? 0) + 1;
  const start = rows.filter(row => row.start < ready.now);
  const after = events.filter(row => row.event === 'read').map(row => row.path);
  const sourceCounts = stage => new Set(start.map(row => row[stage].source)).size;
  const variants = key => new Set(start.map(row => JSON.stringify([row.context, row[key], row.bindings]))).size;
  const variant = variants('pair'), byShape = variants('shape');
  const byTime = slow.slice().sort((a, b) => b[2] - a[2]).slice(0, 12).map(([at, call, ms, id, context, drew, linked]) => ({
    at, call, ms, id, context, priorDraw: drew && [drew[0], at - drew[1]], priorLink: linked && [linked[0], at - linked[1]],
    name: rows.find(row => row.id === id)?.name,
  }));
  const contexts = [...new Set(start.map(row => row.context))];
  return { stages, contexts, byShape, vertex: sourceCounts('vertex'), fragment: sourceCounts('fragment'), variant, byTime, after, programs: start.length, pairs: new Set(start.map(row => row.pair)).size, shapes: new Set(start.map(row => row.shape)).size,
    used: start.filter(row => row.first?.[0] < ready.now).length, measured: start.filter(row => row.ready != null).length,
    names: Object.fromEntries(Object.entries(names).sort(([, a], [, b]) => b - a)), rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { events } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const { rows, ...result } = shaderSummary(events);
  console.log(JSON.stringify(result, null, 2));
}
