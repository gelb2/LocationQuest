// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울지방검찰청사-본관)
// 손님이 들어가는 남쪽 광장을 앞에 둔다. 2012년 신관은 건너편 조각의 별도 모형이다.
import { Mason, face } from '../mason.js';
import { chillers, crate, parapet } from '../curtain.js';
import { glassDoors, panel, recesses, ribbon, roofArray, roofWell, solid, stairs, storey } from './parts-large.js';

const span = 55.1, frontZ = -17.8, backZ = -45.64, top = 69.56;
const topMetal = { rough: .45, metal: .33 };
const base = [
  [-73.2, -9.6], [-73.2, -54.7], [-40.2, -54.7], [-39.63, -73.87], [-35.19, -73.87],
  [-35.19, -76.2], [-17.7, -76.2], [-17.7, -73.9], [-12.59, -73.9], [-12.59, -54.1],
  [13.74, -53.98], [13.74, -82.27], [66.71, -82.27], [66.71, -53.22], [54.2, -53.22],
  [54.2, -44.07], [73.34, -44.07], [73.34, -8.57], [13.6, -8.57], [13.6, -9.12], [-13.31, -9.12], [-13.31, -9.6],
];

function towerRoof(m, stone, coping) {
  m.box(-span, span, top - .12, top, backZ, frontZ, coping, 't');
  m.box(-53.31, 52.39, top, top + 1.14, backZ + 1.41, frontZ - 1.19, stone);
  m.box(-41.12, 52.39, top + 1.14, 72.12, -36.98, -25.51, coping);
  for (const z of [-42.55, -24.94]) for (let i = 0; i < 7; i++) {
    const x = -39.62 + 13.04 * i;
    roofArray(m, x, x + 12.32, z, z + 4.08, top + 1.26, 10, 3);
  }
  const center = [-26.48, -31.07], n = m.fine ? 48 : 14, y = 72.18, paint = { rough: .79, metal: .04 };
  const at = (j, r) => [center[0] + Math.sin(2 * Math.PI * j / n) * r, y, center[1] + Math.cos(2 * Math.PI * j / n) * r];
  for (let i = 0; i < n; i++) solid(m, [at(i, 4.11), at(i + 1, 4.11), at(i + 1, 3.75), at(i, 3.75)], '#f1f1e8', paint, [0, 1, 0]);
  const [x, z] = center;
  for (const s of [-1, 1]) {
    ribbon(m, [x + s * 1.16, y, z - 1.81], [x + s * 1.16, y, z + 1.81], .46, [0, 1, 0], '#f1f1e8', paint);
  }
  ribbon(m, [x - 1.16, y, z], [x + 1.16, y, z], .39, [0, 1, 0], '#f1f1e8', paint);
  if (!m.fine) return;
  parapet(m, -55, 55, backZ + .2, frontZ - .19, top, 71.31, .43, '#a6978b');
  for (let k = 0; k < 3; k++) roofWell(m, -46.12, -38.58 + k * 6.73, top + 1.14, 9.09, 5.17, .96, coping, '#7d8a87');
  for (const k of [0, 1]) {
    const z = -35.13 + 1.59 * k;
    crate(m, 27.07, 30.69, 72.13, 72.35, z, z + .78, '#787e7b', topMetal, '#4e5653');
  }
  for (let i = 0; i < 49; i++) {
    const x = -40 + i * 1.89;
    m.box(x, x + .05, 72.12, 72.17, -36.38, -25.98, stone);
  }
}

