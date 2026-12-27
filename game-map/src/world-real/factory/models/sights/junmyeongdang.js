// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 준명당. 동북쪽 온돌방 네 칸이 뒤로 뻗는다. 동쪽 누마루에서 즉조당 쪽 복도와 만난다.
import { Mason, face } from '../mason.js';
import { beam, hall, nested, PAINT, pane, plaque, railing, range, stairs, terrace } from './parts-palace.js';

const y = .738, depth = 4.245, east = 8.31, floor = 1.151;
const paint = { ...PAINT, door: '#637769', paper: '#b9b49e', lattice: '#677967', panel: '#505e55', sillPanel: '#676e58' };

function base(m) {
  const opts = { cap: .182, courses: 2, courseHeight: .29, floor: '#8b8175' };
  terrace(m, [-9.986, 9.212, -5.496, 5.727], -.574, y, opts);
  terrace(m, [1.974, 9.201, -10.202, -5.696], -.153, y, opts);
  stairs(m, face(0, 5.827, 0, 1), -5.59, .05, y, -.312, { count: 4, tread: .349, curb: .165 });
  stairs(m, face(9.312, 0, 1, 0), -4.877, 4.848, y, -.271, { count: 4, tread: .281, curb: 0 });
}

// 온돌방과 가퇴에는 井자살을 쓴다. 가로세로 두 줄씩 묶고 창 아래에는 머름을 놓는다.
function grid(m, f, width, leaves) {
  const a = width / 2 - .092, bottom = y + .786, top = y + 2.865;
  beam(m, f, -a, a, y, bottom, -.078, .035, paint.post, 'ft');
  pane(m, f, -a, a, bottom, top, -.014, paint.paper);
  beam(m, f, -a, a, top, top + .146, -.074, .062, paint.beam, 'fu');
  if (!m.fine) return;
  const pitch = 2 * a / leaves;
  for (let i = 0; i < leaves; i++) {
    const u = -a + pitch * (i + .5), delta = pitch * .338;
    pane(m, f, u - delta, u + delta, y + .17, bottom - .175, .053, '#5d362f');
    pane(m, f, u - delta + .021, u + delta - .021, y + .193, bottom - .199, .069, paint.sillPanel);
    for (const d of [-1, 1]) {
      const v = u + d * pitch / 6;
      pane(m, f, v - .017, v + .017, bottom, top, .022, paint.lattice);
    }
  }
  for (let j = 0; j < 3; j++) for (const d of [-.106, .106]) {
    const h = bottom + (top - bottom) * (j + .5) / 3 + d;
    pane(m, f, -a, a, h - .017, h + .017, .031, paint.lattice);
  }
  for (let i = 0; i <= leaves; i++) {
    const u = -a + pitch * i;
    beam(m, f, u - .056, u + .056, bottom, top, -.047, .069, paint.door, 'flr');
  }
  for (const h of [bottom, top - .088]) pane(m, f, -a, a, h, h + .088, .081, paint.door);
}

// 서쪽과 북쪽으로 내민 두 곳은 기둥 줄에서 창까지 짧은 판벽을 돌린다.
function extension(m, f, width, out) {
  const a = width * .5;
  const [x, , z] = m.on(f, 0, 0, out);
  const front = face(x, z, f.nx, f.nz);
  beam(m, front, -a, a, y, y + 2.974, -out - .022, -.098, paint.board, f.nz < 0 ? 'tr' : 'tlr');
  // 뒤채 벽에 닿는 북쪽 가퇴 끝에는 판벽이 없다. 문선 안까지 살대를 물린다.
  grid(m, front, width - .066, 4);
  for (const s of [1, -1]) beam(m, front, s * a - .1, s * a + .1, y, y + 2.994, -.117, .12, paint.post, 'flr');
}

function balcony(m) {
  const wood = m.finish('wood', '#8c694d', .24, .36);
  // 지도 좌표를 밀리미터로 반올림하면서 복도 바닥이 덮은 0.8mm를 뺀다.
  m.box(5.54, east - .0008, floor - .205, floor, -1.566, 5.052, wood, 'fbtul');
  const f = face(6.925, 5.052, 0, 1);
  railing(m, f, -1.393, 1.393, floor, .019, paint, { h: .717, pitch: .391, floor: .158 });
  for (const u of [-1.248, 0, 1.248]) beam(m, f, u - .066, u + .066, y, floor - .205, -.231, -.085, paint.post, 'flr');
}

export function junmyeongdang(lib, place) {
  const m = new Mason(lib, place);
  base(m);
  const level = {
    h: 3.345, square: true, r: .156, leaves: 4, lintelH: .331, transom: .409, sill: .221,
    eave: 1.673, drop: .336, latticePitch: .135, bracket: { kind: 'ik', height: .49, out: .403, tiers: 1 },
  };
  const body = { paint, y, pitch: .443, white: false, dragon: .592 };
  hall(m, {
    ...body,
    levels: [{
      ...level, bays: [range(6, () => 2.77), [1.805, 2.44, 2.44, 1.805]],
      fill: ['oddooh', 'oooddh', 'hdhh', 'hooh'],
    }],
    roof: { X: 10.559, Z: 6.027, rise: 3.362, ridgeLength: 16.35, gableDepth: 5.89, curl: .821, sweep: .326, crest: .517, crestWide: .389 },
  });
  for (const x of [-6.925, 1.385, 4.155]) grid(m, face(x, depth, 0, 1), 2.77, 4);
  // 본채와 물린 쪽은 박공과 추녀를 생략한다. 북쪽 벽에는 두 칸의 창을 둔다.
  hall(nested(m, 5.54, 0, -6.53, -Math.PI / 2), {
    ...body,
    levels: [{ ...level, bays: [[2.274, 2.274], [2.77, 2.77]], h: 3.067, leaves: 2, fill: ['hd', 'hh', 'oo', 'hh'] }],
    roof: { X: 3.951, Z: 4.61, rise: 2.932, ridgeLength: 4.398, gableDepth: 4.938, curl: .623, sweep: .278,
      join: { sign: 1, axis: 6.53, run: 6.027 }, crest: .461, crestWide: .354 },
  });
  extension(m, face(-east, 0, -1, 0), 4.88, .919);
  extension(m, face(1.385, -depth, 0, -1), 2.77, .861);
  balcony(m);
  plaque(m, face(0, depth, 0, 1), -2.77, y + 3.109, 1.049, 2.083, .848, '浚眀堂', { ink: '#e4b75d', rim: '#713931', board: '#28221c', thick: .097 });
  return m.build('junmyeongdang');
}
