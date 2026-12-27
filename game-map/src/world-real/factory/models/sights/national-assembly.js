// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국회의사당)
// 정면은 동남쪽이다. 처마의 앞 모서리 가운데가 원점이다.
import { Mason, face } from '../mason.js';
import { crate, roomGlow } from '../curtain.js';
import { drum, lid, panel as pane, roundedSkin, shell, sides, solid, stairs } from './parts-large.js';

const plinth = 5.44, head = 37.94, cz = -56.9;
const body = [-61.2, 61.2, cz - 40.8, cz + 40.8];
const glass = ['#8594a1', '#788796', '#a0b2b8', '#6f859a', '#8b9aa3'];

// 한 층에 2.55m 간격으로 세로창을 낸다. 현관이 있는 앞은 양쪽 스무 칸씩이다.
function offices(m, f, left, bays, stone) {
  const pitch = 2.55, right = left + pitch * bays, step = (head - plinth) / 6;
  const frame = { rough: .44, metal: .42 };
  // 먼 모형은 여섯 층의 유리를 잇는다. 세로 창대와 층마다 긴 돌 띠를 겹쳐 한 칸 폭을 유지한다.
  if (!m.fine) {
    m.slab(f, left, right, plinth, head, -.24, -.21, stone, 'f');
    for (let i = 0; i < bays; i++) {
      const x = left + pitch * i;
      pane(m, f, x + .52, x + 2.03, plinth + .94, head - 1.11, -.15, glass[i % glass.length], { rough: .22, metal: .36 });
    }
    for (let j = 1; j < 6; j++) {
      const a = plinth + step * j + .94;
      m.slab(f, left, right, a - step + 3.36, a, -.04, 0, stone, 'f');
    }
    return;
  }
  let sill = plinth;
  for (let j = 0; j < 6; j++) {
    const a = plinth + step * j + .94, b = a + 3.36;
    m.slab(f, left, right, sill, a, -.34, 0, stone, 'ftu');
    for (let i = 0; i <= bays; i++) {
      const x = left + i * pitch;
      m.slab(f, Math.max(left, x - .52), Math.min(right, x + .52), a, b, -.34, 0, stone, 'flr');
      if (i === bays) break;
      const salt = (i * 31 + j * 19 + i * j * 17) % 97;
      pane(m, f, x + .52, x + 2.03, a, b, -.33, glass[salt % glass.length], { rough: .18, metal: .21, glow: roomGlow('quiet', salt / 97) });
      pane(m, f, x + .52, x + 2.03, a + 1.45, a + 1.53, -.28, '#8a9294', frame);
      pane(m, f, x + 1.24, x + 1.31, a, a + 1.45, -.28, '#899294', frame);
    }
    sill = b;
  }
  m.slab(f, left, right, sill, head, -.34, 0, stone, 'fu');
}

function entrance(m, f, stone, shade) {
  const bronze = { rough: .54, metal: .18 };
  m.slab(f, -10.2, 10.2, 14.8, 17, -.3, .72, stone, 'flrtu');
  pane(m, f, -10.2, 10.2, plinth, 14.8, -.5, '#536578', { rough: .13, metal: .32, glow: -.27 });
  pane(m, f, -10.2, 10.2, 17, head, -.3, '#b49c78', bronze);
  if (!m.fine) return;
  for (let i = 0; i <= 8; i++) {
    const u = 2.55 * (i - 4);
    m.slab(f, u - .13, u + .13, plinth, 14.8, -.5, -.05, shade, 'flr');
  }
  for (const y of [8.7, 11.3]) m.slab(f, -10.2, 10.2, y, y + .26, -.5, -.08, shade, 'ftu');
  for (let i = 0; i < 8; i++) {
    const x = 2.55 * (i - 4);
    pane(m, f, x + 1.21, x + 1.34, plinth, 8.7, -.17, '#ad9f86', bronze);
    for (const dx of [1, 1.55]) pane(m, f, x + dx, x + dx + .07, plinth + .81, plinth + 1.75, -.12, '#c7b999', bronze);
  }
  // 살창의 가로세로 틀과 안쪽 마름모.
  const step = 20.4 / 12;
  for (let i = 0; i <= 12; i++) {
    const u = -10.2 + i * step, y = 17 + i * step;
    pane(m, f, u - .059, u + .059, 17, head, .03, '#d5c5a8', bronze);
    pane(m, f, -10.2, 10.2, y, y + .1, .02, '#ccba95', bronze);
  }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    const u = -10.2 + (i + .5) * step, y = 17 + (j + .5) * step;
    m.leaf(f, [[u - .61, y, -.1], [u, y - .61, -.1], [u + .61, y, -.1], [u, y + .61, -.1]], (i + j) % 2 ? '#ae9878' : '#b9a483', bronze);
  }
}