function lowRoofs(m, sill, trim) {
  const y = 13.67, dark = m.finish('metal-roof', '#6d8087', .24, .18);
  m.box(-39.58, -12.65, y, 19.15, -73.87, -51.72, sill);
  m.box(13.79, 66.67, y, 19.21, -82.19, -53.25, trim);
  m.box(13.89, 54.14, y, 19.21, -53.25, -48.32, trim, 'lfrt');
  roofArray(m, 33.54, 48.34, -73.14, -65.11, 19.52, 10, 6);
  if (m.fine) {
    parapet(m, 13.79, 66.67, -82.19, -53.25, 19.21, 20.1, .32, '#a59f89');
    parapet(m, -39.58, -12.65, -73.87, -51.72, 19.15, 19.85, .32, '#93979a');
    chillers(m, -6.17, 3.18, -51.06, -47.46, y, 1.33, 2.67);
    chillers(m, 16.83, 24.71, -80.41, -76.47, 19.21, 1.47, 2.46);
    m.box(56.8, 57.43, 19.21, 19.7, -81.65, -54.18, dark);
  }
  // 항공사진 오른쪽의 낮은 정원과 둥근 가장자리.
  const green = m.finish('concrete', '#657352', .17, .15);
  m.box(55.38, 72.67, y, y + .11, -43.43, -9.3, green);
  // 남서쪽에서 보이는 옥상 화단. 통로와 현관 위 채광 부분은 비운다.
  for (const [a, b, p, q] of [[-71.2, -56.2, -44.3, -12], [-55.8, -18.3, -15.41, -11.26], [16.2, 55, -15.13, -10.1]]) {
    m.box(a, b, y, y + .32, p, q, sill);
    m.box(a + .41, b - .41, y + .32, y + .61, p + .29, q - .24, green);
    if (!m.fine) continue;
    const foliage = m.finish('concrete', '#516444', .22, .15);
    for (let k = 0; k < 14; k++) {
      const dx = b - a > q - p, t = (k + .5) / 14, x = dx ? a + 1 + t * (b - a - 2) : a + 1.76 + ((k * 13) % 9);
      const z = dx ? p + 1.7 + .34 * ((k * 5) % 4) : p + 1 + t * (q - p - 2);
      const h = .62 + (k * 31) % 5 * .18;
      m.block([x - 1.11, x + 1.19, z - .89, z + .91], y + .46, [x - .52, x + .44, z - .47, z + .5], y + .58 + h, k % 3 ? foliage : green, 'fblrt');
    }
  }
  m.box(-10.7, 10.7, y, y + .27, -16.2, -11.87, dark);
  if (m.fine) {
    parapet(m, -10.83, 10.83, -16.27, -11.73, y, y + .63, .28, '#aea99a');
    for (let i = -7; i <= 7; i++) m.box(i * 1.35 - .06, i * 1.35 + .06, y + .26, y + .37, -16.09, -11.84, trim);
  }
  const n = m.fine ? 36 : 12;
  const arc = (i, r) => [62.33 + r * Math.sin(2 * Math.PI * i / n), y + .18, -31.71 + r * Math.cos(2 * Math.PI * i / n)];
  for (let i = 0; i < n; i++) solid(m, [arc(i, 6.19), arc(i + 1, 6.19), arc(i + 1, 5.37), arc(i, 5.37)], '#c1c0a3', { rough: .87 }, [0, 1, 0]);
}

const bronze = { rough: .46, metal: .24 };
const panes = ['#31414d', '#717778', '#45484e', '#84949c', '#394853'];

function offices(m, f, stone) {
  const rows = Array.from({ length: 12 }, (_, i) => [16.81 + 3.84 * i, 18.98 + 3.84 * i]);
  recesses(m, f, -47.56, 47.56, rows, 58, .57, stone, {
    clear: .91, tones: panes, depth: .19, rail: .31, frame: '#625c5a',
  });
  for (const s of [-1, 1]) {
    const x = s * 49.68;
    recesses(m, f, x - 1.93, x + 1.93, rows, 1, .57, stone, {
      clear: 2.18, tones: panes, depth: .42, rail: .41, panes: 2,
    });
    m.slab(f, x - .19, x + .19, 13.94, 16.82, -.03, .44, stone);
    if (m.fine) {
      for (let i = 0; i < rows.length; i++) {
        const [lo, hi] = rows[i];
        for (const a of [-1, 1]) {
          const u = x + a * 1.09;
          m.slab(f, u - .09, u + .09, lo, hi, .52, .81, stone, 'flrtu');
        }
      }
    }
  }
  if (m.fine) {
    for (const [lo, hi] of rows) {
      for (let i = 0; i < 58; i++) {
        const u = (i - 28.5) * 1.64;
        for (const s of [-1, 1]) {
          const x = u + s * .425;
          panel(m, f, x - .04, x + .04, lo, hi, .495, '#ada69a', bronze);
        }
        panel(m, f, u - .45, u + .45, lo + .04, lo + .18, .51, '#aca79e', bronze);
      }
      panel(m, f, -47.56, 47.56, hi - .27, hi - .16, .512, '#afa59b', bronze);
    }
  }
  // 꼭대기는 아래층 창 세 칸마다 긴 창 한 쌍이 있다.
  for (let i = -7; i <= 7; i++) {
    const x = i * 4.92;
    recesses(m, f, x - 1.64, x + 1.64, [[63.42, 67.72]], 2, .57, stone, {
      clear: .77, tones: ['#282e32', '#38404a'], rail: 0, lit: 0, depth: .21,
    });
  }
  if (!m.fine) return;
  // 돌판은 위에서 둘씩 묶인다. 세로 이음새는 창 사이에서 잇는다.
  const seam = m.finish('stone-large', '#79695e', .18, .24);
  for (let i = -33; i <= 33; i++) {
    const x = 1.64 * i;
    m.slab(f, x - .021, x + .021, 16.73, 69.43, 0, .589, seam, 'f');
    if (i % 2 === 0) panel(m, f, x - .034, x + .034, 69.51, 71.3, .433, '#71695d', bronze);
  }
  for (const y of [15.94, ...rows.map(r => r[1] + .82), 68.87]) panel(m, f, -54.74, 54.74, y, y + .045, .611, '#76675c', bronze);
}

