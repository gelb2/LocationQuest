// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 숭례문이 무너질 때 자르는 모형. 서 있는 모형(hanok.js, 삼각형 142,826개)과 같은 치수·돌 배치·색을 쓰고,
// 돌은 앞면 한 장, 기둥·보·마루는 면만 남겨 명소 모형의 꼭짓점 상한(battle/models.js 의 landmarkRoom) 안에 전부 담는다.
// three 의 도형·재질 객체를 만들지 않는다. 만들면 UUID 가 Math.random 을 써서 지도 조각의 난수 차례가 바뀐다.
import { BufferAttribute, Color, ShapeUtils, Vector2 } from 'three';
import { coursed, green, lime, noise, red, rock, roofShape, stoneCorners, tile } from './gate-shapes.js';

const dull = .92;
// 짧은 돌(길이가 평균의 이 배수 아래)은 다음 돌과 한 장으로 잇고, 띠 한 장에는 돌을 `run` 개까지 담는다. 삼각형을 상한 안에 넣는 값이다.
const join = .75, run = 10;

function mesher() {
  const position = [], normal = [], color = [], finish = [], index = [], tones = new Map(), tone = new Color();
  const toneOf = hex => {
    if (!tones.has(hex)) tones.set(hex, tone.set(hex).toArray());
    return tones.get(hex);
  };
  /** 볼록한 다각형 한 장. 꼭짓점 순서가 앞면을 정한다. */
  function face(points, hex, rough = dull) {
    const [a, b, c] = points, d = points[3] ?? c, start = position.length / 3;
    // 네 귀가 한 평면이 아니어도 되도록 두 대각선으로 방향을 구한다.
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = points.length > 3 ? [d[0] - b[0], d[1] - b[1], d[2] - b[2]] : [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const n = points.length > 3 ? [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      : [(b[1] - a[1]) * u[2] - (b[2] - a[2]) * u[1], (b[2] - a[2]) * u[0] - (b[0] - a[0]) * u[2], (b[0] - a[0]) * u[1] - (b[1] - a[1]) * u[0]];
    const size = Math.hypot(...n) || 1, [r, g, bl] = toneOf(hex);
    for (const point of points) { position.push(...point); normal.push(n[0] / size, n[1] / size, n[2] / size); color.push(r, g, bl); finish.push(rough, 0, 0); }
    for (let i = 2; i < points.length; i++) index.push(start, start + i - 1, start + i);
  }
  /** [너비, 높이, 깊이] 의 모 없는 상자. `roll` 은 z 축으로 기울인 각이다. `hidden` 에 적은 축(x 0, z 2)의 두 면은 다른 것에 묻혀 놓지 않는다. */
  function box([w, h, d], [x, y, z], hex, roll = 0, hidden) {
    const cos = Math.cos(roll), sin = Math.sin(roll), at = (i, j, k) => [x + i * w / 2 * cos - j * h / 2 * sin, y + i * w / 2 * sin + j * h / 2 * cos, z + k * d / 2];
    for (const s of [-1, 1]) {
      if (hidden !== 0) face([at(s, -1, s), at(s, -1, -s), at(s, 1, -s), at(s, 1, s)], hex);
      if (hidden !== 2) face([at(-s, -1, s), at(s, -1, s), at(s, 1, s), at(-s, 1, s)], hex);
      face([at(-1, s, s), at(1, s, s), at(1, s, -s), at(-1, s, -s)], hex);
    }
  }
  /** 격자의 점을 이은 면. */
  function skin(grid, hex) {
    for (let row = 1; row < grid.length; row++) for (let at = 1; at < grid[0].length; at++) face([grid[row - 1][at - 1], grid[row - 1][at], grid[row][at], grid[row][at - 1]], hex);
  }
  const attribute = values => new BufferAttribute(new Float32Array(values), 3);
  return {
    face, box, skin,
    build: () => ({ attributes: { position: attribute(position), normal: attribute(normal), color: attribute(color), finish: attribute(finish) }, index: new Uint32Array(index) }),
  };
}

/**
 * 돌 앞면. 돌을 한 장씩 그리면 상한을 넘는다. 이어 놓인 돌 `run` 개를 긴 띠 한 장으로 깔고 하나 걸러 한 장을 다른 색으로 덧댄다.
 * 색이 바뀌는 자리가 서 있는 돌의 이음매이고, 켜 사이의 줄눈은 그대로 비워 둔다. `bottom` 아래에 묻힌 켜는 놓지 않는다.
 */
function stones(out, at, along, [low, high], bottom, { tall = .36, long = .62, colors = rock, seed = 0, out: proud = .06, skip, join: joined = join }) {
  const held = [];
  const pick = key => Math.floor(noise(key, 5) * colors.length), face = ({ corners, depth }, hex) => out.face(corners.map(([px, py]) => at(px, py, depth)), hex);
  function lay() {
    if (!held.length) return;
    const first = held[0].corners, last = held.at(-1).corners, base = pick(held[0].key);
    face({ corners: [first[0], last[1], last[2], first[3]], depth: proud * .4 }, colors[base]);
    for (let i = 1; i < held.length; i += 2) {
      const own = pick(held[i].key);
      face(held[i], colors[own === base ? (own + 3) % colors.length : own]);
    }
    held.length = 0;
  }
  let row, reached;
  coursed(along, [low, high], { tall, long, skip, seed, join: joined }, (x, end, y, next, key) => {
    if (next < bottom) return;
    if (held.length === run || y !== row || x !== reached) lay();
    row = y; reached = end;
    held.push({ corners: stoneCorners(x, end, y, next, key, tall), depth: proud * (.45 + .75 * noise(key, 9)), key });
  });
  lay();
}

function body(out, { long, wide, arch: [open, tallest] }, bottoms) {
  const half = open / 2, spring = tallest - half, top = Math.max(5.2, tallest + 1.5), l = long + 1.3, w = wide + 1.2, ring = half + .62;
  const bed = '#6a6358', blocks = ['#c9c0ad', '#b7ad99', '#cfc7b5'];
  const inArch = (x, y, more) => Math.abs(x) < half + more && (y < spring || Math.hypot(x, y - spring) < half + more);
  const curve = steps => Array.from({ length: steps + 1 }, (_, step) => { const angle = Math.PI * step / steps; return [Math.cos(angle) * half, spring + Math.sin(angle) * half]; });
  for (const [side, turn] of [1, -1].entries()) {
    const at = (x, y, proud) => [x * turn, y, (w + proud) * turn];
    // 돌 뒤의 바탕. 홍예 자리는 비운다.
    const outline = [[-l, -2.5], [l, -2.5], [l, top], [-l, top]].map(([x, y]) => new Vector2(x, y));
    const hole = [[half, -2.4], ...curve(14), [-half, -2.4]].map(([x, y]) => new Vector2(x, y));
    const faces = ShapeUtils.triangulateShape(outline, [hole]), points = [...outline, ...hole];
    for (const corners of faces) out.face(corners.map(i => at(points[i].x, points[i].y, 0)), bed);
    out.skin([-2.5, top].map(y => [-w, w].map(z => [l * turn, y, z])), bed);
    stones(out, at, [-l, l], [-1.2, top], bottoms[side], { skip: (x, y) => inArch(x, y, ring - half + .1), seed: turn + 2 });
    // 홍예의 쐐기돌과 받침돌.
    for (let wedge = 0; wedge < 13; wedge++) {
      const [a, b] = [wedge + .03, wedge + .97].map(step => Math.PI * step / 13), spot = (angle, r, proud) => at(Math.cos(angle) * r, spring + Math.sin(angle) * r, proud);
      out.face([spot(a, half, .16), spot(a, half + .62, .13), spot(b, half + .62, .13), spot(b, half, .16)], blocks[wedge * 5 % 3]);
    }
    for (const way of [1, -1]) for (let block = 0, y = -1.2; y < spring; block++) {
      const next = Math.min(spring, y + [.85, .7, .95][block % 3]);
      if (next > bottoms[side]) {
        const [a, b] = [way * half, way * (half + .64)].sort((p, q) => p - q), hex = blocks[(block + (way > 0 ? 1 : 0)) % 3];
        out.face([at(a, y, .17), at(b, y, .17), at(b, next - .025, .17), at(a, next - .025, .17)], hex);
        out.face([at(way * half, y, -.17), at(way * half, y, .17), at(way * half, next - .025, .17), at(way * half, next - .025, -.17)], hex);
      }
      y = next;
    }
    // 통로 안으로 접힌 문짝.
    for (const way of [1, -1]) out.box([.12, tallest * .86, half * 1.9], at(way * (half - .10), tallest * .42, -half - .8), '#5a3324');
    // 벽돌 여장: 켜의 높이는 서 있는 것과 같고, 벽돌은 셋씩 이어 놓는다.
    const edge = (x, y, proud) => [x * turn, y, (w - .15 + proud) * turn];
    out.box([l * 2, 1.15, .42], edge(0, top + .57, -.2), '#c9c3b5');
    stones(out, edge, [-l, l], [top + .05, top + 1.1], -Infinity, { tall: .115, long: 2.1, colors: ['#6c6a66', '#787672', '#605e5b', '#84817b'], out: .025, seed: 7 + turn, join: 0 });
    for (let x = 1.1; x < l; x += 2.2) for (const way of [1, -1]) out.face([[-.15, -.15], [.15, -.15], [.15, .15], [-.15, .15]].map(([dx, dy]) => edge(way * x + dx, top + .5 + dy, .036)), '#17150f');
    out.box([l * 2 + .1, .09, .86], edge(0, top + 1.2, -.2), '#55585a');
    out.box([l * 2, .10, .34], edge(0, top + 1.29, -.2), '#4a4d4f');
    // 짧은 두 옆면.
    const flank = (x, y, proud) => [(l + proud) * turn, y, -x * turn];
    stones(out, flank, [-w, w], [-1.2, top], bottoms[2 + side], { seed: 20 + turn });
  }
  out.skin([w, w / 2, 0, -w / 2, -w].map(z => [[half, -2.5], ...curve(12), [-half, -2.5]].map(([x, y]) => [x, y, z])), '#8d8271');
  out.box([l * 2 - .3, .12, w * 2 - .3], [0, top - .02, 0], '#a09a8d');
  return top;
}

function roof(out, long, wide, y, plain) {
  const shape = roofShape(long, wide, y), { rise, ridge, reachAt, level, front, side } = shape;
  const rows = [0, .12, .3, .55, .78, 1], under = [0, .2, .5, 1], across = Array.from({ length: 13 }, (_, at) => at / 6 - 1);
  for (const turn of [1, -1]) {
    const flip = ([x, h, z]) => [x * turn, h, z * turn];
    for (const [lift, hex, steps] of [[0, tile, rows], [-.17, '#4d2a20', under]]) {
      // 밑면은 마디가 적어 곧게 이은 면이 기와 위로 솟는다. 마루 쪽으로 갈수록 더 내린다.
      const drop = t => lift && lift - .25 * t;
      out.skin(steps.map(t => across.map(s => flip(front(s * reachAt(t), t, drop(t))))), hex);
      out.skin(steps.map(t => across.map(s => flip(side(-s * wide * (1 - t), t, drop(t))))), hex);
    }
    if (!plain) {
      // 수키와는 두 마디의 띠, 처마 끝의 막새는 네모 한 장이다.
      const roll = (spot, last) => {
        const edge = half => [0, .45, 1].map(t => flip(spot(half, t * last, .07)));
        out.skin([edge(-.085), edge(.085)], '#4c5154');
      };
      for (let x = -long + .2; x < long; x += .34) {
        roll((half, t, lift) => front(x + half, t, lift), (Math.abs(x) <= ridge ? 1 : (long - Math.abs(x)) / (long - ridge)) * .985);
        const [px, py, pz] = front(x, 0, .03);
        out.face([[-.065, -.06], [.065, -.06], [.065, .06], [-.065, .06]].map(([dx, dy]) => flip([px + dx, py + dy, pz + .066])), '#8f9290');
      }
      for (let z = -wide + .2; z < wide; z += .34) {
        roll((half, t, lift) => side(z + half, t, lift), Math.min(1, 1 - Math.abs(z) / wide) * .985);
        const [px, py, pz] = side(z, 0, .03);
        out.face([[.06, -.065], [-.06, -.065], [-.06, .065], [.06, .065]].map(([dy, dz]) => flip([px + .066, py + dy, pz + dz])), '#8f9290');
      }
      // 서까래: 처마 밑의 초록 띠와 흰 마구리.
      const inner = Math.min(.6, 1.5 / wide);
      const rafter = (from, to, [wx, wz]) => {
        const at = (point, way, drop) => flip([point[0] + way * wx, point[1] + drop, point[2] + way * wz]);
        out.face([at(from, 0, -.3), at(to, .1, -.28), at(to, -.1, -.28)], green);
        out.face([at(to, -.055, -.3), at(to, .055, -.3), at(to, .055, -.19), at(to, -.055, -.19)], '#d9cfa8');
      };
      for (let x = -long + .3; x < long; x += .36) { const held = Math.max(-1, Math.min(1, x / reachAt(inner))) * reachAt(inner); rafter(front(held, inner), front(x, .02), [1, 0]); }
      for (let z = -wide + .3; z < wide; z += .36) { const own = wide * (1 - inner), held = Math.max(-own, Math.min(own, z)); rafter(side(held, inner), side(z, .02), [0, 1]); }
    }
    // 추녀마루.
    for (const way of [1, -1]) {
      const hip = t => flip([way * reachAt(t), level(1, t), wide * (1 - t)]);
      for (let part = 0; part < 4; part++) {
        const a = hip(part / 4), b = hip((part + 1) / 4), dx = b[0] - a[0], dz = b[2] - a[2], run = Math.hypot(dx, dz), wx = -dz / run, wz = dx / run;
        const at = (point, off, up) => [point[0] + wx * off, point[1] + up, point[2] + wz * off];
        out.skin([[at(a, -.19, 0), at(b, -.19, 0)], [at(a, -.14, .34), at(b, -.14, .34)], [at(a, .14, .34), at(b, .14, .34)], [at(a, .19, 0), at(b, .19, 0)]], lime);
        out.face([at(a, -.08, .42), at(b, -.08, .42), at(b, .08, .42), at(a, .08, .42)], tile);
      }
      for (let figure = 1; figure < 5 && !plain; figure++) { const [x, h, z] = hip(figure * .075); out.box([.12, .38, .12], [x, h + .6, z], '#2b2d2e'); }
    }
  }
  const top = y + rise;
  for (let part = -3; part < 3; part++) {
    const [a, b] = [part, part + 1].map(at => [at / 3 * ridge, top + .30 + .30 * Math.abs(at / 3) ** 2.6]);
    const roll = Math.atan2(b[1] - a[1], b[0] - a[0]), length = Math.hypot(b[0] - a[0], b[1] - a[1]) + .03;
    out.box([length, .62, .34], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], lime, roll);
    out.box([length, .10, .46], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .36, 0], tile, roll);
  }
  for (const end of [-1, 1]) for (const [dx, dy, size] of [[0, .78, .46], [-.14, 1.08, .34], [.10, 1.28, .22]]) out.box([size, size, .26], [end * (ridge - .1 + dx), top + dy, 0], '#2e3132', end * dx * 3);
}

