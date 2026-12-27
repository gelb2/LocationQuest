// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창경궁)
// 창경궁의 전각과 행각. 동쪽을 보는 궁궐이라 모형의 앞(z)이 동쪽이다. 행각은 명정전 윤곽의 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { PAINT, beam, cloister, flat, hall, pane, plaque, post, stairs, stations, terrace } from './parts-palace.js';
import { ridge, roundRafter, skin } from './roof-palace.js';
import { threeGates, transom } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

// 명정전은 닫힌 모습에서 열 쪽의 분합문을 가운데 세 칸에 달고 퇴칸마다 창 두 쪽을 단다.
const widths = [2.949, 3.954, 4.224, 3.954, 2.949], depths = [2.86, 3.92, 2.86];
const timber = { ...PAINT, door: '#865d42', lattice: '#c59b62', panel: '#936745', paper: '#a89b82', petals: '#d5b680', post: '#7d3a2b', beam: '#476854', arm: '#487662', arm2: '#845844', tongue: '#8b765c', board: '#773d2c', rafter: '#627954', flying: '#3c715e', dot: '#bfa779' };

// 궁판 사이의 가로대와 검게 칠한 경첩. 퇴칸 창 아래에는 경첩 대신 전돌이 온다.
function hinge(m, f, y) {
  const bays = stations(widths), iron = '#36302c', worn = '#a78a64', metal = { rough: .67, metal: .31 };
  for (const i of [1, 2, 3]) {
    const a = bays[i] + .196, b = bays[i + 1] - .196, n = i === 2 ? 4 : 3;
    for (const h of [.24, .55, .885]) pane(m, f, a, b, y + h - .043, y + h + .043, .086, '#70452f');
    for (let j = 0; j <= n; j++) {
      const x = a + (b - a) * j / n;
      pane(m, f, x - .024, x + .024, y + .18, y + .96, .095, iron, metal);
      for (const h of [.24, .55, .885]) {
        const at = (u, v, d) => m.on(f, x + u, y + h + v, d);
        flat(m, [at(-.127, 0, .104), at(-.08, -.042, .104), at(0, -.087, .104), at(.08, -.042, .104), at(.127, 0, .104), at(0, .095, .104)], iron, metal);
        pane(m, f, x - .021, x + .021, y + h - .011, y + h + .02, .112, worn, metal);
      }
    }
  }
}

