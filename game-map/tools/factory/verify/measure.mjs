// 완성된 메시에서 높이·층수·윤곽·지붕·출입구·재질(마감 수)을 잰다. 대조표의 값은 여기서 보지 않는다(비교는 check.mjs).
import { area, centroidOf, closed, distToSegment, filled, mergeSegments, ringSegments } from './geom.mjs';

const VERTICAL = .05;
const isVertical = p => Math.abs(p.n[1]) < VERTICAL && p.area > 1e-6;

/** 세로 면이 땅 위에 그리는 선분(가장 먼 두 점). 방향은 바깥 법선의 왼쪽으로 돌린 쪽이라 바깥 둘레가 넓이 양수 방향이 된다. */
function trace(p) {
  const t = [-p.n[2], p.n[0]];
  const ts = p.pts.map(q => q[0] * t[0] + q[2] * t[1]);
  const lo = ts.indexOf(Math.min(...ts)), hi = ts.indexOf(Math.max(...ts));
  return [[p.pts[lo][0], p.pts[lo][2]], [p.pts[hi][0], p.pts[hi][2]]];
}

/** 선분이 링의 어느 벽 위에 놓였는지(3cm 안). */
function onRing(seg, ringSegs, tol) {
  return ringSegs.some(r => distToSegment(seg[0], r) <= tol && distToSegment(seg[1], r) <= tol);
}

function clusters(values, gap) {
  const v = [...values].sort((a, b) => a - b), out = [];
  for (const y of v) { if (out.length && y - out.at(-1).at(-1) <= gap) out.at(-1).push(y); else out.push([y]); }
  return out;
}

const KOREAN = { plinth: '기단', groundFloor: '1층', wall: '벽 몸통', windows: '창틀', glass: '창틀', bands: '창틀', entrance: '문과 차양', awning: '문과 차양', eave: '처마와 파라펫', parapet: '처마와 파라펫', roof: '지붕', signs: '간판', props: '배관과 실외기' };

/** 지붕 종류: 몸체 끝 높이 근처와 그 위의 위로 기운 면의 방향 수(1 = shed, 2 = gable, 3~5 = hip, 그 이상 = dome). 기운 면이 없으면 flat. */
export function roofKindOf(polys, wallTop) {
  const top = polys.filter(p => p.area > 1e-6 && Math.max(...p.pts.map(q => q[1])) >= wallTop - .5 && p.n[1] > .05 && p.n[1] < .985 && ['roof', 'eave', 'model'].includes(p.part));
  if (!top.length) return { shape: polys.some(p => p.part === 'roof' || p.part === 'model') ? 'flat' : 'none', slopes: 0 };
  const az = clusters(top.map(p => (Math.atan2(p.n[2], p.n[0]) * 180 / Math.PI + 360) % 360), 12);
  if (az.length > 1 && az[0][0] + 360 - az.at(-1).at(-1) <= 12) az.splice(0, 2, [...az.at(-1), ...az[0].map(v => v + 360)]);
  const n = az.length;
  return { shape: n === 1 ? 'shed' : n === 2 ? 'gable' : n <= 5 ? 'hip' : 'dome', slopes: n };
}

