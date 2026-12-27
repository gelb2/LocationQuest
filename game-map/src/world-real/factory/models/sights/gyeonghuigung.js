// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경희궁)
// 경희궁의 전각. 원점은 전각 평면의 가운데이고 y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { PAINT, flat, pane, forecourt, hall, plaque, stairs, terrace } from './parts-palace.js';
import { threeGates } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

// 흥화문 측면 두 칸은 위에 밝은 판을 끼우고 아래에는 짙은 주칠 널을 세웠다.
function sidePanels(m, y) {
  for (const side of [-1, 1]) {
    const f = face(side * 6.55, 0, side, 0);
    for (const u of [-1.68, 1.68]) {
      const a = u - 1.52, b = u + 1.52, mid = y + 1.94;
      pane(m, f, a, b, y, mid, 0, '#813f33');
      pane(m, f, a, b, mid, y + 3.96, 0, '#bb7662');
      if (!m.fine) continue;
      for (const s of [1, -1]) {
        pane(m, f, a, b, y, y + .17, s * .068, PAINT.post);
        pane(m, f, a, b, mid - .114, mid + .114, s * .068, PAINT.post);
        pane(m, f, a + .1, b - .1, mid + .15, y + 3.73, s * .018, '#dfad85');
        pane(m, f, a + .134, b - .134, mid + .184, y + 3.7, s * .03, '#b86d59');
        for (let i = 1; i < 9; i++) {
          const x = a + (b - a) * i / 9;
          pane(m, f, x - .009, x + .009, y + .17, mid - .114, s * .02, '#60332c');
        }
      }
    }
  }
}

// 정면의 현판은 옻빛 바탕에 흰 글씨, 위아래 다섯 송이씩 붉은 꽃과 쪽빛 곁꽃을 둘렀다.
function flowerPlaque(m, y) {
  const f = south(3.36), w = 1.18, tilt = .14;
  plaque(m, f, 0, y, w, 2.08, .69, '興化門', { thick: .126, ink: '#f7e5c2', board: '#302723', rim: '#446850', frame: .129, tilt });
  if (!m.fine) return;
  const on = (x, h, d) => m.on(f, x, y + h, w + (h / .69 + .5) * tilt + d);
  const bloom = (x, h, blue = false) => {
    const size = blue ? .048 : .059, count = blue ? 4 : 6;
    for (let j = 0; j < count; j++) {
      const angle = (j + .5) * Math.PI * 2 / count;
      const p = (r, v, d) => on(x + size * (r * Math.cos(angle) - v * Math.sin(angle)), h + size * (r * Math.sin(angle) + v * Math.cos(angle)), d);
      flat(m, [p(.13, 0, .014), p(.72, -.5, .014), p(1, 0, .014), p(.72, .5, .014)], '#e6bf75');
      flat(m, [p(.18, 0, .021), p(.69, -.29, .021), p(.92, 0, .021), p(.69, .29, .021)], blue ? '#375393' : '#d8573f');
    }
  };
  for (const d of [1, -1]) {
    const h = d * .407;
    for (let i = -4; i < 4; i++) {
      const x = i * .264, leaf = (a, b) => on(x + a * .264, h + d * b, .008);
      flat(m, [leaf(0, 0), leaf(.47, -.04), leaf(.79, -.028), leaf(.56, -.013)], '#8fc997');
      flat(m, [leaf(1, 0), leaf(.52, .046), leaf(.22, .03), leaf(.43, .014)], '#8fc997');
    }
    for (const x of [-1, -.54, 0, .54, 1]) bloom(x, h);
    for (const x of [-.27, .27]) bloom(x, h, true);
    bloom(d * 1.102, 0);
    for (const v of [-.238, .238]) bloom(d * 1.102, v, true);
  }
}

