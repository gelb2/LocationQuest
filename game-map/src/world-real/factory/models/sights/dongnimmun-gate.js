// 정본: [독립문](../../../../../../design/landmarks/MODERN-CANON.md#독립문)
// 정면은 영은문 주초가 있는 남동쪽. 문과 기단의 가운데를 같은 축에 맞춘다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { belt, drum } from './parts-modern.js';
import { flag } from './flags-modern.js';
import { blossom, inscription, voussoirs } from './relief-modern.js';

const half = 5.74, depth = 6.25, radius = 2.535, spring = 7.7, rise = 2.36;
const top = 12.04, mid = 10.014, cz = -5.15;
// 문 위에는 양면 모두 오른쪽 글자부터 읽는 이름이 있다.
const backText = {
  門: [
    [[1, 9.5], [1, .7], [4.2, .7], [4.2, 4.6], [1, 4.6]], [[1, 2.6], [4.2, 2.6]],
    [[6, 2.6], [9, 2.6]], [[9, 4.6], [5.8, 4.6], [5.8, .7], [9, .7], [9, 9.3], [7.8, 8.8]],
  ],
  立: [
    [[4.4, .5], [5.2, 1.8]], [[1.4, 2.8], [8.5, 2.8]], [[2.9, 4], [3.9, 7.4]],
    [[7.2, 3.8], [5.4, 8.8]], [[.5, 8.8], [9.5, 8.8]],
  ],
  獨: [
    [[.45, 1.2], [2.2, 3.7], [2.75, 5.3], [2.65, 8.3], [2.05, 9.45], [.9, 9]],
    [[3, .65], [2.1, 2.1], [.4, 4.05]], [[2.6, 4.4], [.5, 7.05]],
    [[3.9, .7], [9, .7], [9, 3.15], [3.9, 3.15], [3.9, .7]], [[5.55, .8], [5.55, 3.1]], [[7.3, .8], [7.3, 3.1]],
    [[4.7, 3.2], [3.45, 5.55]], [[4.25, 4.35], [9.3, 4.35], [9.15, 9.25], [8.35, 9.5]],
    [[4.3, 5.8], [7.7, 5.8], [7.7, 7.3], [4.3, 7.3], [4.3, 5.8]], [[6.1, 5.1], [6.1, 8.65]],
    [[3.75, 9.25], [7.55, 8.35]], [[7.4, 7.9], [7.97, 9.1]],
  ],
};

function tablet(m, f, south, facing, rim) {
  const y = 11.32, stone = '#716c63';
  m.slab(f, -2.08, 2.08, y - .41, y + .41, -.01, .075, facing, 'flrtu');
  for (const u of [-1.656, 1.656]) {
    m.slab(f, u - .409, u + .409, y - .395, y + .395, .07, .132, rim, 'flrtu');
    flag(m, f, u, y, .15, .559, '#6a6254', { raised: '#736f67', inset: '#a6a09a' });
  }
  if (!m.fine) return;
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * .827, color = '#e1dacc';
    m.slab(f, u - .405, u + .405, y - .395, y + .395, .07, .132, rim, 'flrtu');
    for (const [shift, z, col] of [[.019, .152, stone], [0, .17, color]]) {
      if (south) letters(m, f, '문립독'[i], u - .283 + shift, y - .312 - shift, z, .625, col, { thick: .076, finish: { rough: .9 } });
      else inscription(m, f, backText['門立獨'[i]], u - .34 + shift, y - .34 - shift, z, .68, col, .064);
    }
  }
}

function parapet(m, f, span, count, stone) {
  const l = span - 1.23;
  for (const [a, b, w0, w1] of [[top, 12.25, -.49, .04], [12.97, 13.1, -.41, -.045]]) {
    m.slab(f, -l, l, a, b, w0, w1, stone, 'ftu');
    m.sheet(f, [[-l, a, w0], [l, a, w0], [l, b, w0], [-l, b, w0]], stone, [0, 0, -1]);
  }
  const howMany = m.fine ? count : Math.ceil(count / 2);
  for (let i = 0; i < howMany; i++) {
    const u = l * ((i + .5) * 2 / howMany - 1);
    if (!m.fine) {
      m.slab(f, u - .112, u + .112, 12.24, 12.98, -.34, -.06, stone, 'f');
      m.sheet(f, [[u - .112, 12.24], [u + .112, 12.24], [u + .112, 12.98], [u - .112, 12.98]].map(p => [...p, -.34]), stone, [0, 0, -1]);
      continue;
    }
    const [x, , z] = m.on(f, u, 0, -.235);
    const profile = [[12.24, .206], [12.36, .196], [12.4, .146], [12.46, .174], [12.51, .126], [12.78, .108], [12.86, .151], [12.98, .137]];
    for (let j = 1; j < profile.length; j++) {
      const [a, r] = profile[j - 1], [b, R] = profile[j];
      drum(m, x, z, r, R, a, b, stone, { cap: false, sides: 8 });
    }
  }
}