/** 붉은 기둥과 단청 보. 기둥은 여섯 모, 보는 상자 셋이다. */
function frame(out, long, wide, y, tall, [front, side]) {
  const post = (x, z) => {
    const ring = (radius, lift) => Array.from({ length: 7 }, (_, i) => [x + Math.cos(i * Math.PI / 3) * radius, y + lift, z + Math.sin(i * Math.PI / 3) * radius]);
    out.skin([ring(.185, .14), ring(.165, tall)], red);
    out.box([.6, .16, .6], [x, y + .08, z], '#b0aa9c');
    for (const [lift, size, hex] of [[-.30, .56, '#a8402c'], [-.10, .74, green]]) out.box([x * x > z * z * 4 ? size * .5 : .22, .16, size], [x, y + tall + lift, z], hex, 0, 0);
  };
  for (let at = 0; at <= front; at++) for (const z of [-wide, wide]) post(-long + at * 2 * long / front, z);
  for (let at = 1; at < side; at++) for (const x of [-long, long]) post(x, -wide + at * 2 * wide / side);
  const beam = (a, b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, across = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]);
    for (const [lift, high, deep, hex] of [[-.30, .32, .17, green], [.02, .20, .30, '#36705e'], [.20, .14, .20, '#8a3a2a']]) out.box(across ? [deep, high, length] : [length, high, deep], [x, y + tall + lift, z], hex, 0, across ? 2 : 0);
  };
  for (let at = 0; at < front; at++) for (const z of [-wide, wide]) beam([-long + at * 2 * long / front, z], [-long + (at + 1) * 2 * long / front, z]);
  for (let at = 0; at < side; at++) for (const x of [-long, long]) beam([x, -wide + at * 2 * wide / side], [x, -wide + (at + 1) * 2 * wide / side]);
}

