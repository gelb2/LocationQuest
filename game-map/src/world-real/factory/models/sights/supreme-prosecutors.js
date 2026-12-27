// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#대검찰청사-본관)
// 11650000074680. 정면 광장이 아래쪽, 긴 축이 동서로 놓인다.
import { Mason, face, front } from '../mason.js';
import { chillers, parapet } from '../curtain.js';
import { drum, glassDoors, panel, recesses, roofArray, roofWell, solid, stairs } from './parts-large.js';

const bounds = [-39.93, 39.93, -23.71, 0], eaves = 67.5;
const metal = { rough: .37, metal: .54 };

function roof(m, stone, curb) {
  const top = m.finish('concrete', '#c6c6bf', .23, .28);
  m.box(...bounds.slice(0, 2), eaves - .08, eaves, ...bounds.slice(2), top, 't');
  m.box(-15.68, 16.44, eaves, 70.61, -23.41, -3.58, stone);
  m.box(-16.02, 16.81, 70.59, 71.35, -23.71, -3.41, curb, 'fblrtu');
  m.box(-25.14, -15.68, eaves, 69.78, -23.62, -7.65, stone);
  m.box(-39.86, -25.14, eaves, 69.68, -23.18, -14.41, stone);
  m.box(-6.61, .42, 71.35, 71.44, -17.34, -8.89, top);
  roofArray(m, -6.51, .32, -17.26, -8.96, 71.46, 5, 4, '#32444b');
  for (let i = 0; i < 3; i++) {
    const x = -39.11 + 7.61 * i;
    roofArray(m, x, x + 7.22, -7.14, -2.76, eaves + .22, 5, 3);
    m.box(x, x + 7.22, eaves, eaves + .2, -7.14, -2.76, curb, 'fblr');
  }
  if (!m.fine) return;
  parapet(m, -39.82, 39.82, -23.64, -.12, eaves, 68.52, .38, '#a19d99');
  parapet(m, -15.83, 16.68, -23.55, -3.52, 71.35, 71.58, .23, '#9a9b98');
  chillers(m, 4.06, 13.7, -22.64, -20.72, 71.35, .72, 2.37);
  chillers(m, -6.2, .17, -8.52, -5.64, 71.35, .59, 2.07);
  for (const x of [-38.88, -32.19, -25.86]) roofWell(m, x + 2.67, -18.82, x < -28 ? 69.68 : 69.78, 5.09, 6.39, .52, curb, '#858d91');
  for (const z of [-22.3, -17.2, -12.08, -7, -2.3]) {
    m.box(16.53, 39.58, eaves, eaves + .07, z - .05, z + .05, curb);
  }
  for (let i = 0; i < 7; i++) {
    const x = 16.59 + i * 3.29;
    m.box(x - .061, x + .061, eaves, eaves + .08, -23.26, -.44, curb);
  }
}

function upper(m, f, stone, side = false) {
  const n = side ? 5 : 26, w = 1.44 * n;
  const rows = [[14.84, 21.18]];
  for (let j = 0; j < 9; j++) rows.push([22.93 + j * 4.02, 25.26 + j * 4.02]);
  const opt = {
    clear: 1.56, depth: .47, tones: ['#33545f', '#304851', '#38616b', '#425969'],
    frame: '#384245', rail: .75, lit: .27,
  };
  recesses(m, f, -w, w, rows, n, .57, stone, opt);
  const k = side ? 3 : n;
  recesses(m, f, -k * 1.44, k * 1.44, [[59.28, 63.72]], k, .57, stone, opt);
  if (!m.fine) return;
  const joint = m.finish('stone-large', '#aaa8a3', .17, .22);
  const span = side ? 11.85 : 39.85;
  for (const y of [12.86, 13.97, 21.96, ...rows.slice(1).map(r => r[1] + .88), 64.76, 66.02]) {
    m.slab(f, -span, span, y - .029, y + .029, .04, .595, joint, 'f');
  }
  for (let i = 0; i <= n; i++) {
    const x = i * 2.88 - w;
    m.slab(f, x - .027, x + .027, 12.08, eaves, .04, .601, joint, 'f');
    if (i === n) continue;
    panel(m, f, x + .71, x + 2.17, 16.74, 16.86, .21, '#212c31', metal);
    if (!side || (i > 0 && i < n - 1)) panel(m, f, x + .71, x + 2.17, 61.59, 61.73, .21, '#282c32', metal);
    for (const [lo, hi] of rows) {
      if (lo < 22) continue;
      panel(m, f, x + .69, x + 2.19, lo, lo + .22, .19, '#697377', metal);
      m.slab(f, x + .48, x + 2.4, lo - .109, lo + .046, .09, .69, joint, 'ft');
    }
  }
}

