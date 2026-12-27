// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창덕궁)
// 부용정. 북쪽(-z)은 부용지, 동쪽(+x)은 현판이다. 평면과 난간은 국가유산청 해설, 절병통·취두·판벽은 2012년 수리 기록을 따른다.
import { Mason, face } from '../mason.js';
import { beam, doors, flat, lintel, nested, PAINT, pane, plaque, post, stairs, terrace, wings } from './parts-palace.js';
import { crests, eaves, finial, gables, roofShape, tiles } from './roof-palace.js';

const paint = { ...PAINT, post: '#8e392a', panel: '#406c56', board: '#9e3c31', paper: '#c4cebb', door: '#346751', lattice: '#316b59', gableTrim: .204 };
const H = 1.129, ceiling = 3.252, ze = 3.69;
const plan = [
  [-1.28, -3.65], [1.28, -3.65], [1.28, -1.28], [3.65, -1.28],
  [3.65, 1.28], [2.48, 1.28], [2.48, 2.48], [1.28, 2.48], [1.28, 3.65],
  [-1.28, 3.65], [-1.28, 2.48], [-2.48, 2.48], [-2.48, 1.28], [-3.65, 1.28],
  [-3.65, -1.28], [-1.28, -1.28],
];

/** 서로 직각인 지붕을 골추녀에서 자른다. 팔작 두 채를 겹치면 기와와 서까래가 안쪽에 남는다. */
function crossRoof(m, crossing = false) {
  const R = roofShape({ X: 5.04, Z: 2.67, y: ze, rise: 2.16, curl: .594, sweep: .17, gable: .52, over: .26, bend: .071, ridgeLength: 7.15 });
  const faces = R.faces.flatMap(side => !side.near ? side : [-1, 1].map(sign => ({
    ...side,
    at(t, d, free) {
      const cut = side.out(d) / (free ?? side.half(d));
      return side.at(sign * cut + (t + sign) * (1 - cut) / 2, d, free);
    },
  })));
  tiles(m, { ...R, faces }, m.finish('roof-tile', '#555c61', .32, .33));
  eaves(m, R, [3.91, 1.54, 3.648], paint, { crossed: true, pitch: .325, thick: .21 });
  gables(m, R, paint);
  crests(m, R, paint, { eagle: .61, height: .245, width: .272, white: false, dragon: 0, variant: 'curl', crossing });
}

/** 북쪽으로 내민 방의 아자살. 양쪽에 세로 띠를 두고 안쪽으로 한 번 꺾는다. */
function pondWindow(m, f, x, y, w) {
  const h = ceiling - .244;
  pane(m, f, -x, x, y, h, 0, '#b5c6be');
  const leaf = x / 2;
  for (let j = 0; j <= 4; j++) {
    const u = -x + leaf * j;
    pane(m, f, u - .032, u + .032, y, h, .063, paint.door);
    if (!m.fine || j === 4) continue;
    const bar = (a, b, c, d, w) => pane(m, f, u + leaf * a, u + leaf * c, y + (h - y) * b, y + (h - y) * d, w, paint.lattice);
    // 가로 세 단에 亞 자의 양쪽 획이 꺾여 마주 보인다.
    for (const t of [0, .329, .66, .98]) bar(.04, t, .96, t + .02, .04);
    for (let i = 0; i < 3; i++) {
      const t = .33 * i;
      for (const side of [1, -1]) {
        const x = a => side > 0 ? a : 1 - a;
        const part = (a, b, c, d) => bar(Math.min(x(a), x(c)), t + b, Math.max(x(a), x(c)), t + d, .047);
        part(.32, 0, .367, .093);
        part(.128, .084, .367, .1);
        part(.128, .093, .175, .243);
        part(.128, .233, .367, .249);
        part(.32, .244, .367, .34);
      }
    }
  }
  if (!m.fine) return;
  beam(m, f, -x, x, y - .04, y + .12, 0, w, paint.door);
}

/** 연못 쪽은 한 단 높은 계자난간, 남쪽 반 칸은 살이 교차하는 평난간이다. */
function pavilionRail(m, f, a, b, y, pond, short) {
  const red = '#88372c', green = '#386c56', h = pond ? .63 : .512;
  beam(m, f, a, b, y - .208, y + .055, -.13, .36, red, 'fu');
  if (!m.fine) {
    pane(m, f, a, b, y + .055, y + h - .092, .28, red);
    pane(m, f, a, b, y + h - .092, y + h, .34, green);
    return;
  }
  const top = y + h, n = Math.max(2, Math.round((b - a) / (short ? .46 : .33)));
  const u = j => a + .044 + (b - a - .088) * j / n;
  const depth = short ? .317 : .407;
  beam(m, f, a, b, top - .082, top, depth - .085, depth + .019, green, 'flrtu');
  for (let j = 0; j <= n; j++) {
    const x = u(j);
    if (short) {
      beam(m, f, x - .032, x + .032, y + .052, top - .075, .208, .299, red, 'flr');
      if (j === n) continue;
      const right = u(j + 1);
      for (const s of [-1, 1]) {
        const p = w => s === 1 ? w : 1 - w;
        const corner = (t, d) => m.on(f, x + (right - x) * t, y + .07 + p(t) * (h - .16) + d, .261 + s * .012);
        flat(m, [corner(0, -.019), corner(1, -.019), corner(1, .019), corner(0, .019)], green);
      }
    } else {
      const point = (v, w) => m.on(f, x + v, y + w * (h - .07), .272 + w * .106);
      flat(m, [point(-.04, .052), point(.04, .052), point(.029, .68), point(-.029, .68)], red);
      flat(m, [point(-.03, .67), point(.03, .67), point(.089, 1), point(-.089, 1)], red);
      pane(m, f, x - .04, x + .04, y - .207, y + .06, .372, '#9c5034');
    }
  }
  if (!short) beam(m, f, a, b, y + h * .42, y + h * .548, .239, .298, green);
}