// 누에다리 사진의 왼쪽 끝. 신관과 난간 밖으로 드러난 부분만 넣는다.
function rear(m, stone) {
  const f = face(0, backZ, 0, -1);
  const frames = { tones: panes, clear: .92, depth: .28, rail: .61, frame: '#565054' };
  for (let j = 0; j < 4; j++) {
    const x = 6.3 + 4.5 * j;
    recesses(m, f, x - 1.64, x + 1.64, [[65.66, 68.81]], 2, .58, stone, {
      ...frames, clear: .75, tones: ['#36343b', '#3d434c'], rail: 0,
    });
  }
  const rows = [[53.35, 55.47], [57.19, 59.31], [61.03, 63.15]];
  recesses(m, f, 4.205, 21.365, rows, 12, .58, stone, frames);
  recesses(m, f, 14.215, 21.365, [[49.51, 51.63]], 5, .58, stone, frames);
  if (!m.fine) return;
  for (let j = 0; j < 12; j++) {
    const x = 4.92 + 1.43 * j;
    for (const [lo, hi] of rows) {
      panel(m, f, x - .42, x + .42, lo + .11, hi - .19, .319, '#74818a', { rough: .32, metal: .46 });
      panel(m, f, x - .42, x + .42, lo + .46, lo + .57, .388, '#55575b', bronze);
    }
  }
}

function ends(m, f, stone) {
  const rows = Array.from({ length: 12 }, (_, i) => [16.91 + 3.84 * i, 18.97 + 3.84 * i]);
  for (const s of [-1, 1]) {
    const x = s * 4.11;
    recesses(m, f, x - 1.23, x + 1.23, rows, 1, .71, stone, {
      clear: 1.71, depth: .63, tones: ['#302b29'], rail: 0, lit: 0,
    });
    panel(m, f, x - .8, x + .8, 63.43, 67.67, .14, '#655b55', bronze);
  }
  panel(m, f, -3.31, 3.31, 65.82, 67.67, .13, '#524d48', bronze);
  recesses(m, f, -2.57, 2.57, rows, 1, .43, stone, {
    clear: 4.26, tones: ['#647681', '#677a87', '#374654'], rail: .75, panes: 4, depth: .31,
  });
  if (!m.fine) return;
  for (let x = -12.3; x < 13; x += 1.64) panel(m, f, x - .024, x + .024, 15.66, 69.52, .067, '#71645d', bronze);
  for (const [y] of rows) panel(m, f, -13.79, 13.79, y - .81, y - .77, .1, '#71645d', bronze);
}

function lower(m, f, a, b, n, stone, rim) {
  const pitch = (b - a) / n;
  recesses(m, f, a, b, [[.25, 7.08]], n, .86, rim, {
    clear: pitch - .94, depth: .75, tones: ['#27343e', '#384046', '#263440'], panes: 3, rail: .43, lit: .31,
  });
  m.slab(f, a, b, 7.08, 7.41, 0, .86, rim, 'fu');
  m.slab(f, a, b, 7.41, 9.27, -.02, .9, stone, 'fu');
  recesses(m, f, a, b, [[9.27, 11.45]], 2 * n, .84, stone, {
    clear: pitch * .5 - .27, depth: .64, frame: '#615751', tones: ['#322f33', '#373136', '#615b57'], panes: 2, rail: 0,
  });
  m.slab(f, a, b, 11.45, 13.67, 0, .9, stone, 'ftu');
  if (!m.fine) return;
  panel(m, f, a, b, 5.75, 5.88, .18, '#63615c', bronze);
  for (let i = 0; i < n; i++) {
    const x = a + pitch * i;
    panel(m, f, x - .04, x + .04, 7.41, 13.67, .93, '#746862', bronze);
    for (let j = 0; j < 3; j++) {
      const u = x + .52 + j * (pitch - 1) / 3;
      const blind = (i * 19 + j * 13) % 9;
      if (blind > 3) panel(m, f, u, u + (pitch - 1) / 3 - .17, 5.76 - .29 * blind, 5.74, .151, '#887e6d', { rough: .77 });
    }
  }
}

