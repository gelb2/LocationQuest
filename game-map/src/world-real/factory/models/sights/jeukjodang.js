// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 즉조당은 왼쪽부터 누마루, 온돌방 두 칸, 대청 세 칸, 동쪽 온돌방으로 나뉜다.
import { Mason, face } from '../mason.js';
import { beam, doors, flat, hall, PAINT, pane, plaque, post, railing, range, stairs, terrace } from './parts-palace.js';
import { ridge, roundRafter, skin } from './roof-palace.js';

const y = .652, depth = 4.02, floor = 1.151, bay = 2.52;
const paint = { ...PAINT, door: '#64766a', lattice: '#718170', paper: '#b9b6a1', panel: '#535f55', sillPanel: '#747857' };

function base(m) {
  terrace(m, [-9.46, 9.89, -5.516, 5.541], -.658, y, { cap: .185, courses: 2, courseHeight: .312, floor: '#827d76' });
  for (const k of [0, 1, 2]) {
    const u = bay * k;
    stairs(m, face(0, 5.641, 0, 1), u - 1.008, u + 1.008, y, -.332 - .033 * k, { count: 4, tread: .34, curb: .126 });
  }
  stairs(m, face(bay, -5.616, 0, -1), -.559, .559, y, .194, { count: 2, tread: .361, curb: 0 });
  stairs(m, face(-9.56, 0, -1, 0), -4.887, 4.887, y, -.27, { count: 4, tread: .275, curb: 0 });
}

// 복도 두 칸. 바닥과 지붕은 즉조당에서 한 번만 만들고 준명당 동쪽 기둥에서 끝낸다.
function passage(m) {
  const a = -14.001, b = -8.82, centre = (a + b) / 2, half = (b - a) / 2;
  const z = 1.606, edge = 2.361, low = 3.952, height = 1.312;
  const stone = m.finish('stone', '#b2ada1', .26, .38), tile = m.finish('roof-tile', '#5d6160', .31, .394);
  m.box(a, b, floor - .241, floor, -z, z, m.finish('wood', '#8c694d', .24, .36), 'fbtu');
  for (const d of [1, -1]) {
    const f = face(centre, z * d, 0, d);
    for (const x of [a + .163, centre, b - .163]) {
      m.box(x - .178, x + .178, -.478, floor - .241, z * d - .218, z * d + .215, stone, 'fblr');
      post(m, [x, z * d], floor, low, .131, paint.post, { sides: 4 });
    }
    beam(m, f, -half, half, low - .321, low, -.106, .134, paint.beam, 'fulr');
    railing(m, f, -half + .131, half - .131, floor, .022, paint, { h: .752, pitch: .467, floor: .163 });
    const rows = m.fine ? [0, .25, .5, .75, 1] : [0, 1];
    skin(m, rows.map(t => [a, b].map(x => [x, low + height * t * (.61 + .39 * t), edge * d * (1 - t), x, t])), tile);
    const ends = face(centre, edge * d, 0, d);
    pane(m, ends, -half, half, low - .184, low, 0, paint.eave);
    flat(m, [[a, low - .184, edge * d], [b, low - .184, edge * d], [b, low + height - .276, 0], [a, low + height - .276, 0]], paint.soffit);
    if (m.fine) for (let j = 0; j < 15; j++) {
      const u = half * ((j + .5) * 2 / 15 - 1);
      roundRafter(m, ends, [u, low + height - .17, -edge], [u, low - .184, 0], .076, paint, true);
    }
  }
  ridge(m, [[a, low + height, 0], [b, low + height, 0]], .322, .31, m.finish('stucco', '#6d6c67', .39, .5));
}

