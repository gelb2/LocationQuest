// 지붕 열 종류(설계 1.6의 roof.shape): flat gable hip shed vault dome mansard sawtooth pyramid hanok.
// flat·gable·hip·hanok은 지도가 이미 가진 코드(floor, gable·drawGable, tiledRoof)를 그대로 부르고, 나머지 여섯은 같은 바닥 면 쪼개기(GeometryBatch.floor)에
// 높이 함수를 얹어 만든다. 벽 끝의 틈은 높이만큼 벽 삼각형으로 막는다. worker에서도 돈다(DOM 없음).
import { drawGable, gable } from '../residential-roofs.js';
import { tiledRoof } from '../buildings.js';
import { triangulate } from '../geometry.js';

export const ROOF_SHAPES = ['flat', 'gable', 'hip', 'shed', 'vault', 'dome', 'mansard', 'sawtooth', 'pyramid', 'hanok'];

/** 윤곽의 가장 긴 변을 축으로 한 틀: 가운데, 축 단위 벡터, 가로 반폭 hl(축 방향)과 hw(축에 수직). */
function frameOf(ring) {
  let best = [0, 0];
  for (let i = 1; i < ring.length; i++) if (Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]) > Math.hypot(...best)) best = [ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]];
  const size = Math.hypot(...best) || 1, a = [best[0] / size, best[1] / size], b = [-a[1], a[0]];
  const along = ring.map(([x, z]) => x * a[0] + z * a[1]), across = ring.map(([x, z]) => x * b[0] + z * b[1]);
  const [l0, l1, w0, w1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  return { a, b, cl: (l0 + l1) / 2, cw: (w0 + w1) / 2, hl: Math.max(.5, (l1 - l0) / 2), hw: Math.max(.5, (w1 - w0) / 2) };
}

/** shape의 높이 함수(바닥에서 얼마나 올라가는지). */
function heightOf(shape, f, rise) {
  const u = ([x, z]) => (x * f.a[0] + z * f.a[1] - f.cl) / f.hl, v = ([x, z]) => (x * f.b[0] + z * f.b[1] - f.cw) / f.hw;
  switch (shape) {
    case 'shed': return p => rise * (v(p) + 1) / 2;
    case 'vault': return p => rise * Math.sqrt(Math.max(0, 1 - v(p) ** 2));
    case 'gable': return p => rise * (1 - Math.abs(v(p)));
    case 'dome': return p => rise * Math.sqrt(Math.max(0, 1 - u(p) ** 2 - v(p) ** 2));
    case 'pyramid': return p => rise * Math.max(0, 1 - Math.max(Math.abs(u(p)), Math.abs(v(p))));
    case 'mansard': return p => {
      // 아래 가장자리는 가파르고 위는 평평한 이중 경사: 가장자리까지 거리 d(0..1)가 .3 안이면 높이의 80%를 오른다.
      const d = Math.min(1 - Math.abs(u(p)), 1 - Math.abs(v(p))), band = .3;
      return rise * (d < band ? .8 * d / band : .8 + .2 * Math.min(1, (d - band) / .3));
    };
    case 'sawtooth': return p => { const t = ((p[0] * f.a[0] + p[1] * f.a[1] - f.cl) / 4.5) % 1; return rise * (t < 0 ? t + 1 : t); };
    default: return () => 0;
  }
}

/**
 * item의 지붕 한 종류를 그린다. y는 벽 끝 높이. tiles는 지붕 면을, ends는 지붕 밑으로 드러나는 벽 면을 칠할 PaintedBatch의 색 부분이다.
 * 돌려주는 값은 쓴 shape(그릴 수 없으면 'flat'과 이유)다.
 */
/** 반평면 a*U + b*V = c로 다각형(점 목록 [U, V, x, z])을 둘로 가른다. */
function splitBy(poly, a, b, c) {
  const pos = [], neg = [], side = p => a * p[0] + b * p[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    (sp >= 0 ? pos : neg).push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const t = sp / (sp - sq), cut = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t]; pos.push(cut); neg.push(cut); }
  }
  return [pos, neg].filter(s => s.length >= 3);
}

