// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 함녕전의 동서 아홉 칸과 서북쪽으로 이어진 뒤채. 본채 기둥 줄의 가운데가 원점이다.
import { Mason, face } from '../mason.js';
import { beam, hall, nested, PAINT, plaque, railing, range, stairs, terrace } from './parts-palace.js';

const y = .665, half = 13.77, depth = 5.325, west = -10.71;
const south = z => face(0, z, 0, 1);
const paint = { ...PAINT, door: '#63786c', lattice: '#708678', panel: '#53645a', paper: '#c7c4b1', sillPanel: '#7a826a' };

// 기단 위 판석끼리만 만나게 한다. 서북쪽 모서리에서 두 기단을 포개지 않는다.
function platform(m) {
  const base = { courses: 3, cap: .184, courseHeight: .256, color: '#b5afa5', floor: '#a29c90' };
  terrace(m, [-14.93, 14.93, -6.15, 6.72], -1.42, y, {
    ...base, hearths: { s: [.49, .44, [-7.62, 7.62]], n: [.49, .36, [-7.62, 5.98]] },
  });
  terrace(m, [-14.91, -6.57, -14.23, -6.35], -.54, y, base);
  const front = south(6.82);
  stairs(m, front, -1.97, 1.97, y, -.616, { count: 5, tread: .37, curb: .24, foot: .16 });
  stairs(m, front, -10.25, -8.11, y, -.265, { count: 4, tread: .326, curb: .18 });
  stairs(m, front, 7.99, 10.37, y, -.99, { count: 7, tread: .306, curb: .18 });
  const rear = face(0, -6.25, 0, -1);
  stairs(m, rear, -1.36, 1.36, y, -.241, { count: 4, tread: .326, curb: .18 });
  stairs(m, rear, -10.1, -8.26, y, -.607, { count: 5, tread: .317, curb: .18 });
  stairs(m, face(-6.47, -10.58, 1, 0), -.97, .97, y, .021, { count: 4, tread: .303, curb: .164 });
}

// 정면 가운데 세 칸의 대청 앞 툇마루. 기둥 안쪽으로 물린 창호와 양 끝의 문선을 잇는다.
function porch(m) {
  const plank = m.finish('wood', '#8c684c', .28, .32);
  m.box(-4.59, 4.59, y + .021, y + .244, 3.465, 5.514, plank, 'flrt');
  if (!m.fine) return;
  for (let i = 1; i < 27; i++) {
    const u = -4.59 + .34 * i;
    m.box(u - .01, u + .01, y + .22, y + .251, 3.51, 5.47, plank, 't', { shade: .56 });
  }
  for (const sign of [-1, 1]) {
    const f = face(sign * 4.59, 4.415, sign, 0);
    beam(m, f, -.913, .913, y, y + 2.975, -.087, .087, paint.lattice, 'fb');
    beam(m, f, -.822, .822, y + .358, y + 2.82, -.104, .104, paint.paper, 'fb');
  }
}

// 누마루 바깥에 넓이 3척 2촌 5분의 쪽마루를 놓고 손스침 아래에 계자각을 댄다.
function gallery(m, sign) {
  const f = face(sign * half, 0, sign, 0), a = 5.025;
  const floor = m.finish('wood', '#946e4e', .29, .24), h = y + .51;
  m.slab(f, -a, a, h - .19, h, -.039, .985, floor, 'tulr');
  railing(m, f, -a, a, h, .925, paint, { h: .615, pitch: .477, floor: .229 });
  if (m.fine) for (const z of [-4.85, -3.5, 0, 3.5, 4.85]) {
    beam(m, f, z - .066, z + .066, y, h - .19, .672, .824, paint.post, 'flr');
  }
}

export function hamnyeongjeon(lib, place) {
  const m = new Mason(lib, place);
  platform(m);
  const level = {
    h: 3.33, square: true, r: .192, leaves: 4, transom: .444, sill: .2, latticePitch: .152,
    lintelH: .35, eave: 1.76, drop: .331, bracket: { kind: 'ik', height: .526, out: .422, tiers: 1 },
  };
  const body = { y, paint, pitch: .53, beasts: 5, dragon: .61 };
  hall(m, {
    ...body, porch: [['s', 3, 6, 1.82, 'd']],
    levels: [{ ...level, bays: [range(9, () => 3.06), [1.82, 3.505, 3.505, 1.82]], fill: ['hdhooohdh', 'hdhddhhoo', 'hdhh', 'hhdh'] }],
    roof: { X: 15.58, Z: 7.24, rise: 4.364, ridgeLength: 26.18, gableDepth: 9.84, curl: .916, sweep: .287, crest: .632, eagle: .775 },
  });
  porch(m);
  for (const d of [-1, 1]) gallery(m, d);
  // 뒤채의 낮은 용마루가 본채 뒤 물매에 파묻힌다. 만나는 쪽은 박공과 추녀를 만들지 않는다.
  hall(nested(m, west, 0, -9.385, -Math.PI / 2), {
    ...body, pitch: .51, beasts: 3,
    levels: [{ ...level, bays: [[2.01, 2.01, 2.01, 2.01], [3.06, 3.06]], h: 3.046, r: .168, leaves: 2, fill: ['hdhh', 'hhdh', 'oo', 'hh'] }],
    roof: { X: 5.335, Z: 4.927, rise: 3.394, ridgeLength: 4.57, gableDepth: 5.81, curl: .722, sweep: .286,
      eagle: .62, crest: .485, join: { sign: 1, axis: 9.385, run: 7.24 } },
  });
  plaque(m, south(depth), 0, y + 3.182, 1.023, 2.393, .921, '咸寧殿', { ink: '#e4b75d', board: '#241f1b', rim: '#764232', thick: .103 });
  return m.build('hamnyeongjeon');
}