function rear(m, stone) {
  const f = face(0, -23.71, 0, -1);
  // 누에다리의 난간과 그 앞 건물 위로 보이는 층이다.
  const rows = [];
  for (let j = 2; j < 9; j++) rows.push([22.93 + j * 4.02, 25.26 + j * 4.02]);
  rows.push([59.28, 63.72]);
  const opt = { clear: 1.62, depth: .44, frame: '#43484c', rail: .6,
    tones: ['#33525c', '#455865', '#566469', '#375761', '#3a4c56'], lit: .24 };
  for (const s of [-1, 1]) {
    const x = 25.605 * s;
    recesses(m, f, x - 11.48, x + 11.48, rows, 8, .58, stone, opt);
    const u = 6.9 * s;
    recesses(m, f, u - 1.44, u + 1.44, rows, 1, .58, stone, opt);
  }
  recesses(m, f, -3.04, 3.04, rows, 1, .58, stone, { ...opt, clear: 4.28, panes: 3 });
  if (!m.fine) return;
  const joint = m.finish('stone-large', '#afa99f', .23, .27);
  for (const [lo] of rows) {
    m.slab(f, -39.83, 39.83, lo - .76, lo - .697, .01, .62, joint, 'f');
    for (const s of [-1, 1]) for (let j = 0; j <= 8; j++) {
      const x = s * (j < 8 ? 15.56 + j * 2.87 : 6.9);
      m.slab(f, x - .97, x + .97, lo - .13, lo + .046, .07, .74, joint, 'ft');
      panel(m, f, x - .76, x + .76, lo, lo + .17, .22, '#647175', metal);
    }
  }
  for (const s of [-1, 1]) for (let j = 0; j <= 8; j++) {
    const x = s * (14.125 + j * 2.87);
    m.slab(f, x - .028, x + .028, 30.61, eaves, .06, .608, joint, 'f');
  }
}

function canopy(m, stone, rim) {
  m.box(-10.6, 10.6, 5.82, 7.49, -4.51, 12.84, stone, 'flrtu');
  m.box(-10.68, 10.68, 5.78, 5.96, -4.5, 12.9, rim, 'flru');
  const top = m.finish('concrete', '#267060', .23, .26);
  m.box(-10.18, 10.18, 7.49, 7.54, -3.71, 12.47, top);
  for (const u of [-5.51, 5.51]) {
    m.box(u - .66, u + .66, -1.53, 5.78, 10.24, 11.56, stone);
    if (m.fine) m.box(u - .73, u + .73, -.74, .66, 10.17, 11.63, rim);
  }
  if (!m.fine) return;
  parapet(m, -10.62, 10.62, -4.49, 12.86, 7.49, 7.69, .39, '#dad4c7');
  for (let j = -6; j <= 6; j++) {
    const x = j * 1.61;
    m.box(x - .028, x + .028, 5.96, 7.5, 12.808, 12.88, rim, 'f');
  }
  m.box(-10.61, 10.61, 6.66, 6.712, 12.81, 12.88, rim, 'f');
}

