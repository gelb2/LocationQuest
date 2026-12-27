// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 수정전. 『궁궐지』의 한 자를 306mm로 삼는다. 앞 툇간의 기둥 사이에도 창과 문이 있다.
import { face } from '../mason.js';
import { building, pane, post, stairs, terrace } from './parts-palace.js';

const south = (z, x = 0) => face(x, z, 0, 1);
const east = (x, z) => face(x, z, 1, 0);

// 박석의 두 방향 줄눈은 높이를 달리한다. 월대 바깥쪽의 긴 돌은 위아래 줄눈을 엇갈리게 둔다.
function joints(m, y) {
  const ink = '#928777', x0 = -8.9, x1 = 7.8, z0 = 8.3, z1 = 16.7;
  for (let i = 1; i < 18; i++) {
    const x = x0 + (x1 - x0) * i / 18;
    m.box(x - .017, x + .017, y, y + .014, z0, z1, m.finish('stone', ink, .32, .51), 't');
  }
  for (let i = 1; i < 11; i++) {
    const z = z0 + (z1 - z0) * i / 11;
    m.box(x0, x1, y, y + .019, z - .014, z + .014, m.finish('stone', ink, .32, .51), 't');
  }
  for (const [f, left, right] of [[south(16.6), -8.8, 7.7], [east(7.7, 0), -16.6, -8.2], [face(-8.8, 0, -1, 0), 8.2, 16.6]]) {
    for (let i = 0; i < 5; i++) {
      const h = i ? y - .2 - (i - 1) * .3 : y;
      const parts = i ? 1.46 : 1.13;
      for (let x = left + (i % 2 ? .724 : 1.067); x < right - .17; x += parts) {
        pane(m, f, x - .016, x + .016, h - (i ? .3 : .2), h, i ? .013 : .113, '#867a70');
      }
    }
  }
}

function fence(m, f, y, span) {
  const paint = '#623024';
  for (const h of [.116, .785]) m.slab(f, -span, span, y + h, y + h + .068, -.04, .04, m.finish('wood', paint, .23, .41), 'fbut');
  const n = Math.round(span * 2 / .282);
  for (let i = 0; i <= n; i++) {
    const [x, , z] = m.on(f, (2 * i / n - 1) * span, y, 0);
    post(m, [x, z], y, y + (i === 0 || i === n ? 1 : .86), i && i < n ? .046 : .073, paint, { sides: 4 });
  }
}

function court(m, y) {
  // 월대 갑석은 기단과 맞닿는 선까지만 깐다.
  terrace(m, [-8.8, 7.7, 8.1, 16.6], -.8, y, { courses: 4, top: false });
  m.poly([[-8.9, y, 8.3], [7.8, y, 8.3], [7.8, y, 16.7], [-8.9, y, 16.7]], m.finish('stone', '#b3ac9e', .3, .4), [0, 1, 0]);
  for (const [u, w] of [[-4.7, 1.1], [0, 1.7], [3.4, 1.1]]) stairs(m, south(16.7, u), -w, w, y, -.33, { curb: u ? 0 : .32, rounded: !u });
  for (const f of [east(7.8, 12.1), face(-8.9, 12.1, -1, 0)]) stairs(m, f, -1.3, 1.3, y, -.2, { curb: 0 });
  if (!m.fine) return;
  joints(m, y);
  fence(m, south(7.32, -11.97), y, 1.01);
  fence(m, east(14.64, -4.835), y, 1);
  // 동쪽 기단 아궁이의 두 짝 문. 문 뒤에 불목을 그대로 둔다.
  const f = east(15.25, -1.49);
  for (const sign of [-1, 1]) {
    const x = sign * .23;
    pane(m, f, x - .222, x + .222, .013, .827, -.023, '#8e4234');
    for (const h of [.165, .656]) pane(m, f, x * 1.7 - .052, x * 1.7 + .052, h, h + .063, -.011, '#411f1b');
  }
}

const widths = [6.5, ...Array(8).fill(9), 6.5].map(v => v * .306);
const depths = [6.5, 9, 9, 13].map(v => v * .306);
export const sujeongjeon = building('sujeongjeon', {
  y: 1.1, rim: [2.245, 2.4625, 2.3625], terrace: { courses: 5, courseHeight: .205, hearths: { e: [.906, .848, [1.49]] } },
  beasts: 6, dragon: .624, pitch: .353, plate: ['修政殿', 2.3, .748, { y: 4.772, w: 1.33, rim: '#5f3829' }],
  paint: { door: '#41725b', paper: '#c5bda5', lattice: '#668774', panel: '#578569' },
  levels: [{
    bays: [widths, depths], bracket: { kind: 'ik', height: .6, out: .45, tiers: 2 },
    h: 3.672, r: .24, square: true, fill: ['dhhhddhhhd', 'dsddddddsd', 'hhhh', 'dssd'], eave: 1.6,
    leaves: [[2, 4, 4, 4, 4], [4, 4]], latticePitch: .113, sill: .21, transom: .574,
  }],
  roof: { X: 16, Z: 8.85, rise: 5.92, ridgeLength: 24.8, gableDepth: 10.9, curl: 1.145, sweep: .43, power: 3.34, sag: .427, eagle: .784, crest: .65, variant: 'open' },
  more: court,
});