// 서쪽 툇간. 본채 뒤쪽 기둥 줄과 한 칸 떨어진 네모기둥을 잇고 낮은 맞배를 얹는다.
function backPassage(m, y) {
  const tile = m.finish('roof-tile', '#5c6066', .38, .5), cap = m.finish('stucco', '#73797a', .36, .5);
  const stone = m.finish('stone', '#b9b3a7', .34, .44), depth = 7.33, eave = y + 3.23, crown = eave + 1.13;
  const end = 9.52, spine = -6.19, posts = stations(widths), faceX = face(0, 0, 1, 0);
  for (const x of posts) {
    // 뒤 복도에서는 본채와 이어지는 보의 양 끝에 초록색 주두를 괸다.
    m.box(x - .26, x + .26, y, y + .16, -depth - .26, -depth + .26, stone, 'fblrt');
    post(m, [x, -depth], y + .16, eave - .18, .26, timber.post, { sides: 4 });
    const along = { ...faceX, ox: x };
    beam(m, along, 4.7, depth + .17, eave - .533, eave - .175, -.162, .162, timber.beam, 'fu');
    if (m.fine) {
      pane(m, along, 5.28, 6.92, eave - .477, eave - .226, .174, '#af9c71');
      pane(m, along, 5.32, 6.88, eave - .441, eave - .26, .186, '#718667');
      for (const v of [5.05, 7.21]) {
        const s = v > 6 ? -1 : 1;
        flat(m, [[0, -.54], [.36, -.54], [.2, -.595], [.08, -.736], [0, -.76]].map(([u, h]) => m.on(along, v + u * s, eave + h, .169)), timber.arm);
        beam(m, along, v - .21, v + .21, eave - .554, eave - .385, -.21, .215, timber.board, 'flru');
      }
    }
  }
  beam(m, north(-depth), -9.21, 9.21, eave - .267, eave, -.177, .197, timber.beam, 'fut');
  const rows = m.fine ? [0, .27, .48, .7, 1] : [0, .45, 1];
  const at = (x, d, side) => [x, eave + 1.13 * d * (.69 + .31 * d) + .102 * (x / end) ** 2, spine + side * (1 - d) * 2.27];
  const columns = m.fine ? [-1, -.79, -.5, -.25, 0, .25, .5, .79, 1] : [-1, 0, 1];
  for (const s of [1, -1]) {
    skin(m, rows.map(d => columns.map(t => [...at(t * end, d, s), t * end, d])), tile);
    for (const x of [-end, end]) ridge(m, rows.map(d => at(x, d || -.025, s)), .185, .104, cap);
    if (s === 1) continue;
    const f = north(spine - 2.27);
    for (const [i, t] of columns.slice(1).entries()) {
      const a = at(columns[i] * end, 0, s), b = at(t * end, 0, s);
      flat(m, [a, b, [b[0], b[1] - .26, b[2]], [a[0], a[1] - .26, a[2]]], timber.eave);
    }
    if (m.fine) for (let j = 0; j < 49; j++) {
      const u = end * (2 * (j + .5) / 49 - 1), high = at(u, 0, s)[1] - .192;
      roundRafter(m, f, [u, eave + .095, -1.17], [u, high, .03], .1, timber, true);
      pane(m, f, u - .088, u + .088, high + .017, high + .163, .02, '#858374');
    }
  }
  ridge(m, columns.map(t => at(t * (end + .076), 1, -1)), .246, .231, cap);
  flat(m, [[-end, eave - .12, -4.72], [end, eave - .12, -4.72], [end, eave - .12, -8.46], [-end, eave - .12, -8.46]], timber.soffit);
  for (const x of [-end, end]) {
    const a = at(x, 0, -1), b = at(x, 1, -1), c = at(x, 0, 1);
    flat(m, [[x, eave - .13, a[2]], a, b, c, [x, eave - .13, c[2]]], '#beab8c');
    if (!m.fine) continue;
    for (const s of [-1, 1]) for (let i = 1; i < rows.length; i++) {
      const edge = (j, down) => {
        const [, h, z] = at(x, rows[j], s);
        return [x + .124 * Math.sign(x), h - down, z];
      };
      flat(m, [edge(i - 1, 0), edge(i, 0), edge(i, .277), edge(i - 1, .277)], '#a64b36');
    }
  }
  // 중앙 어칸 너비의 복도각 한 칸만 뒤로 잇는다. 빈양문 쪽 복도와 건복문은 별도 윤곽이다.
  const far = -10.56, near = -6.99, run = 3.76;
  terrace(m, [-2.52, 2.52, far + .1, -7.92], -.38, y - .48, { cap: .29 });
  stairs(m, north(-7.9), -1.89, 1.89, y, y - .48, { count: 2, tread: .33, curb: 0 });
  for (const s of [-1, 1]) {
    const x = 2.112 * s;
    post(m, [x, far + .63], y - .48, eave - .25, .235, timber.post, { sides: 4 });
    const f = face(x, 0, s, 0), a = s > 0 ? -near : far, b = s > 0 ? -far : near;
    beam(m, f, a, b, eave - .46, eave - .05, -.186, .2, timber.beam, 'fu');
    if (m.fine) {
      const rim = face(run * s, 0, s, 0);
      for (let i = 0; i < 9; i++) {
        const u = a + (i + .5) * (b - a) / 9;
        roundRafter(m, rim, [u, eave + .112, -1.49], [u, eave - .31, .012], .086, timber, true);
      }
    }
    const p = (z, d) => [run * (1 - d) * s, eave - .15 + (crown - eave + .12) * d * (.72 + .28 * d), z];
    skin(m, rows.map(d => [near, far].map(z => [...p(z, d), z, d])), tile);
    ridge(m, rows.map(d => p(far, d || -.014)), .212, .121, cap);
    const u = s * run, side = eave - .15;
    flat(m, [[u, side - .23, near], [u, side - .23, far], [u, side, far], [u, side, near]], timber.eave);
    flat(m, [[0, side - .22, far], [u, side - .22, far], p(far, 0), p(far, 1)], timber.board);
    flat(m, [[0, side, near], [0, side, far], p(far, 0), p(near, 0)], timber.soffit);
  }
  ridge(m, [[0, crown - .03, near], [0, crown - .03, far - .071]], .232, .192, cap);
  beam(m, north(far + .63), -2.28, 2.28, eave - .617, eave - .287, -.161, .165, timber.beam, 'fu');
}

