// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// 본채 북쪽의 낮은 회색 지붕이다. 생활관 앞의 별도 서고와 구분한다.
import { face } from '../mason.js';
import { frameHouse } from './ihwa-timber-modern.js';
import { belt, edges, opening, sheet, wall, walls } from './parts-modern.js';

const body = [[.33, -.26], [11.41, -.26], [11.25, -5.57], [2.73, -5.42], [2.73, -4.59], [.33, -4.494]];

function lowRoof(m, chalk) {
  const trim = m.finish('concrete', '#ccc9c0', .39, .35);
  const roof = m.finish('concrete', '#bfbbb6', .33, .24);
  const c = [-.725, 4.192, -2.645], d = [11.94, 4.192, -2.645];
  const blend = (a, b, f) => a.map((v, i) => v + f * (b[i] - v));
  const move = ([x, y, z], k) => [x, y + k, z];
  function faceSlope(a, b, nz) {
    m.poly([a, b, d, c], roof, [0, 1, 0]);
    m.poly([a, b, d, c].map(v => move(v, -.132)), trim, [0, -1, 0]);
    m.poly([a, b, move(b, -.132), move(a, -.132)], trim, [0, 0, nz]);
    for (const [e, r, x] of [[a, c, -1], [b, d, 1]]) {
      m.poly([e, r, move(r, -.132), move(e, -.132)], trim, [x, 0, 0]);
    }
    if (!m.fine) return;
    // 지붕에 보이는 좁은 접힘선. 바깥쪽을 닫고 띠를 마루 밑으로 들인다.
    const tone = '#b1adaa', matte = { rough: .68, metal: .24 };
    for (let i = 1; i < 28; i++) {
      const u = i / 28, e = move(blend(a, b, u), .032), r = move(blend(c, d, u), .032);
      for (const k of [-.002, .002]) {
        sheet(m, [e, r, move(blend(c, d, u + k), .009), move(blend(a, b, u + k), .009)], tone, matte);
      }
    }
    m.parts.bar(m.place(a), m.place(b), .063, '#aaa9a0', { rough: .64, metal: .33, sides: 7 });
  }
  faceSlope([-.725, 3.52, .13], [11.761, 3.52, .13], 1);
  faceSlope([-.725, 3.52, -5.86], [12.115, 3.52, -5.86], -1);
  m.parts.bar(m.place(c), m.place(d), .089, '#c6c4ba', { rough: .56, metal: .23, sides: m.fine ? 8 : 4 });
  // 지붕 아래의 닫힌 벽은 서쪽 단차를 따른다. 두 비탈 사이에서만 꼭짓점을 하나 더 둔다.
  const high = ([x, z]) => [x, 4.116 - .66 * Math.abs(z + 2.645) / (z > -2.645 ? 2.775 : 3.215), z];
  const low = ([x, z]) => [x, 3.487, z];
  for (const { i, nx, nz } of edges(body)) {
    const a = body[i], b = body[(i + 1) % body.length];
    const cut = (-2.645 - a[1]) / (b[1] - a[1]);
    const path = cut > 0 && cut < 1 ? [a, blend(a, b, cut), b] : [a, b];
    for (let j = 1; j < path.length; j++) {
      const u = path[j - 1], v = path[j];
      m.poly([low(u), low(v), high(v), high(u)], chalk, [nx, 0, nz]);
    }
  }
}

export function ihwajangAnnex(lib, place = {}) {
  const { m, chalk, dark, stone } = frameHouse(lib, place);
  const west = face(.33, 0, -1, 0), south = face(0, -.26, 0, 1);
  const trim = m.finish('wood', '#63584d', .49, .24);
  const opts = { depth: .123, glass: '#353e41', frame: '#514844', rooms: 'quiet' };
  walls(m, body, -2.58, .176, dark);
  belt(m, body, .108, .238, .048, stone);
  walls(m, body, .12, 3.494, chalk, { skip: ({ i }) => i === 0 || i === 5 });
  wall(m, west, -4.494, -.26, .105, 3.494, chalk, [
    { u0: -3.04, u1: -1.788, y0: 1.32, y1: 2.432, bars: [1, 0] },
  ], opts);
  const lights = [[.721, 1.932], [3.33, 4.932], [8.52, 9.95]];
  m.plate(south, opening(.33, 11.41, .104, 3.494),
    lights.map(([a, b]) => opening(a, b, 2.383, 3.165)), 0, chalk, { depth: m.fine ? .204 : 0, eaves: 3.494 });
  // 세 짧은 창을 통과한 빛은 이 한 장에서 막는다. 윗인방 뒤까지 이어진다.
  const w = -.188;
  m.leaf(south, [[.48, 1.13, w], [10.4, 1.13, w], [10.4, 3.417, w], [.48, 3.417, w]], opts.glass, { rough: .14, metal: .3 });
  belt(m, body, 3.27, 3.432, .082, stone);
  if (m.fine) {
    const rim = (f, a, b, low, top) => {
      for (const u of [a, b]) m.slab(f, u - .039, u + .039, low - .055, top + .055, -.193, .044, trim, 'flrt');
      for (const y of [low, top]) m.slab(f, a, b, y - .049, y + .049, -.193, .073, trim, 'frltu');
      m.slab(f, a - .087, b + .087, low - .097, low - .045, -.019, .123, stone, 'flrtu');
    };
    m.slab(west, -2.475, -2.361, 1.32, 2.432, -.092, .036, trim, 'flr');
    rim(west, -3.04, -1.788, 1.32, 2.432);
    for (const [a, b] of lights) rim(south, a, b, 2.383, 3.165);
  }
  lowRoof(m, chalk);
  return m.build('North annex, Ihwajang');
}
