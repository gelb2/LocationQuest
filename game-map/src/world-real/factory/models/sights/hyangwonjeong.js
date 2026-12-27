// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
import { Mason, face } from '../mason.js';
import { beam, flat, nested, pane, pavilion, post, range, stairs } from './parts-palace.js';

const south = z => face(0, z, 0, 1);
const deck = 2.366, base = 1.55, radius = 3.307, porch = .916, root = Math.sqrt(.75);
const edge = radius * root + porch;

// 남쪽 여섯 단의 너비에 맞춰 비탈과 잔디 윗단의 양끝을 같은 선에서 끊는다.
function island(m) {
  const stone = m.finish('stone', '#bdb7aa', .3, .4), grass = m.finish('stone', '#83914b', .46, .63);
  const n = m.fine ? 42 : 14;
  const loop = (r, y, count, squash = 1, opening = 0) => {
    const split = Math.asin(opening / r);
    return range(count, i => {
      const a = opening ? Math.PI / 2 + split + (2 * Math.PI - split * 2) * i / (count - 1) : Math.PI * 2 * i / count;
      const x = Math.cos(a) * r, z = Math.sin(a) * r * squash;
      return [x, typeof y === 'function' ? y(z) : y, z];
    });
  };
  const side = (lower, upper, finish, open = false) => {
    for (let i = 0; i < lower.length - (open ? 1 : 0); i++) {
      const j = (i + 1) % lower.length;
      m.poly([lower[i], lower[j], upper[j], upper[i]], finish, lower[i][1] === upper[i][1] ? [0, 1, 0] : [lower[i][0], 0, lower[i][2]]);
    }
  };
  const cap = (ring, finish) => m.poly(ring, finish, [0, 1, 0]);
  const slope = z => .294 - .0183 * z;
  const water = loop(13.8, -2.74, n, 1.03), rim = loop(13.8, slope, n, 1.03);
  side(water, rim, stone);
  cap(rim, grass);
  const start = 9.618, run = .437, half = 1.44, end = start + 6 * run;
  const upper = loop(9.6, 1.2, n, start / Math.sqrt(9.6 ** 2 - half ** 2), half);
  const bottom = loop(12.12, slope, n, end / Math.sqrt(12.12 ** 2 - half ** 2), half);
  side(bottom, upper, grass, true);
  cap(upper, grass);
  if (m.fine) fence(m);
  const foot = slope(end);
  stairs(m, south(start), -1.2, 1.2, 1.2, foot, { lip: 0, curb: .24, count: 6, tread: run, foot: .19 });
  for (const s of [-1, 1]) {
    const x = s * 1.326;
    m.block([x - .111, x + .111, start - .11, start + .11], 1.173, [x - .094, x + .094, start - .094, start + .094], 1.893, stone, 'fblrt');
  }
  // 잔디 안쪽의 육각 띠. 가운데까지 돌로 덮인 곳은 기둥 아래의 기단뿐이다.
  const outer = loop(7.23, 1.29, 6), inner = loop(7.068, 1.29, 6);
  side(loop(7.23, 1.195, 6), outer, stone);
  side(outer, inner, stone);
  cap(loop(7.075, 1.279, 6), grass);
  const plinth = loop(4.785, base, 6);
  side(loop(4.785, 1.249, 6), plinth, stone);
  cap(plinth, stone);
  m.box(-1.011, 1.011, 1.216, base, 4.139, 5.081, stone);
  // 남쪽 계단 앞은 평난간과 뒤 기둥 사이에 놓인 한 장의 마루판에 닿는다.
  const plate = loop(edge / root, deck, 6);
  cap(plate, m.finish('wood', '#754636', .38, .33));
  stairs(m, south(edge), -.814, .814, deck, base, { lip: 0, curb: 0, count: 3, tread: .334, foot: 0 });
  side(loop(radius * .811, base - .04, 6), loop(radius * .811, deck, 6), m.finish('long-brick', '#6a594d'));
  for (const [x, , z] of plate) {
    const foot = [x * .978, z * .978];
    post(m, foot, base - .046, deck, .113, '#c3b6a2', { sides: 4, prism: true, top: .098 });
  }
  if (m.fine) for (const [x, , z] of plinth) {
    const a = Math.atan2(z, x);
    for (const t of [-1, 1]) {
      const u = t * 1.194, v = edge - .078;
      post(m, [Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v], base - .04, deck - .11, .111, '#bba88e', { sides: 4, prism: true });
    }
  }
}

