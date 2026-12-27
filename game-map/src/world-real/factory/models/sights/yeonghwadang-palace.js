// 정본: [창덕궁 영화당](../../../../../../design/landmarks/PALACES-CANON.md#창덕궁)
import { Mason, face } from '../mason.js';
import { beam, doors, figure, flat, hall, PAINT, pane, plaque, stairs, stations, terrace } from './parts-palace.js';

// 영화당의 앞면은 춘당대, 뒷면은 부용지 쪽이다. 가로축은 남쪽에서 북쪽, 깊이축은 연못에서 마당 쪽으로 잰다.
const front = z => face(0, z, 0, 1), rear = z => face(0, z, 0, -1), right = x => face(x, 0, 1, 0), left = x => face(x, 0, -1, 0);
const green = { ...PAINT, door: '#396d58', lattice: '#4c947c', gableBoard: '#be5932', gableTrim: .25, panel: '#295c4b', paper: '#938875' };

/** 아래 기단과 위 기단의 돌계단 사이에 평평한 참이 있다. */
function foundation(m, y) {
  const lower = .65;
  terrace(m, [-7, 7, -5, 5.2], -1, lower, { courses: 4, cap: .23, color: '#a9a08e' });
  terrace(m, [-5.9, 5.9, -3.65, 3.65], lower, y, { cap: .19 });
  const flight = (f, a, b, low, count) => stairs(m, f, a, b, lower, low, { count, curb: 0, foot: .18 });
  const short = (f, a, b) => stairs(m, f, a, b, y, lower, { count: 3, tread: .31, curb: 0 });
  for (const [u, half, base, count] of [[-4.49, .66, -.58, 6], [0, 1.39, -.49, 6], [4.49, .66, -.32, 5]]) {
    short(front(3.75), u - half, u + half);
    flight(front(5.3), u - half, u + half, base, count);
  }
  short(left(-6), -2.94, -1.6);
  short(left(-6), -.89, .89);
  flight(left(-7.1), -.91, .91, -.33, 5);
  short(rear(-3.75), -1.32, 1.32);
  flight(rear(-5.1), -1.32, 1.32, .056, 3);
}

// 분합문을 접어 들어 올린 두 칸. 문짝의 종이 바른 안쪽과 문틀이 아래에서 보인다.
function lifted(m, f, a, b, y) {
  if (!m.fine) return;
  const x = (a + b) / 2;
  for (const u of [a + .132, x]) {
    const v = u < x ? x - .03 : b - .132;
    for (const t of [y, y + .073]) {
      beam(m, f, u, v, t, t + .066, -1.04, -.05, green.door, 'flru');
    }
    flat(m, [[u + .053, -.98], [v - .053, -.98], [v - .053, -.11], [u + .053, -.11]].map(([k, w]) => m.on(f, k, y - .008, w)), '#c6bca6');
  }
}

function rooms(m, xs, z, floor, top) {
  const X = xs[5], wall = left(xs[3]);
  m.box(-X - .16, X + .16, floor - .19, floor, -z - .16, z + .16, m.finish('wood', '#73442e', .3, .3), 'fblrtu');
  // 정면에서 오른쪽은 온돌방, 왼쪽 한 칸은 툇마루다. 방과 대청 사이는 종이를 바른 문으로 가른다.
  for (const [f, s] of [[front(1.53), 1], [rear(-1.53), -1]]) {
    for (const u of xs.slice(1, -1)) beam(m, f, s * u - .12, s * u + .12, floor, top, -.12, .12, PAINT.post, 'flr');
    beam(m, f, -X, X, top - .21, top, -.1, .15, PAINT.post, 'fu');
    for (const i of [0, 3, 4]) {
      const a = (s > 0 ? xs[i] : -xs[i + 1]) + .103, b = (s > 0 ? xs[i + 1] : -xs[i]) - .103;
      doors(m, f, a, b, floor, top - .16, 0, green, { leaves: i === 3 ? 4 : 2, sill: .17, latticePitch: .103 });
    }
    for (const i of [1, 2]) {
      const a = s * xs[i], b = s * xs[i + 1];
      lifted(m, f, Math.min(a, b), Math.max(a, b), top - .34);
    }
  }
  pane(m, wall, -1.53, 1.53, floor, top, 0, '#dfcdb3');
  if (m.fine) for (const u of [-.75, 0, .75]) pane(m, wall, u - .037, u + .037, floor, top, .045, PAINT.board);
  lifted(m, left(-X), -1.53, 1.53, top - .28);
}

// 계자난간의 아래판과 난간대. 계단과 이어지는 부분은 열어 둔다.
function rail(m, f, a, b, floor) {
  beam(m, f, a, b, floor - .14, floor + .19, -.1, .076, PAINT.post, 'frlu');
  beam(m, f, a, b, floor + .52, floor + .604, .068, .2, PAINT.post, 'frltu');
  const n = Math.ceil((b - a) / .465);
  for (let i = 0; i <= n; i++) {
    const u = a + .057 + i / n * (b - a - .114);
    if (!m.fine) flat(m, [[-.061, 0, 0], [.061, 0, 0], [.048, .55, .155], [-.048, .55, .155]].map(([x, y, w]) => m.on(f, u + x, floor + y, w)), PAINT.board);
    if (!m.fine) continue;
    for (const s of [-1, 1]) {
      const pts = [[-.07, 0], [.12, 0], [.173, .16], [.139, .245], [.2, .4], [.189, .52], [.026, .52], [-.026, .24]];
      const q = pts.map(([w, h]) => m.on(f, u + .07 * s, floor + h, w));
      flat(m, [q[0], q[1], q[2], q[3], q[7]], PAINT.post);
      flat(m, [q[7], q[3], q[4], q[5], q[6]], PAINT.post);
      if (s > 0) {
        for (let j = 2; j < 6; j++) {
          const other = k => m.on(f, u - .07, floor + pts[k][1], pts[k][0]);
          flat(m, [q[j - 1], q[j], other(j), other(j - 1)], PAINT.board);
        }
      }
    }
    beam(m, f, u - .092, u + .092, floor + .46, floor + .53, .03, .217, '#659386', 'frlu');
  }
}