// 바깥 계단의 무늬 없는 돌과 달리 답도 바로 아래의 세 돌에는 당초무늬 띠가 보인다.
function scrolls(m, z, y, h) {
  const f = south(z + .373 * 5), middle = y + h / 2;
  if (!m.fine) return;
  for (const [x, half] of [[0, .49], [-.935, .415], [.935, .415]]) {
    pane(m, f, x - half, x + half, middle - .092, middle + .092, .008, '#998b78');
    pane(m, f, x - half + .018, x + half - .018, middle - .076, middle + .076, .016, '#bcaf9a');
    // 밝은 테를 두른 작은 덩굴이 가운데 잎에서 양쪽 끝으로 말린다.
    for (const sign of [1, -1]) {
      const path = [[0, -.039], [.13, .02], [.25, .052], [.38, .031], [.41, -.011], [.34, -.032], [.27, -.016], [.48, -.043], [.59, -.022], [.71, .032], [.8, .032], [.86, -.018], [.8, -.043]];
      const p = (i, d) => m.on(f, x + sign * half * path[i][0], middle + path[i][1] + d, .025 + d * .28);
      for (let i = 1; i < path.length; i++) flat(m, [p(i - 1, -.012), p(i, -.012), p(i, .012), p(i - 1, .012)], '#d7cbb1', { upper: '#8a7b6a' });
    }
  }
}

/** 명정전: 낮은 두 단 월대 위 단층 팔작지붕, 정면 5칸 측면 3칸, 다포. */
export function myeongjeongjeon(lib, place) {
  const m = new Mason(lib, place), low = .26, high = 1.49, y = 2.05;
  // 어도 끝 지면에서 윗월대까지 약 2.5m. 서쪽의 비탈을 남기고 세 면에 두 단을 쌓는다.
  terrace(m, [-13.6, 13.6, 2, 19.5], -1.8, low, { courses: 2, cap: .39, courseHeight: .61 });
  terrace(m, [-12.6, 12.6, -4.1, 16.3], -.8, high, { courses: 2, cap: .388, courseHeight: .465 });
  terrace(m, [-11.4, 11.4, -7.8, 7.2], -.4, y, { cap: .32 });
  for (const [z, top, floor] of [[19.6, low, -.95], [16.4, high, low]]) {
    scrolls(m, z, floor, (top - floor) / 5);
    stairs(m, south(z), -2.47, 2.47, top, floor, { path: 1, tread: .373, count: 5, curb: .266, carved: 'lobed', guards: 'flanking' });
  }
  stairs(m, south(7.3), -2.11, 2.11, y, high, { count: 2, curb: 0 });
  stairs(m, face(12.7, 11.82, 1, 0), -1.19, 1.19, high, -.47, { curb: .29, tread: .29 });
  stairs(m, face(-12.7, 12.42, -1, 0), -1.19, 1.19, high, -.68, { curb: .29, tread: .29 });
  hall(m, {
    y, beasts: 5, pitch: .432, paint: timber,
    levels: [{
      bays: [widths, depths], h: 4.284, roundBase: true,
      r: .28, fill: ['vfffv', 'vfffv', 'v', 'v'], leaves: [[2, 3, 4], [2, 3]], transom: .52, sill: .274, eave: 2.43, drop: .292,
      bracket: { height: 1.4, out: 1, tiers: 3, spine: true, between: [[1, 2, 2], [1, 2]] },
    }],
    roof: { rise: 4.93, ridgeLength: 18.8, gableDepth: 10.5, curl: 1.062, sweep: .46, bend: .697, eagle: .886, crest: .71 },
  });
  if (m.fine) for (const f of [south(4.82), north(-4.82)]) hinge(m, f, y);
  backPassage(m, y);
  plaque(m, south(4.82), 0, y + 5.165, 1.35, 1.94, .676, '明政殿', { board: '#2f2720', rim: '#6e5946', ink: '#f6dfad', thick: .113 });
  return m.build('myeongjeongjeon');
}