// 창방의 머리초 사이를 두 줄의 청록색 격자와 꽃심으로 채운다.
function lintelBands(m, y) {
  for (const f of [south(3.36), north(-3.36)]) for (const x of [-4.375, 0, 4.375]) {
    for (const d of [-1, 1]) {
      const a = x + d * 1.24, b = x + d * 1.34;
      pane(m, f, a, b, y - .411, y, .228, '#ce9154');
      pane(m, f, a + d * .021, b - d * .02, y - .389, y - .02, .239, '#803728');
    }
    for (let i = -5; i <= 5; i++) for (const h of [-.117, -.307]) {
      const u = x + i * .211;
      for (const [s, dist, tone] of [[.106, .24, '#446482'], [.081, .251, '#8aa98d'], [.041, .262, '#b94c31']]) {
        flat(m, [m.on(f, u - s, y + h, dist), m.on(f, u, y + h - s * .91, dist), m.on(f, u + s, y + h, dist), m.on(f, u, y + h + s * .91, dist)], tone);
      }
    }
  }
}

/** 흥화문: 단층 우진각지붕, 정면 3칸 측면 2칸, 다포. */
export function heunghwamun(lib, place) {
  const m = new Mason(lib, place), y = 1.03;
  terrace(m, [-8.4, 8.4, -5, 5], -1.52, y, { courses: 3 });
  stairs(m, south(5.1), -8.5, 8.5, y, .46, { count: 3, tread: .4, curb: 0, foot: 1.98 });
  stairs(m, north(-5.1), -8.5, 8.5, y, .84, { count: 1, tread: .4, curb: 0, foot: 2.36 });
  forecourt(m, south(6.3), .46, 8.5, 3.6, .09, -1.27);
  forecourt(m, north(-5.5), .84, 8.5, 3.15, -.53, .84);
  if (m.fine) {
    const stone = m.finish('stone', '#d8d1c1', .33, .47);
    for (const f of [south(4.105), north(-4.105)]) for (const x of [-6.55, -2.2, 2.2, 6.55]) m.slab(f, x - .265, x + .265, y, y + .438, -.255, .255, stone, 'fblrt');
  }
  hall(m, { y, beasts: 7, pitch: .382, paint: { arm2: '#386f57', tongue: '#327960', beam: '#36685f', rafter: '#487760', dot: '#dfb074' }, levels: [{ bays: [[4.35, 4.4, 4.35], [3.36, 3.36]], exposed: true, coffer: 'bays', h: 4.39, r: .28, lintelH: .56, fill: ['o', 'o', 'o', 'o'], eave: 2.68, drop: .546, bracket: { height: 1.1, out: .95, tiers: 2, bands: 'flower', spine: true, between: [[2, 2], [1, 1]] } }], roof: { X: 9.76, Z: 6.12, rise: 4.165, ridgeLength: 7.46, curl: 1.503, sweep: .38, eagle: .94, crest: .664 } });
  sidePanels(m, y);
  if (m.fine) lintelBands(m, y + 4.32);
  threeGates(m, y, { half: 6.55, centre: 2.2, r: .28, top: 5.35, height: 3.3, overhead: 3.95, open: 1.535 });
  // 어칸 인방 위 판의 아래는 직선, 위는 낮은 활 모양이다. 뒷면까지 바람이 통한다.
  const low = y + 3.66, high = y + 3.95, w = 1.96;
  const arches = [-1.22, 0, 1.22].map(x => [[-.494, .032], [.494, .032], [.494, .109], [.27, .194],
    [.115, .198], [0, .244], [-.115, .198], [-.27, .194], [-.494, .109]].map(([u, v]) => [x + u, low + v]));
  if (m.fine) m.plate(south(0), [[-w, low], [w, low], [w, high], [-w, high]], arches, .045, m.finish('wood', '#873931', .3, .4), { depth: .092, back: true });
  else {
    for (const u of [-1.81, -.61, .61, 1.81]) pane(m, south(0), u - .115, u + .115, low, high, .014, PAINT.post);
    pane(m, south(0), -w, w, high, high + .18, .015, PAINT.beam);
  }
  flowerPlaque(m, y + 4.65);
  return m.build('heunghwamun');
}
