// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 염창동의 ㄱ자 지붕. 앞과 뒤에서 본 옥상 설비실의 폭이 다르다.
import { Mason } from '../mason.js';
import { crate } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, roof, soffit } from './parts-hotel4.js';

const plan = [[0, 0], [41.05, 0], [40.85, -12.55], [25.2, -12.3], [25.05, -22.25], [0, -22.2]];
const upper = [[.7, 0], [41.05, -.6], plan[2], plan[3], [25.65, -21.65], [0, -22.85]];
export const footprint = [plan];

function plant(m) {
  const y = 55.42, ochre = m.finish('stone-large', '#c9a371');
  roof(m, upper, y, 56.65, ochre, m.finish('concrete', '#727675'));
  const room = [[.25, -10.55], [18.65, -10.55], [18.65, -21.65], [.25, -22.05]];
  for (const f of sides(room)) plain(m, f, 0, f.L, y, y + 2.42, ochre);
  roof(m, room, y + 1.22, y + 2.42, ochre, m.finish('concrete', '#555953'), .63);
  coolers(m, 2.05, 16.95, -20.38, -16.6, y + 1.22, 1.61, 4);
  if (m.fine) for (let i = 0; i < 4; i++) {
    const x = 2.55 + 3.85 * i;
    crate(m, x, x + 2.9, y + 1.22, y + 2.98, -15.1, -12, '#d3d1cb');
  }
  panels(m, 1.2, 39.75, -9.75, -1.18, y + .15, 25, 6, '#47545c', '#888a80', .075, .15);
  panels(m, 20.15, 24.25, -21.35, -10, y + .15, 3, 8, '#4b595e', '#979c97', .055, .15);
}

export function goldenSeoul(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c2aa85', .26, .25);
  plinth(m, plan, -.7, 11.4, stone);
  soffit(m, upper, 11.4, stone);
  for (const f of sides(upper)) plain(m, f, 0, f.L, 11.4, 56.65, stone);
  plant(m);
  return m.build('골든서울호텔');
}
