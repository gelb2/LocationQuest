// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 정관헌. 회랑의 가는 바깥기둥과 홀의 굵은 돌기둥이 서로 다른 물매의 처마를 받친다.
import { Mason, face } from '../mason.js';
import { beam, flat, pane, post, range, stairs, terrace } from './parts-palace.js';

const floor = .89, beamY = 4.422, upper = 5.218;
const bay = 2.84, step = 2.8, X = bay * 3.5, Z = step * 2.5;
const gold = '#bc9853', brass = { rough: .45, metal: .52 }, leaf = '#56746a', wine = '#814437';
const ink = '#48463c', ivory = '#d2c5a8', tile = '#58685d';

function foundation(m) {
  terrace(m, [-10.215, 10.215, -7.205, 7.205], -.66, floor, {
    color: '#b0aaa0', courses: 2, courseHeight: .286, cap: .165, floor: '#c3b89c',
  });
  stairs(m, face(0, 7.305, 0, 1), -1.375, 1.375, floor, -.25, { count: 5, tread: .332, curb: .234 });
  stairs(m, face(0, -7.305, 0, -1), -1.027, 1.027, floor, .121, { count: 4, tread: .314, curb: 0, foot: .14 });
  for (const s of [-1, 1]) stairs(m, face(s * 10.315, 0, s, 0), -1.26, 1.26, floor, s > 0 ? -.334 : .278, {
    count: 5, tread: .302, curb: .211, foot: .158,
  });
  if (!m.fine) return;
  // 회랑 바닥의 두 줄 띠돌은 홀 앞에서 동서로 꺾인다.
  for (const a of [7.81, 9.32]) {
    const b = a - 2.9;
    for (const s of [-1, 1]) m.box(s * a - .043, s * a + .043, floor, floor + .011, -6.91, b, m.finish('stone', '#695e54'), 't');
    m.box(-a - .043, a + .043, floor, floor + .011, b, b + .086, m.finish('stone', '#695e54'), 't');
  }
}

// 안두리기둥은 주초 위에 둥근 띠를 두고 머리로 갈수록 기둥을 조금씩 좁힌다.
function column(m, x, z, inner) {
  const r = inner ? .32 : .125, h = inner ? upper : beamY, shaft = inner ? '#ad9780' : wine;
  const p = [x, z], start = floor + (inner ? .57 : .48), end = h - (inner ? .61 : .54);
  const stone = m.finish('stone', inner ? '#99836c' : '#978c7a'), a = r + .083;
  if (!m.fine) {
    post(m, p, floor, h, r, shaft, { sides: inner ? 6 : 4 });
    post(m, p, end + .09, h - .09, r + .021, inner ? '#907b65' : leaf, { top: a + .041, sides: 4 });
    return;
  }
  m.box(x - a, x + a, floor, start - .156, z - a, z + a, stone);
  const ring = (y, Y, low, high, color) => post(m, p, y, Y, low, color, { top: high, sides: inner ? 14 : 10 });
  ring(start - .156, start - .099, a, a, '#968571');
  ring(start - .099, start - .038, a, r, inner ? ivory : '#be9e63');
  ring(start - .038, start, r + .026, r + .026, inner ? '#8b775c' : ink);
  ring(start, end, r, r * .86, shaft);
  ring(end, end + .074, r * .92, r + .024, inner ? '#887462' : gold);
  ring(end + .074, h - .139, r, a + .051, inner ? '#ab8f73' : leaf);
  const b = a + .038;
  m.box(x - b, x + b, h - .139, h, z - b, z + b, inner ? stone : m.finish('wood', '#835042'), 'fblru');
  for (let i = 0; i < 8; i++) {
    const theta = i * Math.PI / 4, v = face(x, z, Math.sin(theta), Math.cos(theta));
    const A = (u, y, w) => m.on(v, u, y, w);
    flat(m, [A(0, end + .062, r + .033), A(a * .22, h - .295, a + .03), A(0, h - .163, a + .085),
      A(-a * .22, h - .295, a + .03)], inner ? '#cab598' : gold);
  }
}