function elevation(m, i) {
  const a = plan[i], b = plan[(i + 1) % plan.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), x = L / 2;
  const f = face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dz / L, -dx / L);
  const pond = i === 0 || i === 1 || i === 15, floor = pond ? H + .21 : H, width = x - .06;
  post(m, a, floor - .22, ceiling, .089, paint.post, { top: .078, sides: m.fine ? 8 : 4 });
  lintel(m, f, x, [-x, x], ceiling, .24, paint, { plate: 0, r: .09, decor: L > 1.7 });
  wings(m, f, x, [-x, x], ceiling, .4, .26, 2, paint);
  if (pond) pondWindow(m, f, width, floor, .06);
  else doors(m, f, -width, width, floor, ceiling - .24, 0, paint, { latticePitch: .117, sill: .154, leaves: L > 2 ? 4 : 2 });
  const rail = (a, b) => pavilionRail(m, f, a, b, floor, pond, L < 1.7);
  if (i === 3 || i === 13) {
    rail(-x - .17, -.614);
    rail(.614, x + .17);
  } else rail(-x - .17, x + .17);
}

/** 십자 모양 용마루 가운데에 놓은 절병통. */
function jar(m, y) {
  finial(m, y - .043, [
    [0, .39, true], [.16, .39], [.24, .31, true], [.305, .22],
    [.33, .156, true], [.384, .23], [.481, .274], [.602, .28, true],
    [.708, .24], [.79, .147], [.83, .124, true], [.89, .128],
    [.94, .16], [1.02, .175, true], [1.086, .17], [1.147, .131], [1.2, .081, true],
    [1.359, .094], [1.423, .142, true], [1.497, .131], [1.536, .075, true],
    [1.756, .052], [1.859, 0, true],
  ], { color: '#4c5052' });
}

export function buyongjeong(lib, place) {
  const m = new Mason(lib, place);
  terrace(m, [-4.81, 4.81, -1.65, 4.45], -1.3, .32, { cap: .16 });
  const oak = m.finish('wood', '#895638', .3, .25);
  m.box(-4, 4, H - .28, H, -1.6, 1.59, oak);
  m.box(-1.61, 1.61, H - .25, H + .21, -3.98, -1.54, oak);
  m.box(-2.75, 2.75, H - .28, H, 1.59, 2.77, oak);
  m.box(-1.61, 1.61, H - .28, H, 2.77, 3.96, oak);
  for (const sign of [-1, 1]) {
    const x = sign * 1.28, z = -3.65;
    // 수면의 네모 받침 위에 팔각 석주를 놓고 붉은 받침목을 마루까지 넓힌다.
    m.box(x - .435, x + .435, -1.49, -.9, z - .435, z + .435, m.finish('stone', '#bdb8ae', .3, .4));
    post(m, [x, z], -.956, .22, .328, '#b8b2a7', { top: .247, sides: 8, turn: Math.PI / 8 });
    post(m, [x, z], .18, H - .016, .169, '#783526', { top: .508, sides: 8, turn: Math.PI / 8 });
    stairs(m, face(sign * 4, 0, sign, 0), -.6, .6, H, .32, { count: 3, tread: .27, curb: 0 });
  }
  if (m.fine) for (const [x, z] of plan.slice(2)) {
    post(m, [x, z], .32, H - .19, .154, '#b7ac99', { sides: 4, top: .135 });
  }
  plan.forEach((_, i) => elevation(m, i));
  if (m.fine) {
    // 연못 건너 사진에서 정면과 북동쪽 기둥에 보이는 흰 주련판.
    for (const i of [1, 3]) {
      const [x, z] = plan[i], f = face(x, z, Math.SQRT1_2, -Math.SQRT1_2);
      beam(m, f, -.057, .057, 2.12, 2.945, .069, .1, '#d8cdb4', 'flru');
    }
    // 북쪽 두 석주와 마루 사이의 받침목을 두 방향으로 맞댄다.
    for (const x of [-1.28, 1.28]) for (const f of [face(x, -3.65, 1, 0), face(x, -3.65, 0, -1)]) {
      for (const d of [-1, 1]) {
        const r = .184 * d, t = .531 * d;
        flat(m, [[0, .288], [r, .288], [t, .883], [0, .883]].map(([u, v]) => m.on(f, u, v, .094)), '#843627');
      }
    }
  }
  // 십자 마루의 윗면과 같은 범위에 반자를 얹는다.
  for (const [x, back, front] of [[1.28, -3.65, -1.28], [3.65, -1.28, 1.28], [2.48, 1.28, 2.48], [1.28, 2.48, 3.65]]) {
    flat(m, [[-x, ceiling, back], [x, ceiling, back], [x, ceiling, front], [-x, ceiling, front]], paint.soffit);
  }
  crossRoof(m);
  crossRoof(nested(m, 0, 0, 0, Math.PI / 2), true);
  jar(m, ze + 2.322);
  plaque(m, face(3.65, 0, 1, 0), 0, 3.118, .34, .912, .308, '芙蓉亭', { tilt: .095, frame: .031, thick: .108, rim: '#693727', board: '#f2e8d6', ink: '#231d1b' });
  return m.build('buyongjeong');
}
