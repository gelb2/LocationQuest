// 정본: [원각사지 십층석탑](../../../../../../design/landmarks/MODERN-CANON.md#원각사지-십층석탑)
import { face } from '../mason.js';
import { metal, sheet } from './parts-modern.js';

const w = 4.537, half = 3.772, bottom = .978, height = 14.678, top = height - 1.47;
const frame = '#abb6b9';

// 네 모서리의 기둥과 위아래 금속판은 반대쪽 유리를 통해 안쪽도 보인다.
function casing(m, f, side, rear, steel, inside, vent) {
  function slab(a, b, y0, y1, face, out) {
    m.slab(f, a, b, y0, y1, -.19, out, face, y1 === height ? 'flru' : 'flrtu');
    m.sheet(f, [[a, y0, -.19], [b, y0, -.19], [b, y1, -.19], [a, y1, -.19]], inside, [0, 0, -1]);
  }
  for (const a of [-w, half]) slab(a, a + w - half, .061, height, steel, .024);
  slab(-half, half, .061, bottom, steel, -.014);
  slab(-half, half, top, height, steel, -.014);
  if (!m.fine) return;
  const louvres = (a, b, y0, y1, n) => {
    m.slab(f, a, b, y0, y1, -.025, .034, vent, 'flrtu');
    for (let j = 0; j < n; j++) {
      const y = y0 + (j + .83) * (y1 - y0) / n;
      m.sheet(f, [[a, y, .033], [b, y, .033], [b, y - .047, .072], [a, y - .047, .072]], inside, [0, .9, .65]);
    }
  };
  if (!rear) for (const y of [.12, top + .55]) {
    const bay = half * 2 / 5;
    for (let i = 0; i < 5; i++) {
      const left = -half + i * bay;
      louvres(left + .035, left + bay - .035, y, y + .409, 6);
    }
    for (const v of [y - .048, y + .414]) m.slab(f, -w, w, v, v + .039, -.029, .078, steel, 'ftu');
  }
  for (const s of [-1, 1]) {
    const edge = s * half;
    for (const x of [edge, (w - .056) * s]) m.slab(f, x - .032, x + .032, .06, height - .012, -.086, .076, steel, 'flr');
    if (side) for (let j = 0; j < 6; j++) {
      const y = bottom + (top - bottom) * j / 6;
      const left = s > 0 ? edge + .052 : -w + .123;
      louvres(left, left + .59, y + .05, y + (top - bottom) / 6 - .04, 10);
    }
  }
}

function glazing(m, f, glass) {
  // 투명한 가운데로는 실제 나무와 반대편 길이 보인다. 유리 색은 네 가장자리의 단면에만 넣는다.
  for (const s of [-1, 1]) {
    const u = s * half, v = s * (half - .102);
    m.sheet(f, [[u, bottom, 0], [v, bottom, 0], [v, top, 0], [u, top, 0]], glass, [0, 0, -1]);
    const a = s < 0 ? bottom : top, b = a - s * .086;
    m.sheet(f, [[-half, a, 0], [half, a, 0], [half, b, 0], [-half, b, 0]], glass, [0, 0, -1]);
  }
  const line = (a, b, r) => m.parts.bar(m.place(m.on(f, ...a)), m.place(m.on(f, ...b)), r, '#738789', { sides: 4, ...metal });
  const row = (top - bottom) / 6;
  if (!m.fine) {
    for (let j = 1; j < 6; j++) {
      const y = bottom + j * row;
      m.leaf(f, [[-half, y - .027, .012], [half, y - .027, .012], [half, y + .027, .012], [-half, y + .027, .012]], frame, metal);
    }
    return;
  }
  for (let i = 1; i < 4; i++) {
    const x = (i - 2) * half / 2;
    line([x, bottom, .01], [x, top, .01], .019);
    for (let j = 1; j < 6; j++) {
      const y = bottom + j * row;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const u = x + a * .088, v = y + b * .088;
        const p = (x, h) => m.on(f, x, h, .048);
        sheet(m, [p(u - .055, v), p(u, v - .055), p(u + .055, v), p(u, v + .055)], '#d5d7d8', metal, [f.nx, 0, f.nz]);
      }
    }
  }
  for (let j = 1; j < 6; j++) {
    const y = bottom + j * row;
    line([-half, y, .019], [half, y, .019], .021);
    // 유리 뒤의 가로 트러스는 안으로 한 번씩 꺾여 다음 고정쇠까지 간다.
    line([-half, y, -.364], [half, y, -.364], .018);
    for (let i = -2; i < 2; i++) {
      const u = i * half / 2, mid = u + half / 4;
      line([u, y, -.016], [mid, y, -.358], .011);
      line([mid, y, -.358], [u + half / 2, y, -.016], .011);
    }
  }
}

export function glassCase(m, cx, cz) {
  const glass = m.finish('glass', '#70928e', .08, .11);
  const steel = m.finish('metal-cassette', '#c3c8cc', .15, .19);
  const inside = m.finish('panel', '#89969d', .17, .31);
  const vent = m.finish('louver', '#3f494c', .28, .22);
  for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const at = r => face(cx + a * r, cz + b * r, a, b);
    casing(m, at(w - .081), a !== 0, b < 0, steel, inside, vent);
    glazing(m, at(w - .081), glass);
    const margin = w - .66;
    m.sheet(at(0), [[-w, height, w], [w, height, w], [margin, height, margin], [-margin, height, margin]], steel, [0, 1, 0]);
  }
  // 유리 지붕을 받치는 쇠 격자 아래에도 각 변에서 들어오는 보가 있다.
  for (const n of [0, 1]) {
    for (let j = -2; j <= 2; j++) {
      const u = j * half / 2;
      const r = .109;
      const a = n ? [cx - w + .22, cx + w - .22, cz + u - r, cz + u + r]
        : [cx + u - r, cx + u + r, cz - w + .22, cz + w - .22];
      m.block(a, 14.172 + n * .241, a, 14.413 + n * .241, inside, 'fblrtu');
    }
  }
  for (let j = -10; j <= 10; j += m.fine ? 1 : 5) {
    const u = j * half / 10, r = j % 5 === 0 ? .074 : .017;
    for (const [nx, nz] of [[0, 1], [1, 0]]) {
      const p = (x, z) => [cx + x * nx + z * nz, height - (nx ? .021 : .01), cz + x * nz + z * nx];
      sheet(m, [p(u - r, -w), p(u + r, -w), p(u + r, w), p(u - r, w)], frame, metal);
    }
  }
}