// 每 칸의 난간에 마주 보는 사슴, 가운데의 소나무와 두 귀의 박쥐를 투각한다.
// 양쪽 면에 같은 윤곽이 보이도록 한 겹의 띠로 잇고, 선이 만나는 곳은 깊이를 다르게 한다.
function tracery(m, f, u, y, w, color, sx = 1) {
  return (path, thickness, layer = 0) => {
    const point = ([i, j], dx, dy) => m.on(f, u + sx * (i + dx), y + j + dy, w + layer * .009);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], x = b[0] - a[0], v = b[1] - a[1], k = thickness / (2 * Math.hypot(x, v));
      const points = [point(a, v * k, -x * k), point(b, v * k, -x * k), point(b, -v * k, x * k), point(a, -v * k, x * k)];
      flat(m, sx < 0 ? points.reverse() : points, color, brass);
    }
  };
}

function grille(m, f, u, half) {
  const low = floor + .104, high = floor + 1.014, l = u - half, r = u + half;
  beam(m, f, l, r, high - .07, high, -.072, .072, '#8b6535', 'ftu', brass);
  beam(m, f, l, r, low, low + .055, -.055, .055, ink, 'ft', brass);
  if (!m.fine) {
    for (const q of [-.81, -.405, 0, .405, .81]) pane(m, f, u + q * half - .044, u + q * half + .044, low + .055, high - .07, 0, gold);
    return;
  }
  for (const h of [low + .126, high - .151]) pane(m, f, l, r, h, h + .023, .022, gold, brass);
  const branch = tracery(m, f, u, low, .052, gold);
  branch([[-.16, .08], [.038, .265], [-.117, .443], [.006, .698]], .056);
  for (const s of [-1, 1]) {
    const stick = (t, d) => beam(m, f, u + s * t - d, u + s * t + d, low + .051, high - .07, -.034, .034, ink, 'flr', brass);
    stick(half - .071, .041); stick(.937, .021);
    const draw = tracery(m, f, u, low, .062, gold, s);
    draw([[0, .308], [.17, .46], [.33, .455], [.433, .55]], .038, 1);
    draw([[-.08, .492], [.12, .587], [.23, .602], [.319, .7]], .041, 2);
    draw([[0, .7], [.172, .739], [.371, .669], [.273, .645], [.112, .681]], .043, 3);
    draw([[.31, .434], [.49, .49], [.621, .445]], .047, 2);
    draw([[.45, .38], [.523, .335], [.72, .313], [.838, .417]], .085);
    draw([[.714, .31], [.814, .156], [.764, .094]], .032, 2);
    draw([[.528, .321], [.484, .184], [.554, .126]], .032, 2);
    draw([[.48, .358], [.388, .439], [.385, .565], [.298, .537]], .051, 4);
    draw([[.372, .55], [.46, .615], [.451, .689]], .029, 5);
    draw([[.429, .588], [.526, .62], [.559, .697]], .027, 6);
    draw([[.937, .572], [1.061, .658], [1.035, .523], [1.124, .452], [1.184, .535], [half - .072, .648]], .055);
    draw([[.957, .216], [1.036, .385], [1.154, .32], [1.095, .242], [1.055, .27]], .04, 2);
  }
}

// 낙양의 화병, 꽃줄기와 주두를 잇는 활 모양 장식.
function fringe(m, f, u, a) {
  const low = beamY - .084;
  const path = (s, pts, color, w) => flat(m, pts.map(([x, y]) => m.on(f, u + s * x, low - y, w)), color);
  for (const s of [-1, 1]) {
    path(s, [[a, 0], [a, .714], [a - .64, 0]], leaf, .086);
    if (!m.fine) continue;
    const goldLine = tracery(m, f, u, low, .114, gold, s);
    goldLine([[.051, -.12], [.315, -.263], [.616, -.283], [.847, -.383], [a - .086, -.664]], .057);
    goldLine([[.257, -.224], [.373, -.071], [.542, -.155], [.608, -.265]], .034, 1);
    goldLine([[.597, -.284], [.742, -.116], [.964, -.166], [a, -.042]], .044, 2);
    goldLine([[.766, -.344], [.916, -.257], [1.052, -.297], [1.127, -.548]], .042, 1);
    const plants = tracery(m, f, u, low, .123, leaf, s);
    plants([[.02, -.333], [.07, -.17], [.215, -.064]], .049, 1);
    path(s, [[.143, .076], [.215, -.005], [.288, .079], [.206, .145]], wine, .16);
    path(s, [[a - .186, .145], [a - .114, .278], [a - .286, .212]], ivory, .169);
  }
  if (!m.fine) return;
  path(1, [[-.114, .291], [.114, .291], [.077, .371], [-.077, .371]], '#608572', .135);
  path(1, [[-.077, .371], [.077, .371], [.171, .486], [.109, .653], [-.109, .653], [-.171, .486]], '#658e79', .145);
  pane(m, f, u - .148, u + .148, low - .702, low - .653, .152, gold, brass);
  pane(m, f, u - .164, u + .164, low - .513, low - .483, .154, ivory);
}