function shafts(m, f, granite, trim) {
  for (const sign of [-1, 1]) {
    const u = sign * 2.92;
    const [x, , z] = m.on(f, u, 0, .176);
    const profile = [[2.68, .246], [4.12, .227], [4.14, .264], [4.21, .266],
      [4.25, .234], [4.31, .271], [4.37, .224], [5.58, .224], [5.8, .324]];
    if (m.fine) {
      const shadow = m.finish('stone', '#686460', .42, .52);
      m.slab(f, u - .357, u + .357, 2.5, 5.86, 0, .02, shadow, 'f');
      for (let i = 1; i < profile.length; i++) {
        const [a, r] = profile[i - 1], [b, R] = profile[i];
        drum(m, x, z, r, R, a, b, granite, { cap: false, sides: 14 });
      }
    } else drum(m, x, z, .25, .23, 2.68, 5.81, trim, { sides: 13, cap: false });
    const bands = [[2.27, 2.39, .39], [2.39, 2.76, .323], [2.76, 2.85, .353], [5.77, 6.05, .302],
      [6.05, 6.17, .364], [6.17, 6.3, .305], [6.3, 6.41, .362], [6.41, 6.61, .34],
      [6.61, 6.75, .408], [6.75, 6.94, .377], [6.94, 7.03, .456], [7.03, 7.25, .416],
      [7.25, 7.38, .506], [7.38, 7.51, .451], [7.51, spring, .55]];
    for (const [a, b, r] of m.fine ? bands : [[2.32, 2.78, .36], [5.75, 6.71, .37], [6.71, spring, .52]]) {
      m.slab(f, u - r, u + r, a, b, -.1, .23 + r * .72, trim, 'flrtu');
    }
  }
}

// 양쪽 모서리는 긴 장대석과 짧은 장대석이 엇갈린다. 돌벽 한 단의 높이는 약 30cm다.
function courses(m, f, end, trim, granite, side) {
  if (!m.fine) return;
  const count = 35, pitch = (11.79 - 1.29) / count;
  for (let k = 0; k < count; k++) {
    const y = 1.29 + k * pitch;
    for (const s of [-1, 1]) {
      const w = k % 2 ? .428 : .07, shift = k % 2 ? .075 : .023;
      const a = s === -1 ? -end - shift : end - w, b = s === -1 ? -end + w : end + shift;
      m.slab(f, a, b, y, y + pitch - .009, 0, shift, k % 2 ? trim : granite, 'flrtu');
    }
    // 가로 줄눈은 홍예가 시작되는 돌 아래까지 이어진다.
    const edge = y < spring ? radius : y > 10.93 ? 0 : Math.sqrt(Math.max(0, 1 - ((y - spring) / 3.11) ** 2)) * 3.13;
    const tone = '#837d71';
    for (const [a, b] of (side || !edge) ? [[-end, end]] : [[-end, -edge], [edge, end]]) {
      m.leaf(f, [[a, y, .012], [b, y, .012], [b, y + .016, .012], [a, y + .016, .012]], tone, { rough: .9 });
      for (let u = a + (k % 2 ? .51 : 1.03); u < b - .09; u += 1.07) {
        if (!side && y >= spring && Math.abs(u) < 3.27) continue;
        m.leaf(f, [[u, y, .013], [u + .012, y, .013], [u + .012, y + pitch, .013], [u, y + pitch, .013]], tone, { rough: .9 });
      }
    }
  }
}

function corner(m, x, z, stone, trim) {
  for (const [r, y0, y1, mat] of [[.81, 11.82, 11.91, stone], [.882, 11.91, 12.14, trim], [.71, 12.14, 13.29, stone],
    [.781, 13.29, 13.46, trim], [.82, 13.46, 13.55, stone], [.73, 13.55, 13.73, trim], [.52, 13.73, 13.84, stone]]) {
    if (m.fine || y1 - y0 > .3) m.box(x - r, x + r, y0, y1, z - r, z + r, mat, 'fblrtu');
  }
  if (!m.fine) {
    m.box(x - .78, x + .78, 13.29, 13.8, z - .78, z + .78, trim);
    drum(m, x, z, .36, .096, 13.8, 14.28, trim, { sides: 14 });
    return;
  }
  const path = [[13.84, .254], [13.94, .291], [14.06, .28], [14.17, .224], [14.25, .151], [14.28, .061]];
  for (let i = 1; i < path.length; i++) {
    const [y0, a] = path[i - 1], [y1, b] = path[i];
    drum(m, x, z, a, b, y0, y1, trim, { sides: 12, cap: i === path.length - 1 });
  }
}

