// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
// 광화문광장을 등지고 바라보면 왼쪽은 북쪽, 오른쪽은 남쪽이다.
import { Mason } from '../mason.js';
import { streetLevel } from './korean-history-door-modern.js';
import { easternWall } from './korean-history-east-modern.js';
import { museumScreen } from './korean-history-screen-modern.js';
import { veil } from './korean-history-glass-modern.js';
import { belt, cover, wing } from './parts-modern.js';
import { museumRoof } from './korean-history-roof-modern.js';

const west = [[60.33, -15.53], [61.59, -15.5], [61.45, -8.19], [60.37, -8.2], [60.24, 0], [0, -.09], [.12, -23.65], [60.32, -23.89]];
const east = [[1.61, -23.51], [1.61, -47.07], [15.22, -47.03], [62.84, -45.78], [62.84, -23.02], [15.62, -23.48]];
const north = [[1.75, -23.52], [1.72, -46.91], [15.18, -46.71], [15.61, -23.46]];
const garden = [[14.49, -32.76], [14.21, -46.84], [47.78, -45.92], [48.09, -32.91]];

export function koreanHistoryMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const pale = m.finish('metal-cassette', '#d6d8d4', .17, .23);
  const base = m.finish('stone-large', '#a39f93', .32, .39);
  const strip = m.finish('metal-cassette', '#8d9593', .26, .31);
  const glass = m.finish('glass', '#b9c7c7', .13, .21);
  const level = 26.68;
  streetLevel(m, base, pale, strip);
  veil(m, pale, strip, glass);
  museumScreen(m, strip);
  belt(m, west, level - .125, level + .38, .153, pale, undefined, level);
  cover(m, west, level, '#aaa590');
  // 동쪽 낮은 지붕과 북쪽으로 이어지는 테라스는 오픈스트리트맵과 항공 사진의 경계를 따른다.
  wing(m, east, -1.37, 8, pale, '#828986', { cap: pale, lip: .52 });
  wing(m, north, 7.95, 20.66, glass, '#9f9d8e', { cap: pale, lip: .89 });
  wing(m, garden, 7.91, 16.76, strip, '#737961', { cap: pale, lip: .91 });
  easternWall(m, base, pale, strip);
  museumRoof(m, level, 16.76, pale, strip);
  return m.build('National Museum of Korean Contemporary History');
}