function sculpture(m) {
  const base = m.finish('stone-large', '#685049', .23, .28);
  m.box(-4.59, 5.04, -1.77, .36, 40.41, 45.43, base);
  const bronze = { rough: .42, metal: .69 };
  const high = [.26, 5.17, 43.95], join = [-.09, 4.62, 44.42];
  const back = [.12, 5.1, 41.72], body = [.12, 3.09, 43.45];
  const plate = (path, tone, normal) => solid(m, path, tone, bronze, normal);
  for (const s of [-1, 1]) {
    const x = 1.56 * s;
    const a = [x - .15 * s, .36, 44.43], b = [x + .18 * s, .36, 44.41];
    const c = [x, .36, 43.92], peak = [4.09 * s, s < 0 ? 5.93 : 6.27, 42.81];
    const fold = [s < 0 ? -.6 : 1.18, s < 0 ? 4.4 : 3.91, 44.57];
    const root = [.91 * s, 2.92, 42.79];
    plate([high, peak, fold, join], s < 0 ? '#837b6e' : '#938f7f', [0, .8, 1]);
    plate([high, back, peak], '#877e6c', [0, 1, 0]);
    plate([fold, peak, b, a], '#403e39', [0, 0, 1]);
    plate([peak, c, b], '#34322d', [s, 0, 0]);
    plate([peak, back, root, c], '#574e43', [s, 0, -1]);
    plate([a, c, root, fold], '#312e2a', [-s, 0, 0]);
    plate([fold, root, body, join], '#514b43', [0, -.3, 1]);
    plate([root, back, [.12, .36, 41.19], [.12 + .17 * s, .36, 41.63]], '#514d41', [s, 0, -.4]);
    plate([body, root, [.12 + .17 * s, .36, 41.63], [.12, .36, 41.89]], '#37332e', [0, 0, 1]);
  }
}

function square(m, stone, rim) {
  // 두꺼운 양 끝 벽을 현관 기둥에서 떼어 세운다.
  for (const s of [-1, 1]) {
    const x = s * 36.94;
    m.box(x - 2.99, x + 2.99, -2.18, 12.03, -4.54, .17, stone, 'flr');
    const f = face(s * 39.93, -11.855, s, 0);
    recesses(m, f, -4.32, 4.32, [[2.46, 5.93], [6.18, 9.48], [9.71, 11.98]], 3, .64, stone, {
      clear: 2.37, depth: .53, tones: ['#374f54', '#667577', '#3b5359'], rail: 0, panes: 2,
    });
  }
  m.box(-39.93, 39.93, -2.18, 12.03, -23.71, -4.54, stone, 'blr');
  m.box(-39.93, 39.93, 12.03, eaves, -23.71, 0, stone, 'fblru');
  m.box(-34.06, 34.06, -2.18, .82, -4.67, .44, rim);
  const f = face(0, -4.54, 0, 1);
  recesses(m, f, -33.97, 33.97, [[.82, 2.81], [2.94, 5.95], [6.13, 9.3], [9.52, 12.07]], 42, .39, rim, {
    clear: 1.48, depth: .24, tones: ['#1c3134', '#274748', '#254349', '#395155'], rail: 0, frame: '#253136',
  });
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 9;
    m.box(x - 1.11, x + 1.11, .82, 9.98, -2.48, -.05, stone);
    drum(m, x, -1.25, .79, .79, 9.98, 12.06, stone, m.fine ? 18 : 5);
    if (!m.fine) continue;
    m.box(x - 1.16, x + 1.16, .81, 1.15, -2.56, .04, rim);
    for (let j = 0; j < 7; j++) {
      const y = 2.16 + j * 1.13;
      m.box(x - 1.114, x + 1.114, y, y + .04, -2.483, -.044, rim, 'flr');
    }
  }
  canopy(m, stone, rim);
  glassDoors(m, f, -7.34, 7.34, .82, 3.3, .53, 6, { tone: '#284448', steel: '#77847e' });
  stairs(m, -13.12, 13.12, .44, 1.45, .82, rim, 5);
  sculpture(m);
}

export function supremeProsecutors(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#d4cbbc', .2, .24), curb = m.finish('stone-large', '#aca99f', .28, .37);
  square(m, stone, curb);
  upper(m, front, stone);
  rear(m, stone);
  for (const s of [-1, 1]) upper(m, face(39.93 * s, -11.855, s, 0), stone, true);
  roof(m, stone, curb);
  return m.build('Supreme Prosecutors’ Office');
}