/** 명정문: 단층 팔작지붕, 정면 3칸 측면 2칸, 다포. */
export function myeongjeongmun(lib, place) {
  const m = new Mason(lib, place), y = 1.32, apron = .17;
  terrace(m, [-8.96, 8.96, -4.4, 4.4], -1, y, { courses: 4, courseHeight: .34 });
  // 여덟 단의 좌우 계단과 두 단 높은 어도 사이에만 소맷돌이 있다.
  for (const [a, b] of [[-6.414, -3.72], [3.72, 6.414]]) stairs(m, south(4.5), a, b, y, -.245, { count: 8, tread: .257, curb: 0 });
  stairs(m, south(4.5), -3.36, 3.36, y, apron, { count: 6, tread: .267, curb: .36 });
  stairs(m, south(6.102), -3.36, 3.36, apron, -.19, { count: 2, tread: .9, curb: 0 });
  // 안뜰에서는 계단 없이 문턱으로 다가선다. 지형 격자와의 단차는 어도 쪽 박석의 경사로 흡수한다.
  const stone = m.finish('stone', '#bcb5a5', .3, .4);
  m.poly([[-7.37, y, -4.5], [7.37, y, -4.5], [7.37, .03, -10.8], [-7.37, .03, -10.8]], stone, [0, 1, -.2]);
  for (const x of [-7.37, 7.37]) m.poly([[x, y, -4.5], [x, .03, -10.8], [x, -.42, -10.8], [x, -.42, -4.5]], stone, [Math.sign(x), 0, 0]);
  m.slab(north(-10.8), -7.37, 7.37, -.42, .03, -.12, 0, stone, 'f');
  // 정면은 실록사전의 현재 칸 너비를, 측면과 기둥 높이는 궁궐지의 자 수를 썼다.
  const centre = 2.4, half = centre + 4.5, depth = 3.06, h = 4.284, height = 2.95;
  hall(m, { y, beasts: 5, pitch: .44, levels: [{ bays: [[4.5, 2 * centre, 4.5], [depth, depth]], exposed: true, coffer: true, h, r: .274, roundBase: true, fill: ['o', 'o', 'a', 'a'], eave: 2.1, bracket: { height: 1.42, out: .97, tiers: 2, between: [[1, 2], [1, 1]] } }], roof: { X: 9.39, Z: 6.35, rise: 3.86, ridgeLength: 13.52, gableDepth: 6.6, curl: 1.01, sweep: .42, eagle: .87, crest: .61 } });
  threeGates(m, y, { half, centre, r: .274, top: h + .62, height, open: 1.52, roundBase: true });
  for (const [a, b] of [[-half, -centre], [-centre, centre], [centre, half]]) transom(m, a + .22, b - .22, y + height + .36);
  plaque(m, south(depth), 0, y + h + .54, 1.05, 1.67, .696, '明政門', { board: '#27231d', ink: '#f6dfad', rim: '#67553f', thick: .091 });
  return m.build('myeongjeongmun');
}

// 실측 격자의 바닥은 남행각이 명정문보다 22cm 낮고 북행각이 56cm 높다.
// 명정문 앞 두 날개의 기단은 같은 높이에 맞추고 복랑의 가운데 기둥도 두리기둥으로 한다.
const arcade = { h: 3.2, rise: 2.48, middle: true, spur: true, r: .192, pitch: .6, paint: { earth: '#c4ab8a', soffit: '#433d32', rafter: '#688879', beam: '#486c5b' } };
const frontWing = (out, height) => ({
  ...arcade, half: 4.75, innerBays: [1, 8, out ? 4 : 3],
  courses: [[height + .15], [height], [height]],
  left: out ? ['u', 'a', 'a'] : 'o', right: out ? 'o' : ['u', 'a', 'a'], closed: [false, true],
});
// 마당 양쪽의 옆문은 바깥길과 만나는 한 칸씩이다. 칸의 중심을 벽면 좌표에서 찾는다.
const passage = centre => (m, f, u) => Math.abs(f.oz + f.tz * u - centre) < 1.6;

/** 명정전 남행각: 명정문 남쪽에서 문정전 앞까지. */
export function myeongjeongSouth(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-37.9, 8.2], [-37.6, 73], [-37.1, 131], [-34, 141.6]], {
    ...arcade, half: 5.1, innerBays: [20, 18, 3], left: 'a', right: 'o', closed: [false, true],
    courses: [[3.23, 2.63, 2.04, 1.51, 1.14], [.73, .43], [.43]], bayAt: passage(36),
  });
  cloister(m, [[-6.03, 71.59], [-8.43, 71.71], [-37.6, 73], [-48, 73.6]], frontWing(false, 1.24));
  cloister(m, [[-64.8, 5.7, 2.2], [-26.3, 5.4, 2.7]], { half: 2.85, base: .76, eave: .9, h: 2.8, rise: 1.7, bay: 2.8, left: 'bs', right: 'sd' });
  return m.build('myeongjeong-south');
}
/** 명정전 북행각: 명정문 북쪽에서 명정전 옆까지. */
export function myeongjeongNorth(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[39.7, -4.7], [40.5, 69.3], [44.4, 138.4]], {
    ...arcade, half: 4.9, innerBays: [24, 21], left: 'o', right: 'a',
    courses: [[3.36, 2.89, 2.31, 1.73, 1.15, .68], [.05, -.31]], bayAt: passage(42),
  });
  cloister(m, [[7.39, 70.66], [9.79, 70.55], [40.5, 69.3], [51.3, 68.6]], frontWing(true, .46));
  cloister(m, [[21.9, -19.5, 3.2], [21.9, 3.6, 2.5], [35, 3.4, 2.4]], { half: 3, base: .72, eave: .9, h: 2.8, rise: 1.8, bay: 2.9, left: 'sd', right: 'sd', closed: [true, false] });
  return m.build('myeongjeong-north');
}