export function dongnimmunGate(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('stone', '#d0ccc2', .53, .58), brick = m.finish('brick', '#8a4936', .32, .33);
  const plinth = m.finish('stone-large', '#aaa395', .63, .55);
  const trim = m.finish('stone', '#dbd6ca', .41, .45), frame = m.finish('stucco', '#d9d4c9', .38, .41);
  const w = depth / 2, peak = spring + rise, steps = m.fine ? 40 : 12;
  const arc = Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI * i / steps;
    return [-Math.cos(a) * radius, spring + rise * Math.sin(a)];
  });
  const front = face(mid, cz + w, 0, 1);
  const contour = [[-half, -.72], [-radius, -.72], ...arc, [radius, -.72], [half, -.72], [half, top], [-half, top]];
  // 붉은 벽돌로 쌓은 홍예의 안쪽과 두 돌 테두리. 통로는 바닥부터 아치까지 비운다.
  m.edge(front, arc, -.39, .39 - depth, brick, false, true, .91);
  for (const direction of [1, -1]) {
    const f = face(mid, cz + w * direction, 0, direction);
    m.plate(f, contour, [], 0, granite, { eaves: top });
    m.edge(f, arc, 0, -.39, trim, false, true);
    const side = face(mid + direction * half, cz, direction, 0);
    m.slab(side, -w, w, -.72, top, 0, 0, granite, 'f');
    const tunnel = face(mid + direction * radius, cz, -direction, 0);
    // 남쪽에서 볼 때 왼쪽 기둥 안으로 지붕에 오르는 문이 나 있다.
    const left = direction < 0;
    const door = [[1.44, .05], [2.5, .05], [2.5, 2.22], [1.44, 2.22]];
    m.plate(tunnel, [[-w, -.72], [w, -.72], [w, spring], [-w, spring]], left ? [door] : [], 0, granite, { depth: .29, eaves: spring });
    if (left) {
      m.sheet(tunnel, door.map(p => [...p, -.245]), m.finish('stucco', '#47433d'));
      if (m.fine) m.slab(tunnel, 1.35, 2.59, 2.22, 2.51, 0, .027, trim, 'flrtu');
    }
    if (m.fine) {
      for (let k = 0; k < 21; k++) {
        const y = 1.29 + k * (spring - 1.29) / 21;
        for (const [a, b] of left && y < 2.22 ? [[-w, 1.44], [2.5, w]] : [[-w, w]]) {
          m.slab(tunnel, a, b, y, y + .02, 0, .012, plinth, 'f');
        }
      }
    }
    tablet(m, f, direction === 1, trim, frame);
    shafts(m, f, granite, trim);
    courses(m, f, half, trim, granite, false);
    courses(m, side, w, trim, granite, true);
    if (m.fine) {
      voussoirs(m, f, 0, spring, .01, radius, rise, .59, .096, frame, { stones: 21, key: .138, joint: .021 });
      const shield = [[-.414, peak + .947], [.414, peak + .947], [.318, peak - .07], [0, peak - .26], [-.318, peak - .07]];
      m.plate(f, shield, [], .314, trim, { rim: .72, back: true });
      blossom(m, f, 0, peak + .29, .314, .257, granite, '#867d69');
      for (const u of [-3.38, 3.38]) {
        m.slab(f, u - .18, u + .18, 11.8, 12.05, 0, .58, granite, 'flrtu');
        m.slab(f, u - .068, u + .068, 11.945, 12.034, .57, .59, plinth, 'f');
        for (const s of [-1, 1]) {
          const c = u + s * .125;
          m.slab(f, c - .054, c + .054, 12.047, 12.164, 0, .58, trim, 'flrt');
        }
      }
    }
    parapet(m, side, w, 7, frame);
    parapet(m, f, half, 16, frame);
    const a = mid + direction * radius, b = mid + direction * half;
    const block = [[a, cz - w], [b, cz - w], [b, cz + w], [a, cz + w]];
    belt(m, block, -.72, .88, .15, plinth);
    belt(m, block, .88, 1.29, .051, trim);
  }
  const whole = [[mid - half, cz - w], [mid + half, cz - w], [mid + half, cz + w], [mid - half, cz + w]];
  belt(m, whole, 11.79, top, .132, trim);
  m.floor(whole, top, granite);
  for (const x of [mid - 4.94, mid + 4.94]) for (const z of [cz - w + .63, cz + w - .63]) corner(m, x, z, granite, trim);
  const pillar = m.finish('stone-large', '#9e9483', .66, .71);
  const base = m.finish('stone', '#918676', .71, .6);
  // 서로 다른 거리에서 찍은 정면 사진 두 장으로 맞춘 영은문 주초의 자리와 높이.
  socket(m, 7.039, 6.65, 5.69, pillar, base);
  socket(m, 13.239, 6.65, 5.69, pillar, base);
  // 주초 두 개와 홍예 사이를 잇는 길은 잔디와 높이를 달리한다.
  const lawn = m.finish('stucco', '#818453', .55, .32);
  m.box(.04, mid - 1.26, -.6, .066, -10.26, -.13, lawn);
  m.box(mid + 1.26, 18.88, -.6, .066, -10.26, -.13, lawn);
  m.box(mid - 1.26, mid + 1.26, -.6, .046, -10.26, -.13, trim);
  for (const x of [mid - 1.26, mid + 1.26]) m.box(x - .061, x + .061, -.43, .076, -10.26, -.13, frame);
  // 대장 경계에서 광장까지 지면이 18cm 올라간다. 두 주초 아래에서는 잔디가 아래 받침과 닿는다.
  const way = (a, b, h, material) => {
    if (a > b) [a, b] = [b, a];
    const p = (x, z) => [mid + x, h + (z + .13) * .0103 + Math.max(0, z - 5.5) * .0117, z];
    for (const [near, far] of [[-.13, 5.5], [5.5, 10.16]]) {
      const ring = [p(a, near), p(b, near), p(b, far), p(a, far)];
      m.poly(ring, material, [0, 1, 0]);
      for (const [i, normal] of [[1, [1, 0, 0]], [2, [0, 0, 1]], [3, [-1, 0, 0]]]) {
        if (i === 2 && far === 5.5) continue;
        const x = ring[i], y = ring[(i + 1) % 4];
        m.poly([x, y, [y[0], -.6, y[2]], [x[0], -.6, x[2]]], material, normal);
      }
    }
  };
  way(-1.26, 1.26, .046, trim);
  for (const d of [-1, 1]) {
    way(d < 0 ? .04 - mid : 18.88 - mid, d * 1.316, .066, lawn);
    way(d * 1.321, d * 1.199, .076, frame);
  }
  return m.build('Independence Gate');
}

