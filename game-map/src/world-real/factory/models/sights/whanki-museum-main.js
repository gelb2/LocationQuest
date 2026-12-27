// 정본: [환기미술관 본관](../../../../../../design/landmarks/MODERN-CANON.md#환기미술관-본관)
import { Mason, face, front } from '../mason.js';
import { cover, edges, stairs, walls } from './parts-modern.js';
import { court } from './whanki-court-modern.js';
import { entry } from './whanki-entry-modern.js';
import { galleries } from './whanki-vault-modern.js';

// 전시실 둘과 중정, 남쪽으로 비스듬히 꺾인 현관이 이어지는 부분이다.
const lobby = [[10.07, -.035], [13.945, 2.201], [26.751, -.518], [26.751, -4.23], [14.092, -4.23], [14.092, -.035]];

function retainingWall(m, s) {
  const f = face(0, 0, -1, 0);
  stairs(m, f, .102, 1.917, 2.122, 7.218, -13.924, s.paving, { n: 30, tread: .403, bottom: -4.314 });
  m.slab(f, -.071, 2.021, -4.314, 2.122, -1.834, -.041, s.paving, 'flrt');
  m.slab(f, -.073, 2.033, -4.314, 7.218, -14.092, -13.918, s.paving, 'brt');
  const path = [[1.783, -4.33], [13.954, -4.33], [13.954, 7.259], [1.783, 2.339]];
  const outer = face(0, 2.029, 0, 1);
  m.plate(outer, path, [], 0, s.stone, { rim: .153, back: true });
  if (!m.fine) return;
  for (let i = 0; i < 30; i++) {
    const x = 13.924 - (i + 1) * .403, y = 7.218 - i * 5.096 / 30;
    m.box(x, x + .036, y, y + .018, .128, 1.9, s.joint, 't');
  }
}

function joints(m, s) {
  for (const { f, length, i } of edges(lobby)) {
    if (i !== 0 && i !== 2) continue;
    for (let y = .14; y < 7.205; y += .667) {
      m.slab(f, 0, length, y, y + .018, -.023, .019, s.joint, 'f');
    }
  }
  // 돌판의 줄눈은 창 위와 아래에서 끊는다.
  const west = face(0, 0, -1, 0);
  for (let j = 1; j < 17; j++) {
    const y = 10.72 - .671 * j;
    if (y < 7.44 || y > 8.1) m.slab(front, .042, 14.15, y, y + .014, -.019, .017, s.joint, 'f');
    m.slab(west, -21.05, -11.137, y, y + .014, -.019, .018, s.joint, 'f');
    m.slab(west, -9.956, 0, y, y + .014, -.019, .018, s.joint, 'f');
    for (let k = .915 + j % 2 * .565; k < 14.15; k += 1.13) {
      if (y < 8.104 && y + .684 > 7.45) continue;
      m.slab(front, k, k + .016, y + .014, y + .671, -.02, .014, s.joint, 'f');
    }
  }
}

export function whankiMuseumMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const s = {
    stone: m.finish('stone', '#eae4db', .218, .224),
    paving: m.finish('stone', '#cabaac', .41, .371),
    joint: m.finish('stone', '#b2a99b', .432, .391),
    gravel: m.finish('concrete', '#6e6c64', .446, .53),
    dark: m.finish('stone', '#434340', .312, .445),
    copper: m.finish('metal-cassette', '#828d94', .37, .46),
    edge: m.finish('metal-cassette', '#d0d1cb', .15, .22),
    trim: m.finish('metal-cassette', '#596771', .347, .364),
    oxide: m.finish('metal-cassette', '#414e57', .423, .48),
    top: m.finish('metal-cassette', '#547580', .143, .363),
    block: m.finish('tile', '#9fbab7', .141, .236),
    grid: m.finish('tile', '#788f8c', .271, .256),
  };
  galleries(m, s);
  court(m, s);
  walls(m, lobby, -4.284, 7.232, s.stone);
  cover(m, lobby, 7.232, '#b1aaa2');
  retainingWall(m, s);
  entry(m, s);
  if (m.fine) joints(m, s);
  return m.build('whanki-museum-main');
}