// 두 갈래의 쇠서는 붉은 몸체를 깎아 위로 휘게 냈다. 양쪽에 머리초가 보이도록 옆면을 따로 칠한다.
function paintedBrackets(m, f, us, y) {
  const shape = [[.07, -.235], [.21, -.235], [.19, -.18], [.31, -.135], [.38, -.05],
    [.5, -.045], [.54, 0], [.64, 0], [.76, .04], [.91, .05], [1, .02], [.92, .09], [.77, .131],
    [.56, .14], [.47, .115], [.48, .18], [.57, .21], [.69, .22], [.82, .28], [.96, .294],
    [1.04, .25], [.98, .336], [.85, .37], [.59, .34], [.44, .29], [.4, .42],
    [.32, .49], [.34, .55], [.2, .64], [.07, .6]];
  for (const u of us) {
    figure(m, m.on(f, u, y, 0), [f.nx, f.nz], shape, 1, .18, '#9c402f');
    for (const s of [-1, 1]) {
      const at = (i, depth) => m.on(f, u + s * depth, y + shape[i][1], shape[i][0]);
      const flow = (a, b) => {
        for (let j = 1; j < a.length; j++) {
          const q = [a[j - 1], a[j], b[j], b[j - 1]];
          flat(m, q.map(k => at(k, .094)), '#458578');
        }
      };
      flow([4, 6, 7, 8, 9, 10], [14, 13, 13, 12, 11, 10]);
      flow([15, 16, 17, 18, 19, 20], [24, 23, 23, 22, 21, 20]);
      for (const q of [[1, 4, 6, 14, 0], [0, 14, 16, 28, 29], [16, 22, 23, 26, 28]]) {
        const faceAt = k => m.on(f, u + s * .098, y + .17 + (shape[k][1] - .17) * .844, .28 + (shape[k][0] - .28) * .754);
        flat(m, q.map(faceAt), '#32685c');
      }
      // 기둥 위 몸체와 쇠서에 겹쳐 칠한 녹색 덩굴.
      for (const [v, h, r] of [[.268, -.046, .113], [.334, .19, .108], [.24, .376, .113]]) {
        const dot = (i, w) => {
          const a = i * .74, d = r * (1 - i * .062) * w;
          return m.on(f, u + s * .103, y + h + Math.sin(a) * d, v + Math.cos(a) * d);
        };
        for (let i = 0; i < 10; i++) flat(m, [dot(i, .53), dot(i, 1), dot(i + 1, 1), dot(i + 1, .53)], '#5aa18a');
      }
    }
  }
  for (let i = 1; i < us.length; i++) {
    const u = (us[i] + us[i - 1]) / 2;
    const diamond = (pairs, d, color) => flat(m, pairs.map(([a, b]) => m.on(f, u + a, y + b, d)), color);
    diamond([[-.15, .22], [.15, .22], [.36, .535], [-.36, .535]], .23, PAINT.beam);
    diamond([[0, .23], [.15, .44], [0, .58], [-.15, .44]], .247, PAINT.arm2);
    diamond([[0, .28], [.082, .441], [0, .51], [-.082, .441]], .254, PAINT.tip);
  }
}

export function yeonghwadang(lib, place) {
  const m = new Mason(lib, place), y = 1.12, floor = y + .177;
  // 『궁궐지』 후원. 퇴는 4자 5치, 대청 쪽 정면은 8자 3치씩, 측면 가운데는 10자다.
  const end = 1.377, bay = 2.5398, bays = [end, bay, bay, bay, end], xs = stations(bays);
  const X = xs.at(-1), Z = end + 1.53, h = 2.601;
  foundation(m, y);
  hall(m, { y, pitch: .4, white: false, paint: green, levels: [{ bays: [bays, [end, 3.06, end]], h, r: .155, square: true, lintelH: .272,
    fill: ['o', 'o', 'oso', 'doo'], leaves: 2, sill: .151, latticePitch: .095, eave: 1.5, drop: .282, bracket: { kind: 'ik', height: .55, out: .4, tiers: 0 } }],
    roof: { X: 7.4, Z: 5.35, ridgeLength: 8.9, gableDepth: 4.7, rise: 2.192, thick: .24, curl: .53, sweep: .24, crest: .31, crestWide: .27, dragon: .37, variant: 'rakeHead' } });
  if (m.fine) {
    for (const f of [front(Z), rear(-Z)]) paintedBrackets(m, f, xs, y + h);
    for (const f of [left(-X), right(X)]) paintedBrackets(m, f, [-Z, -1.53, 1.53, Z], y + h);
  }
  rooms(m, xs, Z, floor, y + h - .095);
  for (const k of [1, 3]) rail(m, front(Z + .18), xs[k], xs[k + 1], floor);
  for (const [a, b] of [[-1.53, -.61], [.61, Z]]) rail(m, left(-X - .18), a, b, floor);
  rail(m, right(X + .18), -1.53, Z, floor);
  plaque(m, front(Z), 0, y + h + .17, .41, 1.38, .487, '暎花堂', { ink: '#e4b75d', rim: '#4b6c56', board: '#28241f', thick: .12 });
  return m.build('yeonghwadang');
}