// 복원 후 항공 사진에서 잔디 윗단을 따른 철책을 볼 수 있다. 남쪽 돌계단과 북쪽 다리를 잇는 두 곳은 비운다.
function fence(m) {
  const iron = '#574534', sep = Math.PI / 2;
  for (const [start, end, n] of [[sep + .158, 3 * sep + .242, 16], [3 * sep + .576, 5 * sep - .158, 12]]) {
    const on = (i, y, r = 9.4) => {
      const a = start + (end - start) * i / n;
      return [Math.cos(a) * r, y, Math.sin(a) * r * 1.009];
    };
    for (let i = 0; i <= n; i++) {
      const [x, , z] = on(i, 0);
      post(m, [x, z], 1.172, 1.871, .04, iron, { sides: 5 });
      if (i === n) break;
      for (const [y, w] of [[1.337, .024], [1.567, .024], [1.797, .051]]) {
        flat(m, [on(i, y), on(i + 1, y), on(i + 1, y + w), on(i, y + w)], iron);
      }
      flat(m, [on(i, 1.841, 9.372), on(i + 1, 1.841, 9.372), on(i + 1, 1.841, 9.428), on(i, 1.841, 9.428)], iron);
    }
  }
}

// 아래층의 짧은 평난간은 돌계단 앞만 비운다. 사진에 보이는 마루의 두꺼운 귀틀을 그 아래에 두른다.
function lowerPorch(m, f, i, half, base, depth) {
  const w = half + depth / Math.sqrt(3);
  const rail = (a, b) => {
    if (!m.fine) return pane(m, f, a, b, base, base + .358, depth, '#7d3830');
    for (const v of [.073, .288]) beam(m, f, a, b, base + v, base + v + .086, depth - .068, depth + .068, '#742e22', 'fut');
    const n = Math.round((b - a) / .373);
    for (let j = 0; j <= n; j++) {
      const t = a + .03 + j * (b - a - .06) / n;
      beam(m, f, t - .041, t + .041, base, base + .383, depth - .053, depth + .054, '#7c3a29', 'flrt');
    }
  };
  beam(m, f, -w, w, base - .219, base, depth - .309, depth + .016, '#784235', 'fu');
  if (!i) {
    rail(-w, -.815);
    rail(.815, w);
  } else rail(-w, w);
}

// 북서쪽에만 2층으로 오르는 계단이 드러난다. 위층 바닥에 계단만큼 구멍을 남긴다.
function loftSteps(m, f, base) {
  const low = deck + .011;
  for (const w of [.148, .794]) {
    const p = (x, y) => m.on(f, x, y, w);
    flat(m, [p(-.918, low), p(-.918, low + .296), p(.95, base + .082), p(.95, base - .204)], '#8e4133');
  }
  if (!m.fine) return;
  for (let j = 1; j <= 10; j++) {
    const a = -1.038 + (j - 1) * .197, y = low + j * (base - low) / 10;
    flat(m, [[a, .146], [a + .202, .146], [a + .202, .797], [a, .797]].map(([t, w]) => m.on(f, t, y, w)), '#935341');
  }
}

function upperPorch(m, f, i, half, base, depth, paint) {
  const w = half + depth / Math.sqrt(3), rich = '#794132';
  const on = (u, y, v) => m.on(f, u, base + y, v);
  if (i === 2) loftSteps(m, f, base);
  if (m.fine) {
    const deck = (a, b, c, d) => flat(m, [on(a, 0, 0), on(b, 0, 0), on(d, 0, depth), on(c, 0, depth)], '#704936');
    if (i === 2) {
      deck(-half, -1.026, -w, -1.026);
      deck(.937, half, .937, w);
    } else deck(-half, half, -w, w);
  }
  beam(m, f, -w, w, base - .237, base, depth - .33, depth + .008, rich, 'fu');
  if (!m.fine) return pane(m, f, -w, w, base, base + .72, depth, rich);
  // 나무를 깎아 내민 받침과 그 아래 늘어진 녹색 낙양. 손스침 단면은 밖으로 휜다.
  beam(m, f, -w, w, base + .039, base + .336, depth - .076, depth - .018, '#ac916b', 'f');
  for (const h of [.083, .31, .649]) beam(m, f, -w, w, base + h, base + h + .073, depth, depth + .14, rich, 'fut');
  for (let j = 0; j <= 9; j++) {
    const u = (j / 9 * 2 - 1) * (w - .055);
    const edge = (a, h, v) => on(u + a, h, depth + v);
    for (const s of [-1, 1]) {
      const p = (v, h) => edge(s * .042, h, v);
      flat(m, [p(-.03, -.161), p(.037, -.026), p(.175, .686), p(.044, .755)], '#764638');
      flat(m, [edge(0, -.218, .02), edge(s * .227, -.218, .02), edge(s * .145, -.287, .025), edge(0, -.407, .033)], paint.tip);
    }
    flat(m, [edge(-.042, -.129, .016), edge(.042, -.129, .016), edge(.042, .693, .178), edge(-.042, .693, .178)], rich);
    flat(m, [edge(-.06, .391, .126), edge(.06, .391, .126), edge(.038, .599, .178), edge(-.038, .599, .178)], paint.arm);
  }
}