/** 일반 건물(buildParts의 결과)에서 잰 값. polys의 좌표는 건물 가운데 기준이고 origin을 더하면 조각 좌표다. */
export function measureGeneral(mesh, thresholds, kinds = []) {
  const { spec, built, polys, inspection } = mesh, origin = spec.origin;
  const shift = ([x, z]) => [x + origin[0], z + origin[1]];
  const vertical = polys.filter(isVertical);
  const wallParts = vertical.filter(p => p.part === 'wall' || p.part === 'groundFloor');
  const wallTop = Math.max(0, ...wallParts.map(p => Math.max(...p.pts.map(q => q[1]))));
  // 윤곽: 벽면 위(자기 윤곽의 변에서 3cm 안)에 놓인 벽 면의 선분을 합친다.
  const own = ringSegments([spec.ring]);
  const segs = wallParts.map(trace).filter(s => onRing(s, own, .03));
  const footprint = mergeSegments(segs).map(([a, b]) => [shift(a), shift(b)]);
  // 층: 위층 창 줄 수(창 유리의 높이 묶음)와 층띠 줄 수.
  const wallLow = Math.min(Infinity, ...polys.filter(p => p.part === 'wall').flatMap(p => p.pts.map(q => q[1])));
  const upperFrom = Number.isFinite(wallLow) ? wallLow - .05 : Infinity;
  const glass = vertical.filter(p => p.part === 'glass' && (p.pts[0][1] + p.pts[2][1]) / 2 >= upperFrom);
  const windowRows = Number.isFinite(wallLow) ? clusters(glass.map(p => +(p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length).toFixed(2)), thresholds.V2.rowGapM).length : 0;
  const bandLines = Number.isFinite(wallLow) ? clusters(vertical.filter(p => p.part === 'bands').map(p => +(p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length).toFixed(2)).filter(y => y >= upperFrom - .3 && y <= wallTop - .5), thresholds.V2.rowGapM).length : 0;
  const multi = Number.isFinite(wallLow);
  // 출입구: 문 유리(높이 2.0m, 바닥 0.15m)와 문 쪽 현관 지붕. 문 줄은 report의 변마다 doors.
  const doorGlass = vertical.filter(p => p.part === 'glass').filter(p => { const ys = p.pts.map(q => q[1]); return Math.abs(Math.min(...ys) - .15) < .06 && Math.abs(Math.max(...ys) - Math.min(...ys) - 2) < .06; });
  const doorEdges = [...new Set([...built.report.edges.map((e, i) => (e.doors > 0 ? i : -1)).filter(i => i >= 0), ...(Number.isInteger(built.report.entrance?.edge) && !(mesh.noDoor) ? [built.report.entrance.edge] : [])])];
  const spots = doorGlass.length ? doorGlass.map(p => { const xs = p.pts.map(q => q[0]), zs = p.pts.map(q => q[2]); return shift([xs.reduce((a, b) => a + b) / xs.length, zs.reduce((a, b) => a + b) / zs.length]); })
    : doorEdges.map(i => { const r = closed(spec.ring); return shift([(r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2]); });
  const doors = Math.max(doorGlass.length, doorEdges.length);
  const layers = (inspection.metrics.layers ?? []).length;
  // 벽 몸통의 마감: 벽 면(없으면 1층 벽)의 넓이가 가장 큰 마감 층.
  const bodyPolys = polys.filter(p => p.part === 'wall' && isVertical(p)), source = bodyPolys;   // 한 층 건물은 1층 벽이 상가 마감이라 몸통 마감을 따로 재지 않는다
  const share = new Map();
  for (const p of source) share.set(p.layer, (share.get(p.layer) ?? 0) + p.area);
  const top = [...share.entries()].sort((a, b) => b[1] - a[1])[0];
  const wallFinish = top ? kinds[top[0]]?.id ?? null : null;
  const parts = [...new Set(Object.entries(built.report.parts).filter(([, s]) => s.tris > 0).map(([name]) => KOREAN[name]).filter(Boolean))];
  // 메시 건전성: 좌표가 모두 유한한 수인가, 넓이 0인 삼각형이 있는가.
  let finite = true, flat = 0, tris = 0;
  for (const g of [built.facade, built.glass, built.signs, built.props]) {
    if (!g) continue;
    const position = g.attributes.position.array, index = g.index?.array;
    for (let i = 0; i < position.length; i++) if (!Number.isFinite(position[i])) { finite = false; break; }
    const count = index ? index.length / 3 : position.length / 9; tris += count;
    for (let t = 0; t < count; t++) {
      const [a, b, c] = index ? [index[3 * t], index[3 * t + 1], index[3 * t + 2]] : [3 * t, 3 * t + 1, 3 * t + 2];
      const ax = position[3 * b] - position[3 * a], ay = position[3 * b + 1] - position[3 * a + 1], az = position[3 * b + 2] - position[3 * a + 2];
      const bx = position[3 * c] - position[3 * a], by = position[3 * c + 1] - position[3 * a + 1], bz = position[3 * c + 2] - position[3 * a + 2];
      if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-9) flat++;
    }
  }
  return { wallTop, footprint, multi, curtain: spec.windows?.style === 'curtain', windowStyle: spec.windows?.style ?? null, windowRows, bandLines, doors, doorSpots: spots, roof: roofKindOf(polys, wallTop), wallFinish, materials: layers, parts, finite, degenerate: flat, triangles: tris, problems: inspection.problems };
}

