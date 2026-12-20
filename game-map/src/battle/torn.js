// 정본: [들이받기와 무너짐](../../../game-mode/README.md#들이받기와-무너짐)
// 층이 갈라진 자리의 단면: 들쭉날쭉 깨진 벽과 콘크리트 두께, 휜 철근, 안쪽의 칸막이벽과 기둥. 건물 원점 기준의 삼각형으로 만든다.
import { containsPoint } from '../mapped/polygon-coverage.js';

const concrete = [.2, .187, .168], inner = [[.3, .275, .225], [.24, .265, .235], [.32, .305, .275], [.22, .2, .18]], rust = [.1, .058, .04], dark = [.09, .085, .08];

class Shape {
  position = []; normal = []; uv = []; color = [];
  face(a, b, c, tone) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { this.position.push(...p); this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(0, 0); this.color.push(...tone); }
  }
  quad(a, b, c, d, tone, back = tone) { this.face(a, b, c, tone); this.face(a, c, d, tone); if (back) { this.face(a, c, b, back); this.face(a, d, c, back); } }
  get part() { const { position, normal, uv, color } = this; return { count: position.length / 3, position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv), color: new Float32Array(color) }; }
}
const toned = (tone, share) => tone.map(value => value * share);

/** `level` 높이에서 위(`way` 1)나 아래(-1)로 남은 깨진 벽. `inside` 가 참이면 칸막이벽과 기둥도 세운다. */
export function tornEdge({ ring, holes }, level, way, hue, random, floor, keep = () => true, inside = way > 0) {
  const out = new Shape(), reach = Math.min(2.3, floor * .72);
  /** 높이가 들쭉날쭉한 벽 한 줄. 바깥면, 안쪽 면, 깨진 윗면을 낸다. */
  const wall = (ax, az, bx, bz, tall, thick, front, back, bars) => {
    const span = Math.hypot(bx - ax, bz - az);
    if (span < .6) return;
    const dx = (bx - ax) / span, dz = (bz - az) / span, nx = dz, nz = -dx, steps = Math.max(2, Math.round(span / 1.25)), spots = [];
    // 몇 칸마다 크게 깨져 나가고, 그 사이는 잘게 이가 빠진다.
    let run = random() * 1.1;
    for (let i = 0; i <= steps; i++) { if (random() < .3) run = random() * random() * 1.5; const u = i === 0 || i === steps ? span * i / steps : span * (i + (random() - .5) * .7) / steps; spots.push([u, way * Math.max(.08, tall * Math.min(1, run * .62 + random() * .34))]); }
    const at = (u, off, y) => [ax + dx * u - nx * off, level + y, az + dz * u - nz * off];
    for (let i = 1; i < spots.length; i++) {
      const [u0, h0] = spots[i - 1], [u1, h1] = spots[i], mid = (u0 + u1) / 2;
      if (!keep(ax + dx * mid, az + dz * mid)) continue;
      const shade = .72 + random() * .4, near = .12, far = near + thick;
      out.quad(at(u0, near, 0), at(u1, near, 0), at(u1, near, h1), at(u0, near, h0), toned(front, shade));
      out.quad(at(u0, far, 0), at(u0, far, h0 * .9), at(u1, far, h1 * .9), at(u1, far, 0), toned(back, shade));
      out.quad(at(u0, near, h0), at(u1, near, h1), at(u1, far, h1 * .9), at(u0, far, h0 * .9), toned(concrete, .9 + random() * .5));
      if (bars && random() < bars) {
        const u = mid, off = near + thick / 2, long = way * (.7 + random() * 1.3), lean = (random() - .5) * 1.1, over = (random() - .3) * .8, w = .035, h = (h0 + h1) / 2 * .8;
        const base = at(u, off, h), bend = at(u + lean * .3, off - over * .3, h + long * .6), tip = at(u + lean, off - over, h + long * .85);
        for (const [p, q] of [[base, bend], [bend, tip]]) { out.quad([p[0] - dx * w, p[1], p[2] - dz * w], [p[0] + dx * w, p[1], p[2] + dz * w], [q[0] + dx * w, q[1], q[2] + dz * w], [q[0] - dx * w, q[1], q[2] - dz * w], rust); out.quad([p[0] - nx * w, p[1], p[2] - nz * w], [p[0] + nx * w, p[1], p[2] + nz * w], [q[0] + nx * w, q[1], q[2] + nz * w], [q[0] - nx * w, q[1], q[2] - nz * w], rust); }
      }
    }
  };
  for (const line of [ring, ...holes]) for (let i = 1; i < line.length; i++) wall(...line[i - 1], ...line[i], reach, .26, hue, inner[2], .42);
  if (!inside) return out.part;
  const shape = { ring, holes }, xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), w = Math.min(...xs), e = Math.max(...xs), n = Math.min(...zs), s = Math.max(...zs);
  const bay = Math.max(5.4, Math.sqrt((e - w) * (s - n) / 90)), open = (x, z) => containsPoint(shape, [x, z]) && keep(x, z);
  for (let x = w + bay * .5; x < e; x += bay) for (let z = n + bay * .5; z < s; z += bay) {
    if (!open(x, z)) continue;
    const tall = reach * (.35 + random() * .75), half = .28, tone = toned(concrete, .8 + random() * .4), [a, b, c, d] = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([u, v]) => [x + u, z + v]), top = [0, 1, 2, 3].map(() => level + tall * (.7 + random() * .4));
    [a, b, c, d].forEach((p, i, all) => { const q = all[(i + 1) % 4], j = (i + 1) % 4; out.quad([p[0], level - .8, p[1]], [p[0], top[i], p[1]], [q[0], top[j], q[1]], [q[0], level - .8, q[1]], tone); });
    out.quad([...[a[0], top[0], a[1]]], [d[0], top[3], d[1]], [c[0], top[2], c[1]], [b[0], top[1], b[1]], toned(concrete, 1.25), null);
    for (const [u, v] of [[-.2, -.2], [.2, .2], [-.2, .2]]) { const lean = [(random() - .5) * .7, (random() - .5) * .7], long = .6 + random() * .9, foot = level + tall * .7; out.quad([x + u - .035, foot, z + v], [x + u + .035, foot, z + v], [x + u + lean[0] + .035, foot + long, z + v + lean[1]], [x + u + lean[0] - .035, foot + long, z + v + lean[1]], rust); }
    for (const [tx, tz] of [[x + bay, z], [x, z + bay]]) if (random() < .5 && open(tx, tz) && open((x + tx) / 2, (z + tz) / 2)) wall(x, z, tx, tz, reach * 1.05, .14, inner[Math.floor(random() * 4)], inner[Math.floor(random() * 4)], .12);
  }
  return out.part;
}
/** 깨진 바닥판: 면마다 짙기가 다른 콘크리트. */
export function brokenFloor(floor, random) {
  const color = new Float32Array(floor.count * 3);
  for (let i = 0; i < floor.count; i += 3) { const share = .5 + random() * .55; for (let k = 0; k < 9; k++) color[i * 3 + k] = concrete[k % 3] * share; }
  return { count: floor.count, position: floor.position, normal: floor.normal, uv: floor.uv, color };
}
/** 윗덩이의 밑면: 아래를 보는 어두운 천장. */
export function underside(floor) {
  const { count, position } = floor, out = new Shape(), at = i => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];
  for (let i = 0; i < count; i += 3) out.face(at(i), at(i + 2), at(i + 1), dark);
  return out.part;
}