export function hyangwonjeong(lib, place) {
  const m = new Mason(lib, place);
  island(m);
  // 두 층을 관통하는 육모기둥. 아래는 평난간, 위는 계자난간이고 공포는 위층에만 둔다.
  const lower = 2.29, upper = 2.209;
  const top = pavilion(m, { sides: 6, radius, y: deck, white: false, pitch: .334,
    paint: { paper: '#acd6c0', lattice: '#396955', door: '#336859', panel: '#638c77', weave: 1.69, tip: '#9ab087' },
    levels: [
    { h: lower, through: lower + upper, footLevel: base, r: .167, fill: 'm', leaves: 4, sill: .3, inset: .12, floor: porch, gallery: lowerPorch },
    { h: upper, through: false, r: .167, fill: 'm', leaves: 4, sill: .11, inset: .12, floor: .911, gallery: upperPorch, eave: 1.414, drop: .245, bracket: { height: .58, out: .326, tiers: 1 } },
  ], roof: { rise: 2.58, thick: .23, curl: .8, sweep: .188, sag: .43, crest: .476 }, crown: { color: '#535654', profile: [
    [0, .411, true], [.152, .42], [.194, .485, true], [.291, .483, true], [.36, .408],
    [.524, .355], [.624, .272, true], [.706, .174], [.78, .177, true],
    [.845, .234], [.972, .28], [1.086, .267, true], [1.171, .213], [1.246, .11],
    [1.305, .076, true], [1.495, .09], [1.551, .132, true], [1.684, .112, true], [1.854, .063, true], [1.948, 0, true],
  ] } });
  if (m.fine) hipEnds(m, (radius * root + .326 + 1.414 + .188) / root, top - 2.58 + .8);
  chwihyanggyo(m);
  return m.build('hyangwonjeong');
}

// 추녀마루 끝을 두 겹으로 감싼다. 둥근 부분은 여섯 귀 모두 지붕 바깥으로 조금 나와 있다.
function hipEnds(m, distance, y) {
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3, x = Math.cos(a), z = Math.sin(a);
    const rim = (t, r, j) => {
      const b = Math.PI * j / 5, u = Math.cos(b) * r;
      return [x * (distance + t) - z * u, y + .058 + r * Math.sin(b), z * (distance + t) + x * u];
    };
    const ring = (v, w, r, s, c) => {
      for (let j = 0; j < 10; j++) flat(m, [rim(v, r, j), rim(v, r, j + 1), rim(w, s, j + 1), rim(w, s, j)], c);
    };
    ring(-.248, .047, .179, .163, '#63625d');
    ring(.047, .077, .163, .115, '#c1b7a1');
    ring(.077, .099, .115, .055, '#777269');
    flat(m, range(10, j => rim(.099, .055, j)), '#b4a58b');
  }
}

