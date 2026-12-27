// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
import { drum, metal, sheet } from './parts-modern.js';

// 판마다 칸살을 세우고 높이가 낮은 쪽은 광장으로 향하게 한다.
function panels(m, a, b, c, d, y, strip) {
  const point = (x, z, h = 0) => [x, y + .085 + .082 * (d - z) + h, z];
  const top = (x, z, u, v, h, color) => sheet(m, [point(x, z, h), point(u, z, h), point(u, v, h), point(x, v, h)], color, metal);
  top(a, c, b, d, 0, '#334755');
  for (const z of [c, d]) m.poly([[a, y - .03, z], [b, y - .03, z], point(b, z), point(a, z)], strip, [0, 0, z === c ? -1 : 1]);
  for (const x of [a, b]) m.poly([[x, y - .03, c], [x, y - .03, d], point(x, d), point(x, c)], strip, [x === a ? -1 : 1, 0, 0]);
  if (!m.fine) return;
  const cols = Math.round((b - a) / 1.25), rows = Math.round((d - c) / 1.7);
  for (let i = 0; i <= cols; i++) {
    const x = a + (b - a - .065) * i / cols;
    top(x, c, x + .065, d, .028, '#839394');
  }
  for (let i = 0; i <= rows; i++) {
    const z = c + (d - c - .075) * i / rows;
    top(a, z, b, z + .075, .035, '#839394');
  }
}

function plant(m, x, z, y, body) {
  m.box(x - 1.19, x + 1.19, y - .12, y + 1.03, z - 2.45, z + 2.45, body);
  const hub = ['#78807b', '#9d9f99'];
  drum(m, x, z, 1.18, 1.13, y + 1.025, y + 1.29, null, { sides: 14, color: '#464d4e', material: metal });
  if (!m.fine) return;
  for (let i = 0; i < 5; i++) {
    const t = i * .4 * Math.PI;
    const p = (angle, r, h) => [x + Math.cos(angle) * r, y + 1.344 + h, z + Math.sin(angle) * r];
    sheet(m, [p(t, .17, 0), p(t + .02, 1.02, .016), p(t + .49, .95, .04), p(t + .88, .23, .026)], hub[0], metal);
  }
  drum(m, x, z, .234, .197, y + 1.27, y + 1.41, null, { sides: 8, color: hub[1], material: metal });
}

// 위에서 보이는 흰색 난간과 포장, 옥상정원이 만드는 ㄱ자 모양을 따로 둔다.
export function museumRoof(m, level, east, pale, strip) {
  const earth = m.finish('concrete', '#686d49', .51, .53);
  const stone = m.finish('stone-large', '#d6d2bc', .34, .44);
  const body = m.finish('metal-cassette', '#88948e', .39, .54);
  const slit = m.finish('metal-cassette', '#404d4e', .31, .38);
  const z = level, c = 30.509;
  m.box(1.03, 21.54, z - .024, z + .106, -21.42, -1.37, stone);
  m.box(10.96, 48.41, z - .04, z + .23, -11.98, -1.4, earth);
  // 옥탑은 남쪽 벽 한가운데 본관 밖으로 튀어나온다.
  m.box(21.26, 61.5, z - .08, c, -15.37, -6.84, pale);
  m.box(21.26, 31.06, z - .07, c - .026, -22.31, -15.32, pale, 'blrt');
  m.box(31.02, 58.66, z - .06, z + 1.26, -22.18, -15.31, strip, 'brt');
  for (const [a, b, u, v, y] of [
    [21.89, 25.59, -21.81, -7.58, c], [26.11, 30.45, -21.82, -15.39, c],
    [26.12, 30.46, -12.32, -7.58, c], [48.65, 60.71, -14.85, -7.54, c],
    [47.18, 58.47, -21.98, -15.95, z + 1.26], [48.96, 58.41, -6.11, -1.36, z],
  ]) panels(m, a, b, u, v, y, strip);
  m.box(31.86, 46.25, z + 1.2, z + 2.11, -21.92, -16.56, slit);
  if (m.fine) {
    for (let i = 0; i < 4; i++) {
      const a = 31.45 + i * 5.49;
      m.box(a, a + .167, c - .06, c + .41, -15.31, -6.98, strip);
    }
    for (let i = 0; i < 7; i++) m.box(32.12, 46.02, z + 2.06, z + 2.2, -21.54 + .695 * i, -21.42 + .695 * i, body);
  }
  for (const x of [34.33, 38.38, 41.08, 43.94, 46.65]) plant(m, x, -11.07, c, body);
  m.box(14.78, 47.31, east - .12, east + .25, -45.94, -33.31, earth);
  m.box(21.76, 42.51, east + .14, east + 3.18, -45.47, -39.11, pale);
  panels(m, 22.34, 33.46, -44.94, -39.79, east + 3.18, strip);
  panels(m, 34.18, 37.28, -44.98, -42.21, east + 3.18, strip);
}
