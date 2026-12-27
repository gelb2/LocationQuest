// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#한국은행-화폐박물관)
// 한국은행 화폐박물관(옛 본관, 1912, 화강석 2층). 윤곽은 대장 11140000083330, 정면(남동)은 위키미디어 공용 Bank of Korea 20070103.jpg, 지붕은 브이월드 항공 사진.
// 원점은 정면 왼쪽 끝과 정면 가장 바깥선이 만나는 곳. 앞쪽 옆벽과 지붕은 Namdaemun-ro, Seoul.jpg에서 확인했다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { towerRoof, wingRoof, wingWall } from './bank-wing-modern.js';
import { balusters, belt, column, cover, dome, drum, hipRoof, holesAt, opening, pediment, stairs, wall, walls, metal, sheet, edges } from './parts-modern.js';

const ring = [[20.6, -39.3], [6.8, -38.6], [6.5, -36.6], [.1, -36.8], [0, -41.3], [2.1, -43], [2.3, -58.3], [26.1, -58.2], [25.9, -50.8], [35.3, -50.2], [35.2, -44.5], [45.5, -44.2], [45.6, -46.6], [53.9, -46.7], [53.9, -44.1], [63.7, -44.3], [63.7, -50.7], [75, -50.1], [75, -47.9], [83, -47.4], [82.8, -38.5], [74.9, -39.1], [75.2, 0], [63.4, 0], [63.4, -7], [35, -7], [35, 0], [23.4, 0], [23.7, -3.6], [20.6, -11.9]];
const towers = [[20.9, -7.3], [77.9, -7]];
const slate = '#495653', domeGreen = '#444941', frame = '#746452';

// 청동 안판 위에 가운데 원형 테두리와 양쪽으로 풀리는 덩굴을 잇는다.
function scrolls(m, f, c, h, w, size, finish) {
  const circle = (radius, t) => [c + size * radius * Math.cos(t), h + size * radius * Math.sin(t)];
  const ring = r => Array.from({ length: 17 }, (_, j) => circle(r, Math.PI * j / 8));
  m.band(f, ring(.4), w + .07, ring(.52), w + .015, finish);
  m.band(f, ring(.21), w + .14, ring(.35), w + .04, finish);
  for (const s of [-1, 1]) {
    for (const [u, y, r] of [[1.01, -.01, .48], [1.97, -.19, .33], [2.6, -.35, .17]]) {
      const curl = width => Array.from({ length: 13 }, (_, k) => {
        const a = Math.PI * (1.16 - k * .16), t = r * (.95 - k / 16) + width;
        return [c + s * size * (u + Math.cos(a) * t), h + size * (y + Math.sin(a) * t)];
      });
      m.band(f, curl(0), w + .04, curl(.1), w + .112, finish);
    }
    m.band(f, [[.26, .47], [1.06, .58], [2.21, .22], [3.1, -.44]].map(([x, y]) => [c + s * size * x, h + size * y]), w + .036,
      [[.26, .54], [1.06, .68], [2.21, .29], [3.1, -.39]].map(([x, y]) => [c + s * size * x, h + size * y]), w + .106, finish);
  }
}

function plaque(m, f, u, y, w, face, rim) {
  const shield = [[-.36, .31], [0, .12], [.36, .31], [.36, 1.04], [-.36, 1.04]];
  m.plate(f, shield.map(([x, dy]) => [u + x, y + dy]), [], w + .14, face, { rim: .155 });
  for (const [a, b, k] of [[1.01, 1.11, .53], [1.16, 1.28, .48]]) {
    m.slab(f, u - k, u + k, y + a, y + b, w, w + .2, rim, 'flrtu');
  }
}