function rotunda(m, stone, rim) {
  const n = m.fine ? 96 : 32, y = 50.56, r = 30.82, h = 69.19 - y;
  drum(m, 0, cz, 32, 32, 42.6, y, stone, n);
  for (let i = 0; i < 48; i++) {
    const a = Math.PI * 2 * i / 48, f = face(32.03 * Math.sin(a), cz + 32.03 * Math.cos(a), Math.sin(a), Math.cos(a));
    pane(m, f, -.87, .87, 43, 47.04, .04, '#495966', { rough: .22, metal: .32 });
    if (m.fine) for (const line of [44.37, 45.83]) pane(m, f, -.87, .87, line, line + .13, .07, '#949b9b', { rough: .47, metal: .35 });
  }
  drum(m, 0, cz, 32.12, r, y - .44, y, rim, n);
  // 자른 구의 높이와 밑지름으로 구의 반지름을 구한다.
  const radius = (r * r + h * h) / (2 * h), angle = Math.asin(r / radius), rows = m.fine ? 12 : 5;
  const point = (a, j, rise = 0) => {
    const v = angle * (1 - j / rows), rho = (radius + rise) * Math.sin(v);
    return [rho * Math.sin(a), 69.19 - radius + (radius + rise) * Math.cos(v), cz + rho * Math.cos(a)];
  };
  const rings = Array.from({ length: rows }, (_, j) => Array.from({ length: n }, (_, i) => point(i * 2 * Math.PI / n, j)));
  roundedSkin(m, rings, '#a1ded3', { rough: .57, metal: .17 }, [0, 69.19, cz]);
  if (m.fine) for (let i = 0; i < 96; i++) {
    const a = i * 2 * Math.PI / 96, wide = i % 6 === 0, d = wide ? .004 : .00094;
    for (let j = 0; j < rows - 1; j++) {
      const ends = [point(a - d, j, .054), point(a + d, j, .054), point(a + d, j + 1, .054), point(a - d, j + 1, .054)];
      solid(m, ends, wide ? '#608e84' : '#97c9b9', { rough: .5, metal: .37 }, [Math.sin(a), .6, Math.cos(a)]);
    }
  }
}

