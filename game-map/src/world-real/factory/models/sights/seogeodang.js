// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 석어당. 두 층의 기둥을 맞추고, 양성을 바르지 않은 마루와 흰 회벽 사이에 나뭇결 색을 남긴다.
import { Mason, face } from '../mason.js';
import { beam, doors, hall, pane, PLAIN, plaque, range, stairs, terrace } from './parts-palace.js';

const y = .924, depth = 4.242, pen = '#634935';
const paint = {
  ...PLAIN, post: pen, board: '#805f45', railHeight: .728, sillPanel: '#a78966',
  door: '#806347', lattice: '#74583d', panel: '#82654b', paper: '#c7bda8',
};

function platform(m) {
  terrace(m, [-11.778, 11.778, -5.772, 5.515], -.618, y, { cap: .213, courses: 3, courseHeight: .259, floor: '#a5947d' });
  const f = face(0, 5.615, 0, 1);
  for (const s of [1, -1]) {
    stairs(m, f, s * 1.35 - 1.013, s * 1.35 + 1.013, y, s < 0 ? -.179 : -.252, { count: 5, tread: .338, curb: .157 });
  }
}

// 대청 앞은 바깥 기둥 두 칸을 열어 둔다. 서쪽과 동쪽 끝에서는 퇴가 안방과 만난다.
function front(m) {
  const wood = m.finish('wood', '#886848', .31, .29);
  m.box(-2.7, 2.7, y + .018, y + .254, 2.34, 4.4, wood, 'flrt');
  for (const s of [-1, 1]) {
    const f = face(2.7 * s, 3.353, -s, 0);
    beam(m, f, -.895, .895, y, y + 2.81, -.033, .033, pen, 'fb');
    doors(m, f, -.818, .818, y + .275, y + 2.62, .048, paint, { leaves: 2, sill: .231 });
    if (m.fine) pane(m, f, -.818, .818, y + .275, y + 2.62, -.051, paint.paper);
  }
  if (!m.fine) return;
  for (let i = -8; i < 9; i++) m.box(i * .3 - .01, i * .3 + .01, y + .223, y + .261, 2.45, 4.333, wood, 't', { shade: .54 });
}

// 가퇴의 격자살은 가로세로가 같은 간격이다. 본채 띠살처럼 높이를 나누지 않는다.
function extension(m) {
  const d = .94, half = 2.744, f = face(0, -depth - d, 0, -1);
  const foot = y + .29, rail = y + 1.026, high = y + 2.813;
  beam(m, f, -half, half, y, foot, -d, .075, pen, 'flr');
  beam(m, f, -half, half, high, high + .344, -d, .045, paint.beam, 'flrt');
  for (const s of [1, -1]) {
    const end = face(s * half, -depth - d / 2, s, 0);
    doors(m, end, -d / 2, d / 2, foot, high, 0, paint, { leaves: 1, sill: .32 });
  }
  pane(m, f, -half, half, foot, rail, 0, paint.panel);
  pane(m, f, -half, half, rail, high, 0, paint.paper);
  beam(m, f, -half, half, rail - .118, rail, -.123, .086, pen, 'ft');
  for (let i = -2; i <= 2; i++) {
    const u = i * half * .5;
    beam(m, f, u - .072, u + .072, foot, high, -.073, .078, pen, 'flr');
  }
  if (!m.fine) return;
  for (let j = 1; j < 32; j++) {
    if (j % 8 === 0) continue;
    const u = half * (j / 16 - 1);
    pane(m, f, u - .019, u + .019, rail, high, .034, paint.lattice);
  }
  for (let j = 1; j < 10; j++) {
    const h = rail + (high - rail) * j / 10;
    pane(m, f, -half, half, h - .019, h + .019, .041, paint.lattice);
  }
}

export function seogeodang(lib, place) {
  const m = new Mason(lib, place);
  platform(m);
  const bays = range(6, () => 2.7);
  const ground = {
    bays: [[2.6, ...bays, 2.6], [1.748, 4.988, 1.748]], square: true, r: .137, h: 3.147,
    fill: ['hdhoohdh', 'hdhoohdh', 'hdh', 'hdh'], transom: .345, latticePitch: .14, leaves: 4, lintelH: .304,
    bracket: { kind: 'ik', height: .446, out: .313, tiers: 1 }, decor: false, plate: .18, drop: .313,
    roof: { X: 12.52, Z: 6.181, run: 3.796, hip: 1.184, rise: 1.668, curl: .755, sweep: .274, crest: .421, thick: .252 },
  };
  const upper = {
    bays: [bays, [4.988]], r: .137, square: true, h: 2.316, plate: .168, lintelH: .268, decor: false, drop: .299,
    bracket: { kind: 'round', height: .312, out: .238 }, fill: ['d', 'd', 'd', 'd'], leaves: [[4, 4, 4], [6]],
    solid: true, latticePitch: .129, sill: .115,
  };
  hall(m, {
    y, pitch: .399, paint, white: false, levels: [ground, upper], porch: [['s', 3, 5, 1.748, 'd']],
    roof: { X: 10.04, Z: 4.302, rise: 2.631, ridgeLength: 16.81, gableDepth: 5.01, over: .318,
      curl: .773, sweep: .285, crest: .487, crestWide: .382, thick: .257 },
  });
  front(m);
  extension(m);
  const sign = { ink: '#f6dfad', rim: '#66462f', board: '#282323', thick: .093 };
  plaque(m, face(0, depth, 0, 1), 0, y + 2.942, .982, 1.942, .84, '昔御堂', sign);
  plaque(m, face(0, 2.494, 0, 1), 0, ground.top + 1.954, .831, 1.756, .773, '昔御堂', sign);
  return m.build('seogeodang');
}