export function bankOfKoreaMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('stone', '#d8d2c2', .25, .35), base = m.finish('stone', '#b9b3a5', .35, .45), trim = m.finish('concrete', '#e2ddce', .2, .3), shade = m.finish('concrete', '#a9a394', .3, .4);
  const bronze = m.finish('metal-roof', '#584d43', .24, .33), relief = m.finish('metal-cassette', '#998964', .25, .35);
  const low = { tone: '#5d5149', y0: 1.95, y1: 5.52, bars: [5, 4] }, high = { tone: '#695b4f', y0: 7.19, y1: 10.27, arch: .25, bars: [5, 3] };
  const sides = new Set([0, 2, 19, 20, 21, 23, 25, 29]);
  const special = e => (e.nz > .9 && e.mid[1] > -9) || sides.has(e.i);
  walls(m, ring, -1.5, 11.5, granite, { skip: special });
  // 북동쪽의 네모난 탑과 긴 벽, 남서쪽 창 넷. 벽의 기울기를 따라 창턱을 놓는다.
  for (const { f, length, i } of edges(ring).filter(e => [19, 20, 21, 29].includes(e.i))) {
    if (i === 19 || i === 20) {
      wall(m, f, 0, length, -1.5, 14.62, granite, holesAt([length * .28, length * .72], [
        { y0: 1.67, y1: 4.38, w: 1.21, bars: [1, 2] }, { y0: 6.79, y1: 9.08, w: 1.1, bars: [1, 1] },
        { y0: 11.6, y1: 13.7, w: 1.13, arch: .565, bars: [1, 0] },
      ]), { frame, depth: .21, trim });
      continue;
    }
    const at = i === 29 ? [6.47, 12.04, 17.89, 23.24] : [17.74, 24.77, 31.23, 36.38];
    // 탑에 가장 가까운 칸은 좁다. 이곳에서는 위층과 아래층의 창 높이도 다르다.
    wall(m, f, 0, length, -1.5, 11.5, granite, at.flatMap((x, k) => {
      const width = i === 29 && k === 2 ? 2.87 : 1.72;
      return holesAt([x], [{ ...low, w: width, bars: [2, 3] }, { ...high, w: width, bars: [2, 3] }]);
    }), { frame, trim, depth: .24, seed: i });
    if (m.fine) {
      for (const x of at) for (const s of [-1, 1]) {
        m.slab(f, x + s * 1.82 - .34, x + s * 1.82 + .34, 9.74, 10.98, 0, .16, trim, 'flru');
      }
      if (i === 29) balusters(m, f, .16, length, 11.55, 1.15, trim, { pitch: .67 });
    }
  }
  const northeast = [[74.89, -47.94], [83, -47.4], [82.8, -38.5], [74.9, -39.1]];
  walls(m, northeast, 11.48, 14.62, granite, { skip: e => e.i === 1 || e.i === 2 });
  belt(m, northeast, 14.36, 15.13, .38, trim, undefined, 14.73);
  cover(m, northeast, 14.73, slate);
  hipRoof(m, 75, 82.76, -47.44, -39.01, 14.73, 1.18, slate, { material: metal, over: .09, run: 2.79 });
  drum(m, 78.94, -43.11, 2.44, 2.86, 15.55, 16.89, null, { sides: 20, color: domeGreen, material: metal });
  dome(m, 78.94, -43.11, 2.86, 16.89, 2.72, domeGreen, { sides: 20, rings: 6 });
  drum(m, 78.94, -43.11, .41, .29, 19.49, 20.28, null, { sides: 8, color: frame, material: metal });
  drum(m, 78.94, -43.11, .33, .018, 20.28, 22.34, null, { sides: 7, color: frame, material: metal });
  // 두 날개의 안쪽 벽 한 칸씩과 남서쪽의 쌍창 네 쌍.
  for (const e of edges(ring).filter(e => [0, 2, 23, 25].includes(e.i))) {
    if (e.i < 3) {
      wingWall(m, e, granite, trim, frame);
      continue;
    }
    const at = [e.length / 2];
    const windows = holesAt(at, [{ ...low, w: 3.02 }, { ...high, w: 2.82 }]);
    wall(m, e.f, 0, e.length, -1.5, 11.5, granite, windows, { frame, trim, seed: e.i });
    if (m.fine) for (const x of at) balusters(m, e.f, x - 1.23, x + 1.23, 6.03, 1.15, trim, { pitch: .38 });
  }
  const south = z => face(0, z, 0, 1);
  wall(m, south(-7), 35, 63.4, -1.5, 11.5, granite, [
    ...holesAt([37.99, 43.65, 54.95, 60.61], [{ ...low, w: 2.98 }, { ...high, w: 2.89 }]),
    { u0: 47.9, u1: 50.7, y0: 1.2, y1: 5.1, arch: 1.2, door: true, bars: [1, 1] }, { ...high, u0: 47.88, u1: 50.72 }], { frame, trim, seed: 11 });
  if (m.fine) {
    for (const u of [37.99, 43.65, 49.3, 54.95, 60.61]) {
      balusters(m, south(-7), u - 1.42, u + 1.42, 5.99, 1.21, trim, { pitch: .31 });
      for (const x of [u - 2.1, u + 2.1]) {
        m.slab(south(-7), x - .25, x + .25, 9.91, 10.94, 0, .2, trim, 'flru');
        m.slab(south(-7), x - .37, x + .37, 10.69, 10.96, 0, .27, trim, 'flru');
      }
    }
  }
  for (const [a, b] of [[23.4, 35], [63.4, 75.2]]) {
    const c = (a + b) / 2, f = south(0);
    wall(m, f, a, b, -1.5, 12.4, granite, holesAt([c], [{ ...low, w: 3.21 }, { ...high, w: 3.08 }]), { frame, trim, seed: a });
    if (m.fine) {
      m.leaf(f, opening(c - 1.57, c + 1.57, -.15, .79, .46).map(p => [...p, .249]), '#363735', metal);
      for (let t = -7; t <= 7; t++) {
        const x = c + t * .19;
        m.slab(f, x - .03, x + .03, -.02, .8 - Math.abs(t / 19), .24, .29, base, 'f');
      }
    }
    if (m.fine) balusters(m, f, c - 1.52, c + 1.52, 5.99, 1.21, trim, { pitch: .37 });
    // 두 층을 꿰는 벽기둥과 머리 장식.
    for (const u of [a + .6, a + 2.9, b - 2.9, b - .6]) {
      m.slab(f, u - .42, u + .42, 1.1, 11.6, 0, .22, trim, 'flr');
      if (m.fine) { m.slab(f, u - .58, u + .58, 10.9, 11.6, 0, .34, trim, 'flrtu'); plaque(m, f, u, 9.65, .22, granite, trim); }
    }
    m.slab(f, a - .1, b + .1, 11.6, 12.72, 0, .4, trim, 'flru');
    pediment(m, f, a + .2, b - .2, 12.72, 2.9, bronze, { inner: shade, out: .45, thick: .24 });
    if (m.fine) {
      const path = (x, y, peak) => [[c - x, y], [c, peak], [c + x, y]];
      m.sheet(f, [[a + .77, 12.85, .07], [b - .77, 12.85, .07], [c, 15.34, .07]], bronze);
      m.band(f, path(5.22, 12.87, 15.34), .12, path(4.87, 12.86, 15.17), .17, relief);
      scrolls(m, f, c, 13.56, .1, 1.03, relief);
      m.slab(f, c - .34, c + .34, 10.08, 10.62, 0, .32, trim, 'flru');
      for (const s of [-1, 1]) {
        const x = c + 4.79 * s;
        m.box(x - .51, x + .51, 12.53, 13.93, -2.12, -.84, granite);
        m.box(x - .66, x + .66, 13.87, 14.1, -2.22, -.74, trim, 'fblrtu');
      }
    }
    // 박공 위 둥근 장식.
    m.plate(f, opening(c - 1.1, c + 1.1, 15.6, 16.9, 1.1), [], .1, trim, { rim: .5, back: true });
    if (m.fine) {
      const arc = r => opening(c - r, c + r, 15.51, 15.84 + r, r, 14).slice(2);
      m.sheet(f, arc(.7).map(p => [...p, .13]), shade);
      m.band(f, arc(.71), .11, arc(.83), .28, trim);
      m.band(f, arc(.83), .28, arc(1.03), .12, granite);
      m.sheet(f, arc(.44).map(p => [...p, .22]), trim);
    }
    // 두 박공에서 뒤쪽 가로 마루까지 이어지는 맞배. 박공 뒷판과 양쪽 처마 밑을 함께 닫는다.
    m.box(a, b, 11.48, 12.48, -36.5, -.01, base, 'blr');
    hipRoof(m, a, b, -36.5, 0, 12.48, 3.14, slate, { gable: true, along: 'z', over: 0, end: granite, material: metal });
  }
  // 기단, 1층과 2층 사이 줄띠, 처마.
  belt(m, ring, -1.5, 1.1, .22, base);
  if (m.fine) belt(m, ring, 5.5, 5.95, .25, trim);
  belt(m, ring, 10.95, 11.55, .55, trim);
  // 지붕 난간.
  if (m.fine) {
    for (const [u0, u1, z] of [[35, 45.4, -7], [53.2, 63.5, -7]]) balusters(m, south(z), u0, u1, 11.55, 1.25, trim);
    balusters(m, face(2.3, 0, -1, 0), -58, -43, 11.55, 1.1, trim, { pitch: .8 });
    balusters(m, face(75, 0, 1, 0), 11, 38.5, 11.55, 1.1, trim, { pitch: .8, w1: .24 });
  } else balusters(m, south(-7), 35, 63.5, 11.55, 1.25, trim);
  // 중앙 돌출부의 아치. 둥근 지붕은 앞에서 뒤까지 같은 단면을 잇는다.
  const mid = south(-5.25);
  m.box(46.75, 51.85, 11.23, 12.33, -9.12, -5.26, granite, 'fblrtu');
  wall(m, mid, 46.8, 51.8, 12.28, 14.14, granite,
    holesAt([47.78, 49.3, 50.82], [{ y0: 12.48, y1: 13.98, w: .92, arch: .46, bars: [0, 0] }]),
    { glass: '#282419', frame, depth: .54, rim: .64, back: true });
  for (const s of [-1, 1]) {
    const f = face(49.3 + 2.5 * s, -7.19, s, 0);
    wall(m, f, -1.94, 1.94, 12.28, 14.14, granite, holesAt([-.86, .86],
      [{ y0: 12.48, y1: 13.98, w: 1.1, arch: .55, bars: [0, 0] }]), { glass: '#282419', depth: .38 });
  }
  m.box(46.78, 51.82, 14.1, 14.55, -9.17, -4.97, trim, 'fblrtu');
  m.box(46.8, 51.8, 12.3, 14.1, -9.13, -8.98, granite, 'b');
  const line = r => Array.from({ length: m.fine ? 17 : 9 }, (_, i) => {
    const a = i * Math.PI / (m.fine ? 16 : 8);
    return [49.3 + r * Math.cos(a), 14.55 + r * Math.sin(a)];
  });
  const rim = line(2.43);
  for (const z of [-4.95, -9.13]) m.poly(rim.map(([x, y]) => [x, y, z]), trim, [0, 0, z < -7 ? -1 : 1]);
  for (let i = 1; i < rim.length; i++) {
    const a = rim[i - 1], b = rim[i];
    sheet(m, [[...a, -4.95], [...b, -4.95], [...b, -9.13], [...a, -9.13]], slate, metal);
  }
  if (m.fine) {
    m.sheet(mid, line(1.51).map(p => [...p, .34]), bronze);
    scrolls(m, mid, 49.3, 14.86, .35, .47, relief);
    m.band(mid, line(1.5), .39, line(1.86), .5, trim);
    m.band(mid, line(2.13), .36, line(2.44), .49, trim);
  }
  // 현관 지붕의 녹색 바닥, 기둥 두 쌍, 좌우 난간과 앞 계단.
  for (const x of [46.72, 51.88]) for (const z of [1.12, -4.56]) {
    column(m, x, z, 1.29, 5.53, .51, trim, { sides: 14 });
    m.box(x - .66, x + .66, .97, 1.55, z - .66, z + .66, base);
  }
  m.box(45.78, 53.12, -.8, 1.29, -7, 1.95, base, 'flrt');
  m.box(45.72, 53.18, 5.53, 6.84, -7, 1.81, trim, 'flrtu');
  m.box(45.35, 53.55, 6.84, 7.25, -7, 2.1, trim, 'flrtu');
  sheet(m, [[46.01, 7.29, 1.69], [52.86, 7.29, 1.69], [52.86, 7.29, -6.58], [46.01, 7.29, -6.58]], '#406952');
  if (m.fine) {
    balusters(m, south(1.86), 45.72, 53.18, 7.25, .92, trim, { pitch: .49 });
    for (const s of [-1, 1]) balusters(m, face(49.45 + s * 3.79, -2.41, s, 0), -4.25, 4.25, 7.25, .92, trim, { pitch: .49 });
  }
  m.plate(south(2.25), opening(48.04, 50.86, 7.21, 9.37, 1.26), [], 0, trim, { rim: .66, back: true });
  if (m.fine) {
    for (const y of [5.58, 6.57]) m.box(45.68, 53.22, y, y + .12, -7, 1.96, base, 'flrtu');
    plaque(m, south(2.25), 49.45, 7.59, 0, granite, trim);
    for (const x of [46.13, 47.84, 51.06, 52.77]) {
      m.box(x - .36, x + .36, 7.15, 8.09, 1.56, 2.09, granite);
      m.box(x - .41, x + .41, 8.08, 8.24, 1.46, 2.19, trim);
    }
  }
  stairs(m, south(1.95), 46.28, 52.62, -.4, 1.29, 0, base, { n: 8, tread: .31 });
  // 네 모서리 가운데 정면의 둥근 탑 둘: 3층 창, 처마, 북, 반구 지붕, 첨두.
  for (const [cx, cz] of towers) {
    const circle = (r, n) => Array.from({ length: n }, (_, k) => [cx + Math.cos((k + .5) * Math.PI * 2 / n) * r, cz + Math.sin((k + .5) * Math.PI * 2 / n) * r]);
    const body = circle(4.75, 14);
    walls(m, body, -1.5, 14.4, granite, { pitch: 1.9, margin: .1, frame, trim: m.fine ? trim : undefined, depth: .18, seed: 31 + (cx < 30 ? 0 : 1),
      holes: e => e.nz > -.7 && e.i % 2 === 0 ? holesAt([e.length / 2], [{ y0: 1.53, y1: 4.07, w: 1.1, bars: [1, 2] }, { y0: 7.89, y1: 9.75, w: 1.1, bars: [1, 1] }, { y0: 11.58, y1: 13.58, w: 1.15, arch: .575, bars: [1, 0] }]) : [] });
    if (m.fine) {
      for (const { f, length, nz, i } of edges(body)) {
        if (nz < -.7) continue;
        const c = length / 2;
        // 측면 야경에 보이는 탑신 돌의 가로줄과 돌출된 처마 받침.
        for (const h of [1.36, 4.95, 6.31, 9.34, 10.21, 14.07]) {
          m.slab(f, 0, length, h, h + .054, 0, .023, shade, 'f');
        }
        for (const u of [c - .734, c + .734]) {
          m.slab(f, u - .099, u + .099, 13.97, 14.42, -.015, .272, base, 'flru');
          m.slab(f, u - .153, u + .153, 14.24, 14.435, 0, .391, trim, 'flru');
        }
        if (i % 2 === 0) {
          m.slab(f, c - .23, c + .23, 13.65, 14.32, -.05, .25, trim, 'flru');
          for (const u of [c - .63, c + .63]) m.slab(f, u - .068, u + .068, 11.61, 13.18, -.015, .143, trim, 'flr');
          const [x, , z] = m.on(f, c, 0, .05);
          drum(m, x, z, .21, .68, 11.29, 11.61, granite, { sides: 8 });
        } else {
          plaque(m, f, c, 11.63, 0, granite, trim);
          m.slab(f, c - .28, c + .28, 12.84, 14.41, -.02, .14, trim, 'flr');
        }
      }
      belt(m, body, -1.5, 1.1, .22, base);
      belt(m, body, 5.5, 5.95, .22, trim);
      belt(m, body, 10.95, 11.5, .4, trim);
    }
    belt(m, body, 14.4, 15, .6, trim);
    cover(m, body, 14.92, slate);
    towerRoof(m, cx, cz, trim);
  }
  // 지붕 전체의 받침을 외벽에 맞춘다. 가로 마루와 두 날개가 만나는 골도 같은 높이에서 시작한다.
  cover(m, ring, 11.5, '#374c46');
  const eave = 11.5, ridge = 15.62;
  const roof = (x0, x1, z0, z1, rise, run) => hipRoof(m, x0, x1, z0, z1, eave, rise, slate, { over: 0, run, material: metal });
  roof(20.65, 74.9, -44.12, -29.3, 4.12, 7);
  wingRoof(m, granite, trim);
  roof(20.6, 35.2, -50.2, -34.5, 3.6, 5.7);
  roof(63.74, 74.95, -50.1, -34.5, 3.6, 5.7);

  roof(45.7, 53.84, -46.6, -41.8, 2.3, 2);
  // 중앙부와 앞 날개 사이의 빗면. 옥상 평탄부의 세 직사각형은 항공 사진의 경계에 맞춘다.
  for (const [x, dx, s] of [[29.2, 20.64, -1], [69.3, 75, 1]]) {
    sheet(m, [[dx, eave, -38.65], [dx, eave, -10.8], [x, ridge, -5.7], [x, ridge, -36.5]], slate, metal, [s, 1, 0]);
    sheet(m, [[x, ridge, -36.5], [x, ridge, -5.7], [x - s * 8, eave, -11.7], [x - s * 8, eave, -29.3]], slate, metal, [-s, 1, 0]);
  }
  roof(34.6, 63.8, -16.4, -7, 2.4, 3.5);
  const curb = m.finish('metal-roof', '#62725d', .17, .23);
  for (const [a, b] of [[37.1, 46.55], [47.05, 53.85], [54.35, 63.8]]) {
    m.box(a, b, 11.48, 12.54, -26.85, -17.25, curb, 'blr');
    const f = south(-17.25);
    wall(m, f, a, b, 10.43, 12.54, curb, [{ u0: a + .21, u1: b - .21, y0: 11.64, y1: 12.44, bars: [6, 0] }],
      { depth: .17, frame, glass: '#35362a' });
    hipRoof(m, a, b, -26.85, -17.25, 12.54, .56, '#8d9677', { over: .26, material: metal, run: .55, along: 'z' });
  }
  // 현관 단 양쪽에서 지면으로 낮아지는 굽은 돌 경사로.
  for (const s of [-1, 1]) {
    const path = (t, w, extra) => [49.45 + s * (3.33 + (10.54 + w) * Math.sin(t * 1.27)),
      1.28 - 1.17 * t + extra, (10.54 + w) * Math.cos(t * 1.27) - 10.33];
    const count = m.fine ? 12 : 4;
    for (let j = 0; j < count; j++) {
      const a = j / count, b = (j + 1) / count;
      m.poly([path(a, -1.58, 0), path(b, -1.58, 0), path(b, 1.66, 0), path(a, 1.66, 0)], base, [0, 1, 0]);
      for (const d of [-1.58, 1.66]) {
        const p = path(a, d, .16), q = path(b, d, .16);
        m.poly([p, q, [q[0], -.8, q[2]], [p[0], -.8, p[2]]], trim, [s * d * Math.sin(a * 1.27), 0, d * Math.cos(a * 1.27)]);
        if (m.fine) m.parts.bar(m.place(p), m.place(q), .138, '#c0b9a5', { sides: 4 });
      }
    }
  }
  // 정면 앞 돌 이름판.
  m.box(37.2, 44.2, -.6, 1.1, 1.92, 2.42, bronze, 'fblrt');
  if (m.fine) letters(m, south(2.42), '한국은행 화폐박물관', 37.5, .35, .03, .48, '#dfd4b4', { finish: { rough: .6 } });
  return m.build('Bank of Korea Money Museum');
}