/** 면 목록(모형)에서 잰 값: 몸체 끝 높이, 땅 위 투영 선분(훑어서 합친 구간 대신 면의 둘레), 삼각형 수. */
export function measureTriangles(tris, thresholds) {
  const vertical = tris.filter(isVertical);
  let wall = 0;
  for (const t of vertical) wall += t.area;
  // 벽 넓이의 99%가 그 아래에 드는 높이를 몸체 끝으로 본다(첨탑과 안테나는 넓이가 작아 빠진다).
  const byTop = vertical.map(t => [Math.max(...t.pts.map(q => q[1])), t.area]).sort((a, b) => a[0] - b[0]);
  let acc = 0, top = 0;
  for (const [y, a] of byTop) { acc += a; top = y; if (acc >= wall * .99) break; }
  const bodyTop = vertical.length ? top : Math.max(0, ...tris.flatMap(t => t.pts.map(q => q[1])));
  const maxTop = Math.max(0, ...tris.flatMap(t => t.pts.map(q => q[1])));
  return { bodyTop, maxTop, triangles: tris.length, wallArea: wall, finite: tris.every(t => t.pts.every(q => q.every(Number.isFinite))), degenerate: tris.filter(t => t.area < 1e-10).length };
}

/**
 * 모형의 땅 위 윤곽을 선분 목록으로. 세로 벽이 면 넓이의 30% 이상이면 벽이 땅에 그리는 선분(바깥 법선 기준 방향)을 쓰고,
 * 아니면 모든 면을 땅에 투영한 합집합의 계단 윤곽을 쓴다.
 */
export function projectedOutline(tris, lines = 240) {
  const all = tris.reduce((s, t) => s + t.area, 0), vertical = tris.filter(isVertical), wall = vertical.reduce((s, t) => s + t.area, 0);
  if (vertical.length && wall >= all * .3) {
    const segments = mergeSegments(vertical.map(trace));
    return { segments, center: filled(segments, lines).center, by: 'walls' };
  }
  const pts = tris.flatMap(t => t.pts.map(q => [q[0], q[2]]));
  if (!pts.length) return { segments: [], center: null, by: 'none' };
  const z0 = Math.min(...pts.map(p => p[1])), z1 = Math.max(...pts.map(p => p[1])), step = (z1 - z0) / lines || 1;
  const flat = tris.filter(t => !isVertical(t));
  const segments = [];
  for (let k = 0; k < lines; k++) {
    const z = z0 + (k + .5) * step, spans = [];
    for (const t of flat) {
      const ps = t.pts;
      if (Math.min(ps[0][2], ps[1][2], ps[2][2]) > z || Math.max(ps[0][2], ps[1][2], ps[2][2]) < z) continue;
      const xs = [];
      for (let i = 0; i < 3; i++) { const a = ps[i], b = ps[(i + 1) % 3]; if ((a[2] > z) !== (b[2] > z)) xs.push(a[0] + (z - a[2]) * (b[0] - a[0]) / (b[2] - a[2])); }
      if (xs.length >= 2) spans.push([Math.min(...xs), Math.max(...xs)]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const s of spans) { if (merged.length && s[0] <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], s[1]); else merged.push([...s]); }
    for (const [a, b] of merged) segments.push([[a, z - step / 2], [a, z + step / 2]], [[b, z + step / 2], [b, z - step / 2]]);
  }
  return { segments, center: filled(segments, lines).center, by: 'projection' };
}
export { area, centroidOf };
