// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 청량리역 롯데캐슬 SKY-L65 랜드마크타워와 저층 상가(롯데몰 벨리타운). 윤곽은 수치지도 2024 건물 SK6WMC(42층, 7,774㎡)이고, 타워와 상가가 나뉘는 자리와 타워 61.5 x 33.4m는 항공 사진의 벽 아래와 OpenStreetMap w1040459262에서 읽었다.
// 앞은 사진 dbcdafa0·10ad1f4d, 선로 쪽은 cb9a7b6e·0652f265, 지붕은 ecb203fc에서 읽었다. 높이: 타워 180m, 상가 윗덩어리 38m.
// 원점은 상가 정면(광장 쪽)의 왼쪽 아래, x는 정면을 볼 때 오른쪽, z는 광장 쪽이다.
import { Mason, face, front } from './mason.js';
import { blades, chillers, cladding, crate, curtain, deck, railing } from './curtain.js';
import { letters } from './letters.js';

const sky = ['#6c8eb0', '#6889ab', '#7092b4', '#6587a8', '#6e90b2'], dark = ['#3f4f5d', '#4a5b69', '#374754'], silver = '#cfcdc6', steel = { rough: .42, metal: .5 }, matt = { rough: .85 };
const W = 106.5, towerW = 61.5, back = -65, split = -31.6;