export function nationalAssembly(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#e2e0d9', .17, .21), base = m.finish('stone-large', '#b4b0a6', .24, .31);
  const wall = m.finish('stone-large', '#d2d2cb', .18, .27), shadow = m.finish('concrete', '#999b97', .3, .24);
  const podium = [-77.2, 77.2, cz * 2, 0];
  shell(m, podium, 0, plinth, base);
  lid(m, podium, plinth, wall);
  stairs(m, -25, 25, 0, 15, plinth, stone, 32);
  if (m.fine) for (const side of [-1, 1]) {
    const x = 51 * side;
    for (const y of [1.2, 4.6]) m.box(x - 26, x + 26, y, y + .24, 0, .26, wall, 'flrt');
  }
  // 얇은 창 사이 돌과 처마 띠를 생략해도 뒤가 비치지 않게 안쪽 벽을 잇는다.
  if (m.fine) shell(m, [-60.68, 60.68, cz - 40.28, cz + 40.28], plinth, head, wall);
  shell(m, [-74.72, 74.72, -111.32, -2.48], head, 43.5, wall);
  const { f, b, l, r } = sides(body);
  offices(m, f[0], -61.2, 20, wall);
  offices(m, f[0], 10.2, 20, wall);
  offices(m, b[0], -61.2, 48, wall);
  for (const [side, start] of [l, r]) offices(m, side, start, 32, wall);
  entrance(m, f[0], stone, shadow);
  // 앞뒤로 여덟, 양옆은 모서리를 제외하고 넷씩이다.
  const post = (x, z) => {
    drum(m, x, z, 1.91, 1.64, plinth, head, stone, 8, { a0: Math.PI / 8 });
    if (!m.fine) return;
    m.box(x - 2.04, x + 2.04, plinth, plinth + .46, z - 2.04, z + 2.04, base);
    drum(m, x, z, 1.67, 1.67, head - .39, head, shadow, 8, { a0: Math.PI / 8 });
  };
  for (const z of [-106.4, -7.4]) for (let i = 0; i < 8; i++) post((i - 3.5) * 20.1, z);
  for (const x of [-70.35, 70.35]) for (let i = 1; i <= 4; i++) post(x, -106.4 + i * 19.8);
  // 처마 밑 그늘, 바깥으로 내민 두 줄 띠와 두겁.
  m.box(-75, 75, head, 39.1, -111.6, -2.2, wall, 'fblru');
  m.box(-76, 76, 39.1, 40.04, -112.6, -1.2, stone, 'fblru');
  m.box(-75.7, 75.7, 40.04, 42.86, -112.3, -1.5, wall, 'fblru');
  m.box(-77.2, 77.2, 42.86, 43.5, -113.8, 0, stone, 'fblru');
  lid(m, podium, 43.5, m.finish('concrete', '#83b3d6', .23, .17));
  // 항공사진의 두겁 안쪽은 동서 3.6m, 남북 4.9m의 밝은 띠다.
  // 가까이서는 난간에 완전히 가려지는 띠의 바깥 벽을 만들지 않는다.
  for (const t of [-1, 1]) {
    const x = 75.4 * t, z = cz + 54.45 * t;
    m.box(x - 1.8, x + 1.8, 43.5, 43.65, 2 * cz, 0, wall, m.fine ? t < 0 ? 'tr' : 'tl' : 'tlr');
    m.box(-73.6, 73.6, 43.5, 43.65, z - 2.45, z + 2.45, wall, m.fine ? t < 0 ? 'tf' : 'tb' : 'tfb');
    if (m.fine) crate(m, t * 30.9 - .2, t * 30.9 + .2, 43.5, 43.69, 2 * cz + 4.9, -4.9, '#b4bdb9');
  }
  if (m.fine) {
    for (const [side, from, to] of Object.values(sides(podium))) {
      m.slab(side, from, to, 43.5, 44.17, -.58, 0, stone, 'ft');
      for (let u = from + 1.8; u < to - 1; u += 1.8) pane(m, side, u, u + .04, 40.04, 42.85, -1.47, '#b2b1ac', { rough: .76 });
    }
    for (const s of [-1, 1]) {
      const mid = 40.2 * s, x = 46.6 * s;
      crate(m, mid - 5.8, mid + 5.8, 43.51, 43.83, cz - 19.2, cz + 19.2, '#657a7f', { rough: .42, metal: .31 }, '#354545');
      for (const t of [-1, 1]) {
        const z = cz + t * 24.6;
        m.box(x - 6.2, x + 6.2, 43.52, 47.3, z - 3.42, z + 3.42, stone);
        crate(m, x - 3.7, x + 3.7, 47.3, 47.57, z - 2.61, z + 2.61, '#637e98');
        for (let i = -2; i <= 2; i++) crate(m, x + i * 2 - .75, x + i * 2 + .75, 43.51, 45.32, z + t * 4.36 - .76, z + t * 4.36 + .76, '#a4acb1');
        const u = mid - t * 2.36;
        crate(m, u - 1.25, u + 1.25, 43.84, 45.2, cz + t * 9.6 - 3.75, cz + t * 9.6 + 3.75, '#c8d0d1');
      }
    }
  }
  rotunda(m, stone, base);
  return m.build('National Assembly');
}