// 취향교는 건청궁에서 내려오면 서쪽으로 11.6도 기운다. 상판을 향원정에서 북쪽으로 32m 잰다.
function chwihyanggyo(m) {
  const wood = '#d9d6cc', length = 32, half = .825;
  const bridge = nested(m, 3.9, 0, -9.8, -11.6 * Math.PI / 180);
  const height = t => 1.264 - .004 * t + 1.94 * Math.sin(Math.PI * t);
  const at = (t, x, up) => [x, height(t) + up, -length * t];
  const stone = bridge.finish('stone', '#aeaa9f', .29, .42);
  bridge.box(-1.05, 1.05, -.94, 1.256, -.13, 1.328, stone);
  bridge.box(-1.073, 1.073, .103, 1.255, -32.694, -31.886, stone);

  // 높이가 다른 세 쌍의 둥근 교각. 아래쪽은 양옆으로 벌어지고 위의 멍에목에서 좁아진다.
  for (const t of [.25, .5, .75]) {
    const u = length * t, top = height(t) - .378, count = m.fine ? 10 : 5;
    for (const s of [-1, 1]) {
      const rim = (x, y, i) => {
        const a = i * Math.PI * 2 / count;
        return [x * s + .119 * Math.cos(a), y, -u + .119 * Math.sin(a)];
      };
      for (let j = 0; j < count; j++) flat(bridge, [rim(.985, -3.1, j), rim(.985, -3.1, j + 1), rim(.522, top, j + 1), rim(.522, top, j)], wood);
    }
    bridge.box(-.934, .934, top - .184, top + .058, -u - .121, -u + .121, bridge.finish('wood', '#d7d3c6', .27, .4), 'fblrtu');
  }
  const n = m.fine ? 40 : 10;
  for (let i = 0; i < n; i++) {
    const p = i / n, q = (i + 1) / n;
    const cover = (x, w, y, tone) => flat(bridge, [at(p, x, y), at(p, w, y), at(q, w, y), at(q, x, y)], tone);
    const strip = (x, h, k, tone) => flat(bridge, [at(p, x, h), at(q, x, h), at(q, x, k), at(p, x, k)], tone);
    if (m.fine) {
      // 판 끝을 같은 선에서 만나게 한다. 곡선 위에 다른 간격으로 나누면 이음매 아래가 비친다.
      for (let j = 0; j < 4; j++) {
        const y = (t, x) => {
          const a = at(p, x, 0), b = at(q, x, 0);
          return [x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        };
        flat(bridge, [y(j / 4, -half), y(j / 4, half), y((j + 1) / 4, half), y((j + 1) / 4, -half)], j % 2 ? '#b28960' : '#bf976e');
      }
      cover(-half, half, -.114, '#88755f');
    } else cover(-half, half, 0, '#ba9269');
    for (const s of [-1, 1]) {
      const x = half * s;
      strip(x, -.344, 0, wood);
      strip(x, .821, .941, wood);
      if (!m.fine) {
        if (i % 2 === 0) strip(x, .263, .351, wood);
        for (const t of [p, (p + q) * .5]) flat(bridge, [at(t, x, 0), at(t + .005, x, 0), at(t + .005, x, .846), at(t, x, .846)], wood);
        continue;
      }
      strip(x + .008 * s, -.235, -.198, '#a8a9a4');
      strip(.628 * s, -.344, -.107, '#aaa9a1');
      cover(.63 * s, x, -.344, '#ababa6');
      // 위아래 나무틀 안에 흰색 살을 X자로 맞댄다.
      for (const [a, b] of [[.821, .941], [.065, .167]]) {
        if (a < .8) strip(x, a, b, wood);
        strip(.713 * s, a, b, '#cecdc1');
        cover(.713 * s, x, b, '#ece9e1');
        cover(.713 * s, x, a, '#bbb8ad');
      }
      for (const d of [-1, 1]) {
        const a = d < 0 ? .142 : .84, b = .982 - a, w = (.764 + d * .027) * s;
        const beam = (v, h, v1, h1, tone) => flat(bridge, [at(p, v, a + h), at(q, v, b + h), at(q, v1, b + h1), at(p, v1, a + h1)], tone);
        beam(w, -.041, w, .041, '#e3e2d9');
        beam(w, .041, w + .031 * s, .041, '#eae8e2');
      }
    }
  }
  if (!m.fine) return;
  const square = bridge.finish('wood', '#e9e5dc', .22, .26);
  for (let i = 0; i <= n; i++) {
    const t = i / n, h = height(t), z = -t * length;
    const deep = i % 5 ? .042 : .063;
    for (const s of [-1, 1]) {
      const x = s * .764, z0 = Math.max(-length, z - deep), z1 = Math.min(0, z + deep);
      // 기둥 폭 14cm. 바깥에서 가로대가 기둥보다 9mm 안쪽에 맞물린다.
      bridge.box(x - .07, x + .07, h - .018, h + (i % 5 ? .971 : 1.052), z0, z1, square);
    }
  }
}