function veranda(m, f, bays, width) {
  const a = width * bays / 2;
  beam(m, f, -a, a, beamY - .118, beamY + .355, -.168, .168, wine, 'fu');
  if (m.fine) {
    pane(m, f, -a, a, beamY + .046, beamY + .139, .173, leaf);
    pane(m, f, -a, a, beamY - .114, beamY - .079, .186, gold);
  }
  for (let i = 0; i < bays; i++) {
    const u = width * (i + .5) - a;
    if (Math.abs(u) > .05) grille(m, f, u, width / 2 - .079);
    fringe(m, f, u, width / 2 - .114);
  }
}

function pillars(m) {
  for (const x of range(8, i => (i - 3.5) * bay)) column(m, x, Z, false);
  for (const x of range(6, i => (i - 2.5) * bay)) column(m, x, 1.5 * step, true);
  for (const s of [-1, 1]) {
    for (let i = 1; i <= 5; i++) column(m, s * X, Z - step * i, false);
    for (let i = 1; i <= 2; i++) column(m, s * 2.5 * bay, (1.5 - i) * step, true);
    veranda(m, face(s * X, 0, s, 0), 5, step);
  }
  veranda(m, face(0, Z, 0, 1), 7, bay);
  const top = m.finish('wood', '#845341');
  m.box(-7.48, 7.48, upper - .174, upper, 3.871, 4.529, top, 'fbru');
  for (const s of [-1, 1]) m.box(s * 7.1 - .327, s * 7.1 + .327, upper - .176, upper, -4.27, 3.871, top, 'lru');
}

function casement(m, f, u, door) {
  const a = door ? .934 : .65, low = floor + (door ? 0 : .93), top = floor + 2.991;
  const brick = m.finish('long-brick', '#8e5942');
  m.slab(f, u - a - .102, u + a + .102, low, top + .126, 0, .077, brick, 'flr');
  pane(m, f, u - a, u + a, low, top, .091, door ? '#624434' : '#414b48', { rough: .33 });
  if (!m.fine) return;
  for (const s of [-1, 1]) {
    const x = u + s * a / 2;
    pane(m, f, x - a / 2 + .061, x + a / 2 - .061, low + .084, top - .596, .11, door ? '#78553f' : '#6f7c74');
    for (let k = 1; k <= 2; k++) {
      const y = low + (top - .593 - low) * k / 3;
      pane(m, f, x - a / 2 + .061, x + a / 2 - .061, y - .023, y + .023, .13, ink);
    }
    pane(m, f, x - a / 2 + .061, x + a / 2 - .061, top - .48, top - .087, .105, '#77867e', { rough: .27 });
  }
  m.slab(f, u - a - .163, u + a + .163, top + .126, top + .247, 0, .148, m.finish('stone', '#c1b19a'), 'flrtu');
  if (!door) m.slab(f, u - a - .141, u + a + .141, low - .138, low, 0, .167, m.finish('stone', '#a89c8e'), 'flrt');
}