/**
 * 모임지붕을 오목한 윤곽에도 그린다: 윤곽의 긴 변 틀(가로 2hl, 세로 2hw)에 맞춘 네 경사면(h = s x min(hw - |V|, hl - |U|))을 윤곽 삼각형 위에 얹는다.
 * 삼각형을 면이 바뀌는 선(V = 0, U +- V = +- (hl - hw))에서 잘라 조각마다 한 평면에 두므로 기운 면이 네 방향뿐이다.
 */
function hipOver(item, y, f, rise, { tiles, ends }) {
  const s = rise / f.hw, c = f.hl - f.hw, UV = ([x, z]) => [x * f.a[0] + z * f.a[1] - f.cl, x * f.b[0] + z * f.b[1] - f.cw];
  const plane = (U, V) => [s * (f.hw - V), s * (f.hw + V), s * (f.hl - U), s * (f.hl + U)];
  const height = (U, V) => Math.min(...plane(U, V)), lines = [[0, 1, 0], [1, -1, c], [1, -1, -c], [1, 1, c], [1, 1, -c]];
  const { points, faces } = triangulate(item);
  for (const face of faces) {
    let pieces = [face.map(i => { const [U, V] = UV([points[i].x, points[i].y]); return [U, V, points[i].x, points[i].y]; })];
    for (const [a, b, k] of lines) pieces = pieces.flatMap(poly => splitBy(poly, a, b, k));
    for (const poly of pieces) {
      const mid = poly.reduce((m, p) => [m[0] + p[0] / poly.length, m[1] + p[1] / poly.length], [0, 0]), pl = plane(...mid), best = pl.indexOf(Math.min(...pl));
      const lift = p => [p[2], y + plane(p[0], p[1])[best], p[3]];
      for (let k = 2; k < poly.length; k++) tiles.triangle(lift(poly[0]), lift(poly[k - 1]), lift(poly[k]));
    }
  }
  for (let i = 1; i < item.ring.length; i++) {
    const p = item.ring[i - 1], q = item.ring[i], [Up, Vp] = UV(p), [Uq, Vq] = UV(q), cuts = [0, 1];
    for (const [a, b, k] of lines) { const sp = a * Up + b * Vp - k, sq = a * Uq + b * Vq - k; if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) cuts.push(sp / (sp - sq)); }
    cuts.sort((m, n) => m - n);
    for (let j = 1; j < cuts.length; j++) {
      const t0 = cuts[j - 1], t1 = cuts[j], at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], A = at(t0), B = at(t1), mid = UV(at((t0 + t1) / 2)), pl = plane(...mid), best = pl.indexOf(Math.min(...pl));
      const ha = plane(...UV(A))[best], hb = plane(...UV(B))[best];
      if (ha < .02 && hb < .02) continue;
      ends.triangle([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + hb, B[1]]);
      if (ha > .02) ends.triangle([A[0], y, A[1]], [B[0], y + hb, B[1]], [A[0], y + ha, A[1]]);
    }
  }
  void height;
}