// 영은문 주초. 받침돌 안상의 곡선과 그 위의 긴 석주를 한 쌍씩 둔다.
function socket(m, x, z, height, stone, trim) {
  const rect = r => [x - r, x + r, z - r, z + r];
  m.block(rect(1.035), -.4, rect(1.035), .23, stone, 'fblrt');
  m.block(rect(.769), .23, rect(.769), 1.29, trim, 'fblrt');
  m.block(rect(.769), 1.29, rect(.69), 1.39, stone, 'fblrt');
  if (!m.fine) {
    m.block(rect(.702), 1.39, rect(.595), height, trim, 'fblrt');
    return;
  }
  const motif = [[-.24, .27], [-.24, .39], [-.19, .4], [-.14, .47], [-.05, .47], [0, .51],
    [.05, .47], [.14, .47], [.19, .4], [.24, .39], [.24, .27]];
  for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const f = face(x, z, a, b);
    for (const mid of [-.356, .356]) {
      const pts = motif.map(([u, y]) => [mid + 1.31 * u, 1.68 * y + .25]);
      m.plate(f, pts, [], .775, stone, { rim: .006 });
      m.band(f, pts, .775, pts.map(([u, y]) => [mid + (u - mid) * 1.08, .89 + (y - .89) * 1.18]), .794, trim);
    }
  }
  // 네 귀마다 1/4원 세 조각을 잇고 평평한 네 면을 남긴다.
  const ring = (r, y) => Array.from({ length: 16 }, (_, i) => {
    const a = Math.floor(i / 4) * Math.PI / 2, b = a + i % 4 * Math.PI / 6;
    return [x + Math.sign(Math.cos(a + .6)) * (r - .21) + Math.cos(b) * .21, y, z + Math.sign(Math.sin(a + .6)) * (r - .21) + Math.sin(b) * .21];
  });
  const low = ring(.693, 1.39), high = ring(.566, height);
  for (let i = 0; i < high.length; i++) {
    const j = (i + 1) % high.length;
    m.poly([low[i], low[j], high[j], high[i]], stone, [low[i][0] - x, 0, low[i][2] - z], { eaves: height });
  }
  m.floor(high.map(([x, , z]) => [x, z]), height, stone);
}