// 뒤쪽 온돌방 밖으로 가퇴를 내고 사이에는 쪽마루를 놓는다. 댓돌 위로 드나들 자리를 비운다.
function back(m) {
  const z = -depth - .917;
  const rear = face(0, z, 0, -1), h = y + .272, top = y + 2.826;
  for (const x of [-bay, bay * 3]) {
    const f = face(x, z, 0, -1);
    beam(m, f, -1.263, 1.263, y, h, -.924, .036, paint.post, 'flr');
    beam(m, f, -1.272, 1.272, top, top + .287, -.938, .071, paint.beam, 'flrt');
    for (const d of [-1, 1]) {
      const end = face(x + d * 1.26, z + .46, d, 0);
      beam(m, end, -.458, .469, h, top, -.056, .046, paint.post, 'flr');
      pane(m, end, -.39, .383, h + .172, top - .192, .076, '#d2ccbb');
    }
    doors(m, f, -1.21, 1.21, h, top, 0, paint, { leaves: 4, sill: .228, latticePitch: .139, transom: .33 });
  }
  m.box(-1.26, 6.3, h - .155, h, z - .038, -depth, m.finish('wood', '#876750', .21, .4), 'btulr');
  for (const d of [-1, 1]) {
    const c = -bay + 2.15 * d;
    beam(m, rear, c - 1.57, c + 1.57, h - .188, h, -.177, .061, paint.board, 'fu');
    beam(m, rear, c - 1.577, c + 1.577, h + .557, h + .637, -.043, .082, paint.post, 'ftu');
    for (let i = 0; i < 10; i++) {
      const u = c - 1.53 + .34 * i;
      beam(m, rear, u - .029, u + .029, h, h + .557, -.018, .048, paint.post, 'flr');
      if (!m.fine || !i) continue;
      for (const t of [.091, .365]) {
        pane(m, rear, u - .312, u - .026, h + t, h + t + .041, .019, paint.post);
        pane(m, rear, u - .195, u - .145, h + t - .082, h + t + .118, .033, paint.post);
      }
    }
  }
}

function porch(m) {
  const plank = m.finish('wood', '#8e694a', .28, .33);
  m.box(-1.26, 6.3, y + .029, y + .222, 1.9, 4.27, plank, 'flrt');
  for (const s of [-1, 1]) {
    const f = face(bay + s * 3.78, 2.992, -s, 0);
    beam(m, f, -1.032, 1.032, y, y + 2.911, -.048, .045, paint.post, 'flr');
    doors(m, f, -.934, .934, y + .231, y + 2.804, .06, paint, { leaves: 2, sill: .263 });
  }
  m.box(-8.82, -6.3, floor - .253, floor, depth - .048, 4.969, plank, 'flrtu');
  const f = face(-7.56, 4.966, 0, 1);
  railing(m, f, -1.272, 1.272, floor, .019, paint, { h: .714, pitch: .413, floor: .175 });
  for (const x of [-8.753, -6.367]) beam(m, f, x + 7.48, x + 7.64, y, floor - .253, -.193, -.056, paint.post, 'flr');
}

export function jeukjodang(lib, place) {
  const m = new Mason(lib, place);
  base(m);
  hall(m, {
    y, pitch: .45, white: false, dragon: .586, paint, porch: [['s', 3, 6, 2.045, 'd']],
    levels: [{
      bays: [range(7, () => bay), [2.045, 3.95, 2.045]], h: 3.265, square: true, r: .151,
      fill: ['hhhoooh', 'odddohh', 'hdh', 'hdh'], leaves: 4, latticePitch: .136, sill: .219, transom: .371,
      eave: 1.605, drop: .327, lintelH: .347, bracket: { kind: 'ik', height: .458, out: .377, tiers: 1 },
    }],
    roof: { X: 10.602, Z: 5.676, rise: 3.343, ridgeLength: 16.246, gableDepth: 5.305, curl: .816, sweep: .298, crest: .517, crestWide: .382 },
  });
  passage(m);
  back(m);
  porch(m);
  plaque(m, face(0, depth, 0, 1), bay, y + 3.028, 1.021, 2.081, .876, '卽阼堂', { ink: '#e4b75d', rim: '#713931', board: '#2b221e', thick: .097 });
  return m.build('jeukjodang');
}
