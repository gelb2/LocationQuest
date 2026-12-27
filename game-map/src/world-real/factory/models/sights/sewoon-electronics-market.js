// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
// 모형의 +z는 세운광장 쪽, -z는 청계천 쪽이다.
import { Mason } from '../mason.js';
import { belt, cover, edges, walls, wing } from './parts-modern.js';
import { sewoonRoof } from './sewoon-roof-modern.js';
import { streetShops } from './sewoon-shops-modern.js';
import { gallery } from './sewoon-gallery-modern.js';
import { sewWalk } from './sewoon-walk-modern.js';
import { sewoonLift } from './sewoon-lift-modern.js';

const market = [[6.545, -98.93], [35.275, -98.93], [33.14, -15.1], [2.93, -15.53]];
const deck = [[.41, -108.14], [46.71, -107.75], [47.76, 0], [0, -.68]];
const core = [[6.21, -98.64], [35.42, -98.64], [35.23, -12.18], [6.36, -12.45]];

export function sewoonElectronicsMarket(lib, place = {}) {
  const m = new Mason(lib, place);
  const s = {
    concrete: m.finish('concrete', '#bebbb0', .47, .54),
    rim: m.finish('concrete', '#e4e2d6', .35, .39),
    lower: m.finish('tile', '#7b817b', .49, .55),
    curb: m.finish('stone', '#a39e8f', .46, .53),
    screen: m.finish('metal-cassette', '#394048', .42, .53),
    ochre: m.finish('metal-cassette', '#ba8333', .36, .45),
    vent: m.finish('metal-cassette', '#635144', .46, .64),
    sand: m.finish('stucco', '#d6c8b6', .48, .38),
    clay: m.finish('brick', '#ab7b63', .45, .39),
  };
  wing(m, core, -1.85, 7.79, s.lower, '#777970');
  wing(m, deck, 7.66, 8.14, s.concrete, '#878980', { cap: s.rim, lip: .14 });
  m.poly(deck.map(([x, z]) => [x, 7.66, z]), s.concrete, [0, -1, 0], { shade: .74 });
  walls(m, market, 8.11, 26.64, s.concrete);
  belt(m, market, 26.31, 27.3, .14, s.rim, e => e.i === 2, 26.64);
  const { f, length } = edges(market)[2];
  for (const [a, b] of [[-.118, 5.973], [9.329, length + .119]]) {
    m.slab(f, a, b, 26.308, 27.3, -.021, .134, s.rim, 'flrt');
    m.slab(f, a, b, 26.638, 27.3, 0, .104, s.rim, 'b');
  }
  cover(m, market, 26.64, '#a69f91');
  sewWalk(m, s, deck, core);
  streetShops(m, s);
  gallery(m, s);
  sewoonLift(m, s);
  sewoonRoof(m, s.lower, s.rim);
  return m.build('Sewoon electronics market');
}
