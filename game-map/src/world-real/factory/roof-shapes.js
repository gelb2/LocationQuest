// 지붕 열 종류(설계 1.6의 roof.shape): flat gable hip shed vault dome mansard sawtooth pyramid hanok.
// flat·gable·hip·hanok은 지도가 이미 가진 코드(floor, gable·drawGable, tiledRoof)를 그대로 부르고, 나머지 여섯은 같은 바닥 면 쪼개기(GeometryBatch.floor)에
// 높이 함수를 얹어 만든다. 벽 끝의 틈은 높이만큼 벽 삼각형으로 막는다. worker에서도 돈다(DOM 없음).
import { drawGable, gable } from '../residential-roofs.js';
import { tiledRoof } from '../buildings.js';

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
    shape = 'pyramid';
  }
  const f = frameOf(ring), h = heightOf(shape, f, rise), step = shape === 'sawtooth' ? .45 : Math.max(.6, Math.min(2.5, Math.max(f.hl, f.hw) / 8));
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
  return { shed: Math.min(3.2, half * .35), vault: Math.min(3.5, half * .55), dome: Math.min(4.5, half * .8), pyramid: Math.min(3.4, half * .5), mansard: Math.min(3.2, half * .55), sawtooth: 1.8, gable: Math.min(2.8, half * .45), hip: Math.min(2.8, half * .4), hanok: Math.min(3, half * .5) }[shape] ?? 0;
}