function plaza(m, stone, rim, coping) {
  lower(m, face(0, -9.6, 0, 1), -73.2, -13.31, 8, stone, rim);
  lower(m, face(0, -8.57, 0, 1), 13.6, 73.34, 8, stone, rim);
  lower(m, face(-73.2, 0, -1, 0), -54.7, -9.6, 6, stone, rim);
  lower(m, face(73.34, 0, 1, 0), 8.57, 44.07, 5, stone, rim);
  const f = face(0, -9.12, 0, 1);
  panel(m, f, -13.31, 13.6, .19, 11.5, .66, '#27323c', { metal: .41, rough: .16, glow: -.21 });
  m.box(-13.31, 13.6, 6.87, 7.63, -9.14, -.05, rim, 'flrtu');
  m.box(-13.31, 13.6, 7.63, 8.74, -9.14, -.05, stone, 'flrt');
  m.box(-12.93, 13.19, 8.74, 8.84, -8.92, -.36, m.finish('concrete', '#526443', .26, .42));
  for (const x of [-12.49, 12.76]) m.box(x - .64, x + .64, -.21, 6.94, -1.8, -.42, rim);
  glassDoors(m, f, -6.9, 6.9, .17, 3.15, .93, 6);
  stairs(m, -12.94, 13.21, -.86, .94, .25, coping, 2);
  if (!m.fine) return;
  for (let i = -9; i <= 9; i++) {
    const u = i * 1.41;
    panel(m, f, u - .065, u + .065, 3.47, 11.46, .71, '#68696b', bronze);
  }
  parapet(m, -13.28, 13.57, -9.12, -.05, 8.74, 9.11, .24, '#99958a');
  for (let i = -35; i <= 35; i++) {
    const x = i * 2.04, z = x < 0 ? -9.5 : -8.49;
    m.box(x - .036, x + .036, 13.67, 14.53, z, z + .072, rim, 'flr');
  }
  for (const [x0, x1, z] of [[-73.2, -13.31, -9.47], [-13.31, 13.6, -8.87], [13.6, 73.34, -8.46]]) {
    m.box(x0, x1, 14.43, 14.54, z, z + .09, rim);
  }
}

/** 신관은 -11_7에 있고 통로 아래는 -10_7이다. 신관 남벽을 향해 북쪽으로 29m 뻗는다. */
function link(m, rim) {
  const front = -54.64, end = -83.96;
  m.box(-54.29, -50, 7.66, 8.16, end, front, rim, 'fblrtu');
  m.box(-54.29, -50, 13.17, 13.64, end, front, rim, 'fblrtu');
  for (const s of [-1, 1]) {
    const f = face(-52.14 + s * 2.03, 0, s, 0);
    const a = s < 0 ? end : -front, b = s < 0 ? front : -end;
    panel(m, f, a, b, 8.16, 13.17, 0, '#365764', { metal: .45, rough: .18, glow: -.26 });
    if (!m.fine) continue;
    for (const y of [8.22, 9.84, 12.28, 12.97]) panel(m, f, a, b, y, y + .1, .13, '#758385', bronze);
    for (let i = 0; i < 22; i++) {
      const u = a + (i + .5) * (b - a) / 22;
      panel(m, f, u - .049, u + .049, 8.16, 13.17, .124, '#728284', bronze);
    }
  }
}

export function seoulProsecutors(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#9c8d82', .17, .25), sill = m.finish('stone-large', '#9e8e80', .24, .34);
  const topStone = m.finish('concrete', '#c0c3b9', .31, .21);
  const rim = m.finish('stone-large', '#c8c4b9', .26, .29);
  storey(m, base, -1.98, 13.67, stone, sill);
  m.box(-span, span, 13.67, 15.48, backZ, frontZ, m.finish('concrete', '#434141'), 'fblr');
  m.box(-span, span, 15.48, top, backZ, frontZ, stone, 'fblr');
  offices(m, face(0, frontZ, 0, 1), stone);
  rear(m, stone);
  for (const s of [-1, 1]) ends(m, face(s * span, -31.72, s, 0), stone);
  plaza(m, stone, rim, sill);
  towerRoof(m, topStone, sill);
  lowRoofs(m, sill, topStone);
  link(m, topStone);
  return m.build('Seoul Central District Prosecutors’ Office');
}
