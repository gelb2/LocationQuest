// 정본: [구 공업전습소 본관](../../../../../../design/landmarks/MODERN-CANON.md#구-공업전습소-본관)
// 서쪽 두 층 목조건물과 동쪽 평지붕 증축부가 한 번호에 있다.
import { Mason, face } from '../mason.js';
import { belt, cover, wing } from './parts-modern.js';
import { institutePorch } from './institute-porch-modern.js';
import { instituteRoof } from './institute-roof-modern.js';
import { instituteSide } from './institute-side-modern.js';
import { instituteCentre, instituteEnd } from './institute-windows-modern.js';

const wooden = [[0, -18.07], [35.62, -18.07], [35.62, 0], [27.8, 0], [27.8, -3.91], [8.64, -3.91], [8.64, 0], [0, 0]];
const addition = [[20.18, -18.82], [20.21, -31.97], [18.44, -31.9], [18.65, -55.78], [35.96, -56.35], [35.72, -19.55]];

// 평지붕 위의 어두운 격자 네 줄과 높이가 다른 두 단. 앞 동과 붙는 곳은 물려 앉는다.
function mediaCentre(m) {
  const face = m.finish('concrete', '#818075', .33, .44);
  const rim = m.finish('concrete', '#a6a69b', .33, .44);
  const vent = m.finish('louver', '#515c5a', .37, .52);
  wing(m, addition, -1.6, 17.98, face, '#888b85', { cap: rim, lip: .46 });
  m.box(18.83, 32.65, 17.96, 20.32, -55.52, -32.75, face);
  m.box(26.33, 33.83, 17.97, 19.25, -32.82, -22.35, rim);
  for (let i = 0; i < 4; i++) {
    const z = -46.35 + i * 3.49;
    m.box(28.09, 30.62, 20.27, 21.05, z - .78, z + .78, vent);
    m.box(27.98, 30.77, 21.04, 21.16, z - .82, z + .82, face);
  }
}

export function industrialInstitute(lib, place = {}) {
  const m = new Mason(lib, place);
  // 나란하지 않은 두 동의 축을 따로 맞춘다. 벽과 부품은 각각 한 메시로 모은다.
  const w = new Mason(lib, { at: m.place([.57, 0, .04]), turn: Math.atan2(m.sin, m.cos) + .043,
    fine: m.fine, wall: m.wall, parts: m.parts });
  // 흰 비늘판은 지도의 한낮 빛에서 L7 명동 낮 사진의 흰 벽 밝기가 나오는 반사율(46%)로 칠한다. 테, 기단, 옆 동은 벽과의 밝기 비를 지킨다.
  const style = {
    siding: w.finish('stucco', '#b0b5b9', .15, .21),
    trim: w.finish('stucco', '#c4c4c0', .16, .24),
    base: w.finish('stone-large', '#83796e', .36, .43),
    wood: w.finish('wood', '#846344', .21, .24),
    flashing: w.finish('metal-roof', '#8b9293', .17, .22),
  };
  for (const [a, b] of [[0, 8.64], [27.8, 35.62]]) instituteEnd(w, a, b, style);
  instituteCentre(w, 18.22, style);
  institutePorch(w, 18.22, style);
  instituteSide(w, style, true);
  instituteSide(w, style, false);
  w.slab(face(35.62, -18.07, 0, -1), 0, 35.62, -1.62, 10.82, 0, 0, style.siding, 'f');
  belt(w, wooden, -1.62, .77, .081, style.base);
  belt(w, wooden, 10.57, 10.82, .48, style.trim);
  cover(w, wooden, 10.819, '#97968e');
  instituteRoof(w, style);
  mediaCentre(m);
  return m.build('Industrial Training Institute');
}
