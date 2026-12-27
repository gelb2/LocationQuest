// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 덕홍전. 함녕전, 귀빈실 쪽 복도는 없어졌지만 서로 어긋난 두 문이 남아 있다.
import { Mason, face } from '../mason.js';
import { beam, doors, hall, PAINT, pane, plaque, sillWindow, stairs, terrace } from './parts-palace.js';

const y = 1.052, X = 5.515, Z = 5.528;
const paint = {
  ...PAINT, glass: true, paper: '#535650', lattice: '#718575', door: '#607061', panel: '#5b675d',
  railHeight: .91, sillPanel: '#7f8369',
};

function podium(m) {
  terrace(m, [-6.856, 6.856, -6.82, 6.82], -.795, y, { cap: .205, courses: 3, courseHeight: .276, floor: '#817c74' });
  const landing = .795;
  terrace(m, [-2.864, 2.864, 7.02, 9.046], -.607, landing, { cap: .173, courses: 2, courseHeight: .319, floor: '#b1aa9a' });
  // 앞 대의 양옆은 소맷돌 없이 내려가며 뒤의 좁은 계단은 북서쪽으로 치우쳐 있다.
  stairs(m, face(0, 9.146, 0, 1), -1.997, 1.997, landing, -.334, { count: 5, tread: .342, curb: .238 });
  for (const d of [1, -1]) stairs(m, face(2.964 * d, 8.083, d, 0), -1.055, 1.055, landing, d < 0 ? -.109 : -.388, { count: d < 0 ? 4 : 5, tread: .326, curb: 0 });
  stairs(m, face(0, -6.92, 0, -1), 3.345, 5.684, y, .204, { count: 3, tread: .35, curb: 0 });
}

// 당판문 두 짝을 구분한다. 앞문에는 격자 유리를 끼우고 옆문에는 나무판을 댄다.
function entry(m, f, width, front) {
  const a = width / 2 - .108, b = front ? .958 : .842, top = y + 3.533, h = top - .683;
  const panel = '#724733', frame = '#593b2d', edge = '#967258';
  beam(m, f, -a, a, y, y + .124, -.109, .082, paint.post, 'ft');
  beam(m, f, -a, a, top - .139, top, -.081, .104, paint.beam, 'fu');
  doors(m, f, -a, a, h, top - .14, 0, paint, { style: 'diagonal', leaves: 2, sill: 0 });
  beam(m, f, -a, a, h - .127, h, -.056, .152, frame, 'fu');
  // 여밈대를 두 문짝 사이로 조금 물린다.
  pane(m, f, -.046, .046, y + .106, h - .127, .046, '#312521');
  for (const d of [-1, 1]) {
    const [l, r] = d < 0 ? [-a, -b] : [b, a];
    if (front) sillWindow(m, f, l, r, y, y + .124, h - .127, 0, paint, { latticePitch: .144 }, 1);
    else m.slab(f, l, r, y + .124, h - .127, -.088, -.023, m.finish('hanok', '#d0c9b6', .36, .42), 'flr');
    beam(m, f, d * b - .087, d * b + .087, y, h, -.099, .129, frame, 'flr');
    const u = d * b * .5;
    // 한가운데의 얕은 홈과 그 안쪽 널판, 주위의 선을 구별한다.
    beam(m, f, u - b * .488, u + b * .488, y + .106, h - .127, -.054, .065, frame, 'flr');
    if (!m.fine) continue;
    for (const [low, high] of [[.246, .762], [.905, 1.936], [2.068, 2.474]]) {
      const w = b * .342;
      pane(m, f, u - w, u + w, y + low, y + high, .081, edge);
      if (front && low === .905) {
        pane(m, f, u - w + .025, u + w - .025, y + low + .029, y + high - .029, .096, '#424a46', { rough: .19, metal: .28, upper: '#96a9b1' });
        for (const side of [-.114, .114]) {
          pane(m, f, u + side - .025, u + side + .025, y + low, y + high, .125, edge);
          pane(m, f, u - w, u + w, y + 1.438 + side - .026, y + 1.438 + side + .026, .135, edge);
        }
      } else pane(m, f, u - w + .028, u + w - .028, y + low + .033, y + high - .033, .095, panel);
    }
    const knob = d * .078;
    beam(m, f, knob - .032, knob + .032, y + .98, y + 1.235, .065, .128, '#af8748', 'flrt');
  }
}

export function deokhongjeon(lib, place) {
  const m = new Mason(lib, place);
  podium(m);
  hall(m, {
    y, pitch: .405, paint, beasts: 5, dragon: .646,
    levels: [{
      bays: [[3.385, 4.26, 3.385], [2.228, 3.30, 3.30, 2.228]], r: .152, h: 3.94, square: true,
      fill: ['hoh', 'hhh', 'hhoh', 'hhoh'], leaves: [[4, 4], [2, 4]], transom: .533, latticePitch: .142,
      lintelH: .407, eave: 1.735, drop: .432, bracket: { kind: 'ik', height: .789, out: .649, tiers: 2 },
    }],
    roof: { X: 8.58, Z: 7.95, rise: 4.037, ridgeLength: 10.92, gableDepth: 10.1, curl: 1.018, sweep: .354, crest: .581, eagle: .807 },
  });
  entry(m, face(0, Z, 0, 1), 4.26, true);
  for (const d of [-1, 1]) entry(m, face(d * X, -d * 1.65, d, 0), 3.30, false);
  plaque(m, face(0, Z, 0, 1), 0, y + 3.924, 1.275, 2.54, 1.062, '德弘殿', { ink: '#e4b75d', board: '#27231e', rim: '#7f4a32' });
  return m.build('deokhongjeon');
}