// 뒤편 부속실. 개방된 홀과 마주 보는 안쪽 벽이 회랑 사이로 보인다.
function rooms(m) {
  const wall = m.finish('long-brick', '#89817a'), red = m.finish('long-brick', '#8c563e');
  const a = 7.43, low = -7.128, high = -3.842;
  m.box(-a, a, floor, upper, low, high, wall, 'fblr');
  if (m.fine) {
    for (const h of [floor + .303, floor + .712, floor + 3.45, upper - .216]) {
      m.box(-a - .029, a + .029, h, h + .127, low - .023, high + .023, red, 'fblr');
    }
  }
  for (const s of [-1, 1]) {
    const long = face(0, s > 0 ? high : low, 0, s);
    for (const u of [-2, -1, 0, 1, 2]) casement(m, long, u * bay, !u);
    casement(m, face(s * a, (low + high) * .5, s, 0), 0, false);
  }
}

function roofs(m) {
  const roof = m.finish('metal-roof', tile, .34, .28), wood = m.finish('wood', '#8d6954');
  const back = -7.646, front = 7.626, half = 10.696, run = 7.928, z = (back + 4.992) / 2;
  const end = 5.123, ridge = 8.338, detail = m.finish('metal-roof', '#8b9888');
  const foot = 4.735, mid = 5.422, join = 6.802;
  const sheet = (pts, up = [0, 1, 0], finish = roof) => m.poly(pts, finish, up);
  // 세 면의 회랑 위 덧지붕과 팔작지붕 사이를 따라 얇은 돌림띠가 돈다.
  sheet([[-half, foot, front], [half, foot, front], [run, mid, 4.992], [-run, mid, 4.992]]);
  m.box(-half, half, foot - .166, foot, back, front, wood, 'flr');
  m.box(-run, run, mid - .211, mid, back, 4.992, wood, 'fblr');
  m.box(-run, run, upper, upper + .027, back, 4.992, m.finish('stucco', '#c3b399'), 'u');
  for (const s of [-1, 1]) {
    const a = s * half, b = s * run, t = s * end;
    sheet([[a, foot, front], [a, foot, back], [b, mid, back], [b, mid, 4.992]]);
    sheet([[b, mid, 4.992], [b, mid, back], [t, join, z - 2.965], [t, join, z + 2.965]]);
    sheet([[t, join, z - 2.965], [t, join, z + 2.965], [t, ridge, z]], [s, 0, 0], wood);
    // 정면과 뒷면을 두 물매로 나눠 합각 아래와 맞물린다.
    const edge = s > 0 ? 4.992 : back;
    sheet([[-run, mid, edge], [run, mid, edge], [end, join, z + s * 2.965], [-end, join, z + s * 2.965]]);
    sheet([[-end, join, z + s * 2.965], [end, join, z + s * 2.965], [end, ridge, z], [-end, ridge, z]]);
    const f = face(t, z, s, 0);
    for (const k of [-1, 1]) {
      const q = z + k * 2.965, e = k > 0 ? 4.992 : back;
      sheet([[b, mid + .034, e - k * .112], [b - .115 * s, mid + .034, e], [t - .092 * s, join + .027, q],
        [t, join + .027, q - k * .098]], [0, 1, 0], detail);
      m.sheet(f, [[0, ridge, .056], [k * 2.965, join, .056], [k * 2.965, join - .114, .056], [0, ridge - .114, .056]], detail);
    }
    if (m.fine) for (let j = -7; j <= 7; j++) {
      const u = j * .336;
      pane(m, f, u - .024, u + .024, join, ridge - .139 - .518 * Math.abs(u), .026, '#604632');
    }
    // 회랑 아래에서 올려다보는 경사 천장.
    const under = m.finish('wood', '#a4876b');
    sheet([[a, foot - .166, front], [a, foot - .166, back], [b, mid - .211, back], [b, mid - .211, 4.992]], [0, -1, 0], under);
    sheet([[a, foot - .166, back], [a, foot, back], [b, mid, back], [b, mid - .211, back]], [0, 0, -1], wood);
  }
  sheet([[-half, foot - .166, front], [half, foot - .166, front], [run, mid - .211, 4.992], [-run, mid - .211, 4.992]], [0, -1, 0], wood);
  m.box(-end - .085, end + .085, ridge - .046, ridge + .082, z - .091, z + .091, detail);
}

export function jeonggwanheon(lib, place) {
  const m = new Mason(lib, place);
  foundation(m);
  pillars(m);
  rooms(m);
  roofs(m);
  return m.build('jeonggwanheon');
}