/** 벽에 선 깃발과 길가의 돌 안내판. */
function fittings(out, { long, wide, arch }, top, slopes) {
  for (const [index, [x, z]] of [[-1, 1], [1, 1], [-1, -1], [1, -1]].entries()) {
    const px = x * (long + 1.2), py = top + .2, pz = z * (wide + 1.0), hex = ['#d8a52c', '#2d5f94', '#8d2f27', '#d8a52c'][index];
    out.face([[px - .035, py, pz], [px + .035, py, pz], [px + .035, py + 3.6, pz], [px - .035, py + 3.6, pz]], '#4a3426');
    out.face([[px, py + 3.5, pz], [px + x * 1.2, py + 3.28, pz], [px + x * 1.2, py + 2.62, pz], [px, py + 2.8, pz]], hex);
  }
  for (const side of [1, -1]) {
    const drop = slopes[side > 0 ? 0 : 1] * .4, at = (arch[0] / 2 + 1.9) * side, out2 = (wide + 3.0) * side;
    out.box([1.12, .7, .5], [at, .02 - drop, out2], '#8d8779');
    out.box([.98, 1.34, .10], [at, 1.02 - drop, out2], '#1d2022');
  }
}

/**
 * 두 층 성문의 붕괴 모형. 좌표는 서 있는 모형과 같다.
 * `bottoms` 는 앞·뒤·오른쪽·왼쪽 벽 앞 땅의 가장 낮은 높이(성문 바닥 기준)이고 그 아래에 묻힌 돌은 놓지 않는다.
 */
export function gateRuin(plan, slopes, bottoms) {
  const out = mesher(), { long, wide } = plan, lower = 2.5, upper = 2.4;
  const top = body(out, plan, bottoms);
  frame(out, long - .9, wide - .7, top, lower, [3, wide > 5 ? 3 : 2]);
  roof(out, long + .7, wide + .8, top + lower + .25, true);
  const floor = top + lower + .8;
  frame(out, long - 1.8, wide - 1.6, floor, upper, [3, 2]);
  out.box([(long - 1.6) * 2, 1.1, (wide - 1.4) * 2], [0, floor - .2, 0], red);
  roof(out, long + .2, wide + .3, floor + upper + .1, false);
  fittings(out, plan, top, slopes);
  return out.build({ compact: true });
}
