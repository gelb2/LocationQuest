// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// 가늘고 긴 동체, 펼친 곧은 주익, 네 꼬리날개, 배 밑 흡입구. 앞은 +z, 길이는 1 이고 전투를 준비할 때 한 번만 만든다.
import * as T from 'three';
import { sheet } from './salvo-paint.js';

/** 동체의 옆선: 앞뒤 자리와 반지름. `edge` 는 빛이 끊기는 모서리다. */
export const hullLine = [
  [.5, 0], [.4965, .0105], [.488, .0205], [.472, .0315], [.448, .0415], [.415, .0492], [.372, .0538], [.32, .055],
  [.316, .0528, 'edge'], [.311, .0528, 'edge'], [.307, .055, 'edge'], [.1, .055], [-.2, .055], [-.3, .0535], [-.37, .0475], [-.43, .0385, 'edge'],
  [-.434, .0415, 'edge'], [-.462, .0385, 'edge'], [-.462, .0315, 'edge'],
];
export const nozzle = -.462, body = .055;
const around = 18;

function builder() {
  const position = [], normal = [], uv = [];
  const put = (p, n, t) => { position.push(...p); normal.push(...n); uv.push(...t); };
  const triangle = (a, b, c, na, nb, nc, ta, tb, tc) => { put(a, na, ta); put(b, nb, tb); put(c, nc, tc); };
  const facing = (a, b, c) => {
    const x = b.map((v, i) => v - a[i]), y = c.map((v, i) => v - a[i]);
    const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], long = Math.hypot(...n) || 1;
    return n.map(v => v / long);
  };
  /** 네 점을 돌아가며 받는 평평한 면. `ts` 는 점마다의 그림 자리다. */
  function flat(points, ts) {
    const n = facing(points[0], points[1], points[2]);
    triangle(points[0], points[1], points[2], n, n, n, ts[0], ts[1], ts[2]);
    if (points.length > 3) triangle(points[0], points[2], points[3], n, n, n, ts[0], ts[2], ts[3]);
  }
  return { position, normal, uv, triangle, flat };
}
/** 그림판의 칸 안에서 가로세로 0~1 의 자리. */
const place = ([x, y, wide, high]) => (u, v) => [(x + u * wide) / sheet.size, 1 - (y + v * high) / sheet.size];

function fuselage({ triangle }) {
  const at = place(sheet.hull), last = hullLine.length - 1, front = hullLine[0][0], long = front - nozzle;
  const slope = hullLine.slice(1).map(([z, r], i) => {
    const dz = z - hullLine[i][0], dr = r - hullLine[i][1], n = Math.hypot(dz, dr) || 1;
    return [-dz / n, dr / n];
  });
  const lean = (i, part) => {
    if (!i) return [0, 1];
    if (i === last || hullLine[i][2]) return slope[part];
    const r = slope[i - 1][0] + slope[i][0], z = slope[i - 1][1] + slope[i][1], n = Math.hypot(r, z) || 1;
    return [r / n, z / n];
  };
  for (let i = 0; i < last; i++) {
    const [z0, r0] = hullLine[i], [z1, r1] = hullLine[i + 1], n0 = lean(i, i), n1 = lean(i + 1, i);
    const u0 = (front - z0) / long, u1 = (front - z1) / long;
    for (let k = 0; k < around; k++) {
      // 그림의 이음은 배 밑에 둔다.
      const v0 = k / around, v1 = (k + 1) / around, a = v0 * Math.PI * 2 - Math.PI / 2, b = v1 * Math.PI * 2 - Math.PI / 2;
      const on = (r, z, way) => [r * Math.cos(way), r * Math.sin(way), z], out = ([r, z], way) => [r * Math.cos(way), r * Math.sin(way), z];
      const p00 = on(r0, z0, a), p01 = on(r0, z0, b), p10 = on(r1, z1, a), p11 = on(r1, z1, b);
      const m00 = out(n0, a), m01 = out(n0, b), m10 = out(n1, a), m11 = out(n1, b);
      triangle(p00, p10, p11, m00, m10, m11, at(u0, v0), at(u1, v0), at(u1, v1));
      if (r0 > 0) triangle(p00, p11, p01, m00, m11, m01, at(u0, v0), at(u1, v1), at(u0, v1));
    }
  }
}