export function skyL65Mall(lib, place = {}) {
  const m = new Mason(lib, place), core = m.finish('concrete', '#5d6164', .2, .3), lawn = m.finish('stucco', '#6f7d45', .1, .2), paving = m.finish('stone-large', '#b5b2ab', .2, .3);
  const at = z => face(0, z, 0, 1), rear = z => face(0, z, 0, -1), right = x => face(x, 0, 1, 0), left = x => face(x, 0, -1, 0), rect = (u0, u1, y0, y1, w) => [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]];
  mall(); tower();
  return m.build('SKY-L65 Mall');

  /** 빗금 이음이 톱니처럼 접힌 은색 판: 칸마다 오른쪽 빗변이 앞으로 들려 어두운 틈이 생긴다. inside(x, y)가 거짓이면 평판이다. */
  function folded(f, u0, u1, y0, y1, w, inside = () => true) {
    m.leaf(f, rect(u0, u1, y0, y1, w), silver, steel); if (!m.fine) return;
    const rows = Math.max(1, Math.round((y1 - y0) / 2.5)), h = (y1 - y0) / rows, c = 4.7, slant = 3.3, lip = .5;
    for (let j = 0; j < rows; j++) {
      const y = y0 + h * j + .03, t = y0 + h * (j + 1) - .03;
      for (let a = u0 + .1; a < u1; a += c) {
        const b = a + c - .06; if (a < u0 || b + slant > u1 || !inside(a + c / 2, y) || !inside(b + slant, t)) continue;
        m.leaf(f, [[a, y, w + .03], [b, y, w + lip], [b + slant, t, w + lip], [a + slant, t, w + .03]], (Math.round(a) + j) % 3 ? '#d8d6cf' : '#cdcbc4', steel);
        m.leaf(f, [[b, y, w + lip], [b + .3, y, w + .04], [b + slant + .3, t, w + .04], [b + slant, t, w + lip]], '#77787a', matt);
        m.leaf(f, [[a + slant, t, w + .03], [b + slant, t, w + lip], [b + slant, t + .04, w + .02]], '#8b8c8c', matt);
      }
    }
    for (let u = u0; u < u1; u += 1.85) m.leaf(f, rect(u - .015, u + .015, y0, y1, w + .015), '#a3a19b', matt);
  }

  function mall() {
    const low = 8.4, left1 = 5, mid = 23.5, gap = 25.8, high = 37.3, S = 55;
    // 속심과 밑바닥. 처마 밑판, 오른쪽 유리와 같은 자리에 오는 면은 그리지 않는다.
    m.box(1, W - 1, low, mid - .2, -S + .6, -1, core, 'fblrt'); m.box(1, 58, gap + .02, high - .4, split, -1, core, 'fbltu'); m.box(1, W - 1, -3, low, -S + .6, -9, core, 'fblr');
    // 아래 덩어리: 왼쪽부터 x 88까지 접힌 판, 그 아래 평판, 오른쪽 유리 상자.
    folded(front, 0, 88, 10.8, mid, 0, (u, y) => u < 84 - (mid - y) * .4);
    cladding(m, front, 0, W, low, 10.8, 0, { color: silver, bay: 1.85, row: 2.4, seam: '#a3a19b', finish: steel }); cladding(m, front, 0, 32, left1, low, 0, { color: silver, bay: 1.85, row: 1.7, seam: '#a3a19b', finish: steel }); m.leaf(front, [[32, left1, 0], [38, low, 0], [32, low, 0]], silver, steel); deck(m, front, 0, 32, left1, -9, 0, '#8b8c8a', matt, -1); cladding(m, front, 88, 90.5, 10.8, mid, 0, { color: silver, bay: 1.25, row: 4.2, finish: steel }); cladding(m, front, 103.2, W, 10.8, mid, 0, { color: silver, bay: 1.6, row: 4.2, finish: steel });
    { const out = 1.6, glass = { bay: 2.1, row: 2.15, tones: sky, frame: '#8ea3b1', seed: 5, lit: .12 }; curtain(m, at(out), 90.5, 103.2, 6.2, mid + .8, 0, glass); curtain(m, left(90.5), 0, out, 6.2, mid + .8, 0, glass); curtain(m, right(103.2), -out, 0, 6.2, mid + .8, 0, glass); deck(m, front, 90.5, 103.2, mid + .8, 0, out, '#8d989e'); deck(m, front, 90.5, 103.2, 6.2, 0, out, '#8d989e', matt, -1); }
    // 열린 1층: 물러난 유리 상점과 기둥, 오른쪽은 주차장 입구.
    deck(m, front, 0, W, low, -9, 0, '#8b8c8a', matt, -1); curtain(m, at(-5), 0, 80, 0, low, 0, { bay: 2.2, row: 2.8, tones: ['#5f6a6c', '#6f7364', '#56666e'], frame: '#3d4144', seed: 8, lit: .55 }); m.leaf(at(-8.8), rect(80, W, 0, low, 0), '#24282b', matt);
    for (let x = 2; x < W; x += 9.4) m.parts.bar(m.place([x, -3, -1.2]), m.place([x, low, -1.2]), .42, '#b7b9b8', { sides: 12, rough: .5, metal: .25 });
    // 4층 테라스 띠와 윗덩어리.
    m.floor([[0, 0], [W, 0], [W, -S], [towerW + 1.5, -S], [towerW + 1.5, split], [0, split]], mid, paving); railing(m, [59, mid, -.3], [W, mid, -.3], 1.2, '#b9c3c8', 2.2);
    curtain(m, at(-1.2), 0, 57, mid, gap, 0, { bay: 2.4, row: 2.8, tones: ['#7c6f5a', '#6b6f70', '#8c7b5c'], frame: '#4a4d50', seed: 9, lit: .7 }); for (let x = .6; x < 57; x += 9.4) m.slab(front, x, x + 1.1, mid, gap, -1.2, 0, core, 'flr'); deck(m, front, 0, 58, gap, -1.2, 0, '#9a9b98', matt, -1);
    // 윗덩어리: 왼쪽 은색 판, 오른쪽 비스듬한 큰 유리.
    const lean = y => 29 + (y - gap) * .72, G = 34.9;
    for (const [u, v, tone] of [[0, 0, silver]]) m.leaf(front, [[u, gap, v], [lean(gap), gap, v], [lean(G), G, v], [u, G, v]], tone, steel);
    if (m.fine) { for (let y = gap + 1.6; y < G; y += 1.6) m.leaf(front, rect(0, lean(y), y - .02, y + .02, .02), '#a3a19b', matt); for (let x = 1.85; x < lean(G); x += 1.85) { const y0 = Math.max(gap, gap + (x - 29) / .72); if (y0 < G) m.leaf(front, rect(x - .015, x + .015, y0, G, .02), '#a3a19b', matt); } }
    { const n = m.fine ? 14 : 3, rows = m.fine ? 4 : 1; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const y0 = gap + (G - gap) * j / rows, y1 = gap + (G - gap) * (j + 1) / rows, p = (t, y) => [lean(y) + (58 - lean(y)) * t, y, 0]; m.leaf(front, [p(i / n, y0), p((i + 1) / n, y0), p((i + 1) / n, y1), p(i / n, y1)], sky[(i * 3 + j * 2) % 5], { rough: .08, metal: .5, glow: -.2 }); if (m.fine) { const a = p(i / n, y0), b = p(i / n, y1); m.leaf(front, [[a[0] - .04, a[1], .05], [a[0] + .04, a[1], .05], [b[0] + .04, b[1], .05], [b[0] - .04, b[1], .05]], '#b4c1ca', steel); } } if (m.fine) for (let j = 0; j <= rows; j++) { const y = gap + (G - gap) * j / rows; m.leaf(front, rect(lean(y), 58, y - .04, y + .04, .05), '#b4c1ca', steel); } }
    folded(front, 0, 58, G, high, 0); curtain(m, right(58), 0, -split, gap, high, 0, { bay: 2.1, row: 2.4, tones: sky, frame: '#8ea3b1', seed: 11 }); cladding(m, left(0), split, 0, low, high, 0, { color: silver, bay: 3, row: 4.2, finish: steel }); cladding(m, right(W), 0, S, low, mid, 0, { color: silver, bay: 3, row: 4.2, finish: steel }); cladding(m, rear(-S), -W, -towerW - 1.5, 0, mid, 0, { color: '#b5b3ad', bay: 3, row: 4.2, finish: steel }); cladding(m, right(towerW + 1.5), -split, S, 0, mid, 0, { color: '#b5b3ad', bay: 3, row: 4.2, finish: steel });
    m.leaf(left(0), rect(split, 0, -3, low, 0), '#55595a', matt); m.leaf(right(W), rect(0, S, -3, low, 0), '#55595a', matt);
    if (m.fine) { letters(m, front, 'LOTTE MALL', 4.4, 35.2, .95, 1.9, '#c5222d', { thick: .2 }); letters(m, front, 'L65호텔웨딩', 37.4, 30.4, .12, 1.7, '#e9eef2', { thick: .1 }); m.parts.bar(m.place([2.6, 36.1, .8]), m.place([2.6, 36.1, 1]), 1.05, '#c5222d', { sides: 16, rough: .5, glow: 1 }); }
    // 지붕 정원과 뒤쪽 낮은 덩어리.
    m.floor([[0, 0], [58, 0], [58, split], [0, split]], high, lawn); m.box(2, 56, high, high + .15, -24, -19, paving, 't');
    for (const f of [[0, 58, 0], [0, 58, split + .4]]) crate(m, f[0], f[1], high, high + 1.1, f[2] - .4, f[2], silver, steel);
    m.box(66, W - 3, mid, 29.6, -S + 2, -22, core, 'fblrt'); cladding(m, at(-21.9), 66, W - 3, mid, 29.6, 0, { color: silver, bay: 1.85, row: 2.1, finish: steel }); curtain(m, at(-21.7), 68, 84, 24.4, 28.4, 0, { bay: 2, row: 2, tones: sky, frame: '#8ea3b1', seed: 14 }); m.floor([[66, -22], [W - 3, -22], [W - 3, -S + 2], [66, -S + 2]], 29.65, lawn); railing(m, [66, 29.6, -22], [W - 3, 29.6, -22], 1.2, '#b9c3c8', 2.2);
    for (const [x, y, z, h] of [[4, high, -5, 5], [9, high, -8, 6], [15, high, -4, 5], [21, high, -9, 6], [28, high, -5, 5], [34, high, -8, 6], [41, high, -4, 5], [47, high, -9, 6], [54, high, -6, 5], [70, 29.6, -25, 6], [76, 29.6, -29, 7], [83, 29.6, -25, 6], [90, 29.6, -31, 7], [97, 29.6, -26, 6], [72, 29.6, -36, 6], [86, 29.6, -38, 7], [98, 29.6, -36, 6], [62, mid, -6, 4], [80, mid, -7, 4], [95, mid, -6, 4]]) m.tree([x, y, z], h, h > 5 ? 0 : 1);
  }

  /** 랜드마크타워: 세로 흰 날, 위아래에서 비스듬히 끝나는 굵은 날, 앞뒤를 가르는 홈, 기울어진 꼭대기. */
  function tower() {
    const x0 = -.7, x1 = x0 + towerW, z0 = back, z1 = split, storey = 3.6, top = x => 180 - (x - x0) / towerW * 11.5, body = 160, notch = [19, 23.6];
    m.box(x0 + .5, x1 - .5, 0, body, z0 + .5, z1 - .5, core, 'fblru');
    // 앞뒤 벽: s가 1이면 광장 쪽, -1이면 선로 쪽.
    for (const s of [1, -1]) {
      const f = s > 0 ? at(z1) : rear(z0), U = x => s * x, y0 = s > 0 ? 23.5 : 0, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q);
      for (const [a, b] of [[x0, x0 + notch[0]], [x0 + notch[1], x1]]) { const [p, q] = span(a, b); curtain(m, f, p, q, y0, body, 0, { bay: 1.92, row: storey, tones: sky, frame: '#8198ab', line: .06, seed: 21 + a + s, lit: .03 }); slant(f, a, b, s); }
      // 홈: 물러난 유리와 검은 환기 날.
      const [p, q] = span(x0 + notch[0], x0 + notch[1]); curtain(m, f, p, q, y0, 116, 0, { bay: 1.92, row: storey, tones: sky, frame: '#8198ab', line: .06, seed: 33 + s }); m.leaf(f, rect(p, q, 116, 136, -.3), '#14181b', matt); blades(m, f, p, q, [118, 121.4, 124.8, 128.2, 131.6, 135], -.2, .15, '#d9dcdd', .75); m.leaf(f, rect(p, q, 136, body + 8, -1.8), s > 0 ? '#3a6fc0' : '#6f7d88', { rough: .12, metal: .45 });
      for (const u of [p, q]) m.leaf(face(f.ox + f.tx * u, f.oz + f.tz * u, u === p ? f.tx : -f.tx, u === p ? f.tz : -f.tz), rect(...(u === p ? [0, 1.8] : [-1.8, 0]), 116, body + 8, 0), '#4a5c6c', matt);
      // 검은 설비층.
      { const [a, b] = s > 0 ? span(x0, x0 + notch[0]) : span(x0, x1); m.leaf(f, rect(a, b, 112.6, s > 0 ? 114.4 : 119, .1), '#191d20', matt); }
      // 세로 날: 위는 가늘고 아래는 굵다. 굵은 자리의 끝이 비스듬하다.
      const count = m.fine ? 16 : 6;
      for (let i = 0; i <= count; i++) {
        const x = x0 + .3 + (towerW - .6) * i / count; const gap = x > x0 + notch[0] - .2 && x < x0 + notch[1] + .2;
        const wide = s > 0 ? 70 - (x - x0) * .12 : 62 + (x1 - x) * .2, end = gap ? 114 : s > 0 ? top(x) - 2 : 136 + (x1 - x) * .22, foot = s > 0 ? y0 : 3 + (x1 - x) * .16;
        m.slab(f, U(x) - .62, U(x) + .62, foot, wide, 0, .42, fin(), m.fine ? 'flrt' : 'f'); m.leaf(f, rect(U(x) - .2, U(x) + .2, wide, end, .35), '#dfe3e6', steel); if (m.fine) for (const k of [-1, 1]) { const side = face(f.ox + f.tx * (U(x) + k * .2), f.oz + f.tz * (U(x) + k * .2), f.tx * k, f.tz * k); m.leaf(side, k > 0 ? rect(-.35, 0, wide, end, 0) : rect(0, .35, wide, end, 0), '#b4bdc4', steel); }
      }
      if (s < 0) m.leaf(f, [[U(x1), 0, .2], [U(x0), 0, .2], [U(x0), 13, .2], [U(x1), 3, .2]], '#24282c', matt);
    }
    // 옆벽: 홈이 있는 짙은 유리. 왼쪽(역 쪽) 위에 이름이 붙는다.
    for (const [f, u0, u1, y0, peak, seed] of [[left(x0), z0, z1, 0, top(x0), 41], [right(x1), -z1, -z0, 23.5, top(x1), 42]]) {
      curtain(m, f, u0, u1, y0, peak, 0, { bay: 2.06, row: storey, tones: ['#66798a', '#5c6f80', '#708394', '#586a7a'], frame: '#7d8f9d', line: .05, seed, lit: .02 }); m.leaf(f, rect(u0 + 14.6, u0 + 18.4, 40, peak - 26, .08), '#20262b', matt);
      if (m.fine) for (let k = 0; k < 26; k++) { const y = 62 + k * 4, u = u0 + 12 + (k * 7 % 5) * 2.1; if (y < peak - 24) m.leaf(f, rect(u, u + 1.2, y, y + 3.4, .09), '#27303a', matt); }
      m.leaf(f, rect(u0, u0 + .3, y0, peak, .12), '#b9c2c9', steel); m.leaf(f, rect(u1 - .3, u1, y0, peak, .12), '#b9c2c9', steel);
    }
    if (m.fine) letters(m, left(x0), 'LOTTE', z0 + 10.6, 172, .2, 3, '#e8ecef');
    // 꼭대기: 난간벽 안의 지붕, 태양광 지붕, 헬기장, 설비.
    crate(m, x0 + .4, x1 - .4, body - .4, body, z0 + .4, z1 - .4, '#8c9092', matt); crate(m, x0 + 18, x0 + 36, body, body + 9, z0 + 7, z1 - 7, '#a5a8a6', matt, '#c9c0ac'); const H = body + 9.2;
    if (m.fine) { const tri = [], c = [x0 + 27, (z0 + z1) / 2]; for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14, b = (k + 1) * Math.PI / 14, q = (r, t) => m.place([c[0] + Math.cos(t) * r, H, c[1] + Math.sin(t) * r]); tri.push(...q(6.2, a), ...q(6.8, b), ...q(6.8, a), ...q(6.2, a), ...q(6.2, b), ...q(6.8, b)); } m.parts.flat(tri, '#f0f0ec', matt); for (const [a, b, p, q] of [[-2.4, -1.6, -3, 3], [1.6, 2.4, -3, 3], [-1.6, 1.6, -.4, .4]]) crate(m, c[0] + a, c[0] + b, H - .05, H, c[1] + p, c[1] + q, '#f0f0ec', matt); }
    for (const [a, b] of [[z0 + 1.5, z0 + 6], [z1 - 6, z1 - 1.5]]) chillers(m, x0 + 19, x1 - 3, a, b, body + .5, 3, 3.4); chillers(m, x0 + 40, x1 - 3, z0 + 9, z1 - 9, body + .5, 3, 3.6);
    { const p = [[x0 + .4, top(x0) - 1, z1 - .4], [x0 + 17.5, top(x0 + 17.5) - 1, z1 - .4], [x0 + 17.5, top(x0 + 17.5) - 1, z0 + .4], [x0 + .4, top(x0) - 1, z0 + .4]], q = p.map(v => m.place(v)); m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(i => q[i]), '#2a333c', { rough: .25, metal: .45 }); if (m.fine) for (let k = 1; k < 9; k++) { const t = k / 9, mix = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w); m.parts.bar(m.place(mix(p[0], p[1], t).map((v, i) => i === 1 ? v + .06 : v)), m.place(mix(p[3], p[2], t).map((v, i) => i === 1 ? v + .06 : v)), .07, '#a9b3ba', { sides: 4 }); m.parts.bar(m.place(mix(p[0], p[3], t).map((v, i) => i === 1 ? v + .06 : v)), m.place(mix(p[1], p[2], t).map((v, i) => i === 1 ? v + .06 : v)), .07, '#a9b3ba', { sides: 4 }); } }

    /** 몸체 위로 솟은 난간벽: 윗선이 오른쪽으로 내려간다. */
    function slant(f, a, b, s) {
      const n = m.fine ? Math.round((b - a) / 1.92) : 3;
      for (let i = 0; i < n; i++) { const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n, [u, v] = [s * p, s * q]; m.leaf(f, [[u, body, 0], [v, body, 0], [v, top(q), 0], [u, top(p), 0]], sky[(i * 3) % 5], { rough: .14, metal: .4 }); const g = { ...f, nx: -f.nx, nz: -f.nz }; m.leaf(g, [[u, body, .2], [v, body, .2], [v, top(q), .2], [u, top(p), .2]], '#78858f', matt); if (m.fine) m.leaf(f, [[u - .05, body, .06], [u + .05, body, .06], [u + .05, top(p), .06], [u - .05, top(p), .06]], '#8198ab', steel); }
      if (m.fine) for (let y = body + storey; y < top(a); y += storey) { const reach = Math.min(b, x0 + (180 - y) / 11.5 * towerW); if (reach > a) m.leaf(f, rect(Math.min(s * a, s * reach), Math.max(s * a, s * reach), y - .05, y + .05, .07), '#8198ab', steel); }
    }
  }
  function fin() { return m.finish('stucco', '#d9dcdd', .05, .15); }
}