export function drawRoof(shape, item, y, rise, { tiles, ends, flatBatch }) {
  if (shape === 'flat' || !ROOF_SHAPES.includes(shape)) { flatBatch.floor(item, () => y); return { shape: 'flat' }; }
  const ring = item.ring.slice(0, -1);
  if (shape === 'gable') {
    const ridge = gable({ ...item, followRidge: true });
    if (ridge) { drawGable({ ...item, baseY: y - item.heightM, heightM: item.heightM }, { ...ridge, rise: Math.min(rise, ridge.rise * 1.2) }, tiles, ends); return { shape }; }
  }
  if (shape === 'hip' || shape === 'hanok') {
    const hip = tiledRoof({ ...item, roof: 'pitched' });
    if (hip) {
      for (const { a, b, top, end, rise: pitch } of hip) {
        const lift = rise || pitch, [p, q, r, s] = [[a, 0], [b, 0], [top, lift], [end, lift]].map(([[x, z], l]) => [x, y + l, z]);
        tiles.triangle(p, q, r);
        if (top !== end) tiles.triangle(q, s, r);
      }
      return { shape };
    }
    // 오목하거나 도형이 여럿이라 tiledRoof가 못 덮으면 윤곽의 긴 변 틀에 맞춘 네 경사면을 삼각형 위에 얹는다(네 방향뿐이라 모임으로 읽힌다).
    hipOver(item, y, frameOf(ring), rise || riseOf('hip', item), { tiles, ends });
    return { shape: 'hip' };
  }
  const f = frameOf(ring), h = heightOf(shape, f, rise);
  if (shape === 'gable' || shape === 'shed') {
    // 두 경사면(shed는 한 면)은 평면이라 쪼갤 필요가 없다. 삼각형을 용마루 선(가로 0)에서 잘라 면마다 삼각형이 한 평면에만 놓이게 하면
    // 용마루를 가로지르는 모서리 삼각형이 생기지 않는다(검증이 기운 면의 방향 수로 맞배를 가린다).
    const v = ([x, z]) => (x * f.b[0] + z * f.b[1] - f.cw) / f.hw, lift = p => [p[0], y + h(p), p[1]];
    const { points, faces } = triangulate(item);
    const clip = poly => {
      if (shape === 'shed') return [poly];
      const sides = [[], []];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], va = v(a), vb = v(b);
        sides[va >= 0 ? 0 : 1].push(a);
        if ((va > 0 && vb < 0) || (va < 0 && vb > 0)) { const t = va / (va - vb), cut = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; sides[0].push(cut); sides[1].push(cut); }
      }
      return sides.filter(s => s.length >= 3);
    };
    for (const face of faces) for (const poly of clip(face.map(i => [points[i].x, points[i].y]))) for (let k = 2; k < poly.length; k++) tiles.triangle(lift(poly[0]), lift(poly[k - 1]), lift(poly[k]));
    for (let i = 1; i < item.ring.length; i++) {
      const p = item.ring[i - 1], q = item.ring[i], vp = shape === 'gable' ? v(p) : 1, vq = shape === 'gable' ? v(q) : 1, stops = [p];
      if ((vp > 0 && vq < 0) || (vp < 0 && vq > 0)) { const t = vp / (vp - vq); stops.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      stops.push(q);
      for (let k = 1; k < stops.length; k++) {
        const a = stops[k - 1], b = stops[k], ha = h(a), hb = h(b);
        if (ha < .02 && hb < .02) continue;
        ends.triangle([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + hb, b[1]]);
        if (ha > .02) ends.triangle([a[0], y, a[1]], [b[0], y + hb, b[1]], [a[0], y + ha, a[1]]);
      }
    }
    return { shape };
  }
  const step = shape === 'sawtooth' ? .45 : Math.max(.6, Math.min(2.5, Math.max(f.hl, f.hw) / 8));
  tiles.floor(item, (x, z) => y + h([x, z]), step);
  // 벽 끝의 틈: 둘레를 step 간격으로 나눠 바닥 높이에서 지붕 높이까지 벽 삼각형을 친다.
  for (let i = 1; i < item.ring.length; i++) {
    const [x0, z0] = item.ring[i - 1], [x1, z1] = item.ring[i], span = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(span / step));
    for (let k = 0; k < n; k++) {
      const p = [x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n], q = [x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n], hp = h(p), hq = h(q);
      if (hp < .02 && hq < .02) continue;
      const A = [p[0], y, p[1]], B = [q[0], y, q[1]], C = [q[0], y + hq, q[1]], D = [p[0], y + hp, p[1]];
      ends.triangle(A, B, C);
      if (hp > .02) ends.triangle(A, C, D);
    }
  }
  return { shape };
}

/** 한 지붕 모양의 오르는 높이: 짧은 변의 절반의 경사. */
export function riseOf(shape, item) {
  const f = frameOf(item.ring.slice(0, -1)), half = Math.min(f.hl, f.hw);
  // 기운 면은 경사 13.5도(법선 y 0.972) 아래로 내려가지 않게 한다: 넓은 건물에서도 평지붕으로 읽히지 않는다.
  const least = half * .24;
  return { shed: Math.min(4.5, half * .6), vault: Math.min(3.5, half * .55), dome: Math.min(4.5, half * .8), pyramid: Math.max(Math.min(3.4, half * .5), least), mansard: Math.max(Math.min(3.2, half * .55), least), sawtooth: 1.8, gable: Math.max(Math.min(2.8, half * .45), least), hip: Math.max(Math.min(2.8, half * .4), least), hanok: Math.max(Math.min(3, half * .5), least) }[shape] ?? 0;
}