/** 노즐 속의 불. 살짝 들어간 원판이고 그림의 불 칸을 쓴다. */
function burner({ triangle }) {
  const at = place(sheet.fire), r = hullLine.at(-1)[1], back = [0, 0, -1];
  for (let k = 0; k < around; k++) {
    const a = k / around * Math.PI * 2, b = (k + 1) / around * Math.PI * 2;
    const p = way => [Math.cos(way) * r, Math.sin(way) * r, nozzle], t = way => at(.5 + .5 * Math.cos(way), .5 + .5 * Math.sin(way));
    triangle([0, 0, nozzle + .012], p(b), p(a), back, back, back, at(.5, .5), t(b), t(a));
  }
}

/**
 * 가운데가 도톰한 날개 한 장. `root`·`tip` 은 [몸에서의 거리, 앞, 뒤, 두께의 반], `turn` 은 몸 둘레의 방향이다.
 * 윗면과 아랫면을 앞뒤 두 폭으로 나눠 날의 빛이 갈린다.
 */
function wing({ flat }, area, root, tip, turn, drop = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), at = place(area);
  const p = (away, high, z) => [away * c - high * s, away * s + high * c + drop, z];
  const rib = ([away, from, to, thick]) => {
    const mid = from + (to - from) * .38;
    return { front: p(away, 0, from), top: p(away, thick, mid), low: p(away, -thick, mid), back: p(away, 0, to) };
  };
  const a = rib(root), b = rib(tip), v = [0, .38, 1];
  flat([a.front, b.front, b.top, a.top], [at(0, v[0]), at(1, v[0]), at(1, v[1]), at(0, v[1])]);
  flat([a.top, b.top, b.back, a.back], [at(0, v[1]), at(1, v[1]), at(1, v[2]), at(0, v[2])]);
  flat([a.front, a.low, b.low, b.front], [at(0, v[0]), at(0, v[1]), at(1, v[1]), at(1, v[0])]);
  flat([a.low, a.back, b.back, b.low], [at(0, v[1]), at(0, v[2]), at(1, v[2]), at(1, v[1])]);
  flat([b.front, b.low, b.back, b.top], [at(1, v[0]), at(1, v[1]), at(1, v[2]), at(1, v[1])]);
}

/** 앞뒤로 이어지는 네모 단면 덩어리. 단면은 [z, 반너비, 아래, 위]. 앞면은 `mouth` 칸으로 칠한다. */
function duct({ flat }, area, rings, mouth) {
  const at = place(area), first = rings[0][0], long = first - rings.at(-1)[0];
  const corners = ([z, half, low, high]) => [[half, high, z], [-half, high, z], [-half, low, z], [half, low, z]];
  for (let i = 0; i + 1 < rings.length; i++) {
    const a = corners(rings[i]), b = corners(rings[i + 1]), u0 = (first - rings[i][0]) / long, u1 = (first - rings[i + 1][0]) / long;
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      flat([a[k], b[k], b[n], a[n]], [at(u0, k % 2), at(u1, k % 2), at(u1, 1 - k % 2), at(u0, 1 - k % 2)]);
    }
  }
  const face = place(mouth ?? area), end = corners(rings.at(-1));
  flat(corners(rings[0]), [face(1, 0), face(0, 0), face(0, 1), face(1, 1)]);
  flat([end[0], end[3], end[2], end[1]], [at(1, 0), at(1, 1), at(.9, 1), at(.9, 0)]);
}

export function salvoGeometry() {
  const made = builder();
  fuselage(made);
  burner(made);
  // 주익은 몸통 허리에서 곧게 펴진다.
  for (const turn of [0, Math.PI]) {
    const sign = turn ? -1 : 1;
    wing(made, sheet.wing, [.046, .082, -.036, .0075], [.315, .046, -.032, .0036], turn, .006 * sign * sign);
  }
  for (let i = 0; i < 4; i++) wing(made, sheet.fin, [.036, -.318, -.414, .0062], [.158, -.362, -.424, .003], Math.PI * (.25 + .5 * i));
  duct(made, sheet.duct, [[-.052, .0265, -.103, -.05], [-.1, .0285, -.1015, -.047], [-.19, .026, -.088, -.044], [-.29, .013, -.057, -.04]], sheet.mouth);
  // 등줄기의 배선 덮개
  duct(made, sheet.spine, [[.268, .005, .05, .0585], [.244, .0085, .05, .0625], [-.25, .0085, .05, .0625], [-.285, .005, .048, .0555]]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(made.position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(made.normal, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(made.uv, 2));
  return geometry;
}
