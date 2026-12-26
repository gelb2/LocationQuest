// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창덕궁)
// 창덕궁의 전각과 행각. 전각은 원점이 평면의 가운데이고, 행각은 인정전 윤곽의 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { cloister, hall, nested, plaque, PLAIN, railing, stairs, terrace } from './parts-palace.js';
import { plankGate } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1), east = x => face(x, 0, 1, 0), west = x => face(x, 0, -1, 0);

/** 인정전: 낮은 두 단 월대 위 중층 팔작지붕, 정면 5칸 측면 4칸, 다포. 용마루에 오얏꽃 무늬 다섯, 황색 창호. */
export function injeongjeon(lib, place) {
  const m = new Mason(lib, place), y = 1.2, door = { door: '#a8874a', lattice: '#b99a5e', panel: '#9a7a42' };
  terrace(m, [-19.4, 19.4, 8.6, 27.9], -2, -.1); terrace(m, [-16.6, 16.6, -13, 22.7], -1.6, .65); terrace(m, [-14.6, 14.6, -10.8, 10.8], .65, y);
  stairs(m, south(28), -3.1, 3.1, -.1, -1.1, { path: 1.5 }); stairs(m, south(22.8), -3.1, 3.1, .65, -.1, { path: 1.5 }); stairs(m, south(10.8), -2.4, 2.4, y, .65);
  for (const f of [east(16.7), west(-16.7)]) stairs(m, { ...f, oz: 17 }, -1.2, 1.2, .65, -.1, { curb: .3 });
  hall(m, {
    y, beasts: 9, pitch: .56, paint: door,
    levels: [
      { bays: [[4.4, 5.1, 6.2, 5.1, 4.4], [4.2, 4.6, 4.6, 4.2]], h: 4.9, r: .33, fill: ['f', 'd', 'd', 'd'], leaves: 4, transom: 1, eave: 2.9, bracket: { height: 1.3, out: 1.2, tiers: 3, between: [[2, 2, 3], [2, 2]] }, roof: { run: 5.6, rise: 2.8, curl: .85, sweep: .55 } },
      { bays: [[3, 5.1, 6.2, 5.1, 3], [2.8, 4.6, 4.6, 2.8]], h: 2.2, r: .28, fill: ['w', 'w', 'w', 'w'], eave: 2.9, bracket: { height: 1.3, out: 1.2, tiers: 3, between: [[1, 2, 3], [1, 2]] } },
    ],
    roof: { rise: 7.4, gable: .55, curl: .9, sweep: .55, eagle: 1.7, crest: .95 },
  });
  plaque(m, south(7.6), 0, 11.6, 1.4, 3, 1.1, '仁政殿');
  return m.build('injeongjeon');
}

/** 인정문: 단층 팔작지붕, 정면 3칸 측면 2칸, 다포. */
export function injeongmun(lib, place) {
  const m = new Mason(lib, place), y = .8;
  terrace(m, [-8, 8, -4.9, 4.9], -1, y); for (const f of [south(5), north(-5)]) stairs(m, f, -6.4, 6.4, y, 0, { path: 1.4 });
  hall(m, { y, beasts: 5, pitch: .46, levels: [{ bays: [[4.2, 5, 4.2], [3.3, 3.3]], h: 4.2, r: .27, fill: ['o', 'o', 'b', 'b'], eave: 2.2, bracket: { height: 1.1, out: .95, tiers: 2, between: [[2, 2], [1, 1]] } }], roof: { rise: 5.1, gable: .55, curl: .75, sweep: .4, eagle: 1.3, crest: .75 } });
  if (m.fine) for (const [a, b] of [[-6.4, -2.75], [-2.25, 2.25], [2.75, 6.4]]) plankGate(m, a, b, y, y + 3.3);
  plaque(m, south(3.3), 0, y + 5, 1.15, 2.4, .85, '仁政門');
  return m.build('injeongmun');
}

/** 인정전 서행각과 인정문 서쪽 남행각. */
export function injeongWest(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-11, 69, -.1], [-36, 69, -.6]], { half: 3.65, h: 3.1, rise: 2.1, left: 'o', right: 'b' });
  cloister(m, [[-40, 72.6, -1.2], [-40.4, -4.2, .2]], { half: 5.2, h: 3.3, rise: 2.8, left: 'sws', right: 'b' });
  return m.build('injeong-west');
}
/** 인정전 동행각과 선정전 둘레 행각, 선정전 앞 복도각. */
export function injeongEast(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[8.5, 69, -.9], [33.5, 68.8, -.6]], { half: 3.7, h: 3.1, rise: 2.1, left: 'b', right: 'o' });
  cloister(m, [[37.1, 72.4, -.55], [36.8, 8.3, -.5]], { half: 4.9, h: 3.3, rise: 2.7, left: 'sws', right: 'b' });
  cloister(m, [[38.1, 8.3, -.5], [38.1, -30.4, 1.1]], { half: 3.5, h: 2.9, rise: 2.1, bay: 3, left: 'b', right: 'sd', closed: [false, true] });
  cloister(m, [[34.8, -12.3, .1], [16.4, -12.3, .6]], { half: 2.05, eave: .8, h: 2.6, rise: 1.3, left: 'b', right: 's', closed: [false, false] });
  cloister(m, [[41, -27.4, .7], [87, -27.4, 0]], { half: 2.95, eave: .9, h: 2.7, rise: 1.8, bay: 3, left: 'sd', right: 'b', closed: [false, true] });
  cloister(m, [[82, -30, .05], [82, -43.8, .2]], { half: 3, eave: .9, h: 2.7, rise: 1.8, bay: 3, left: 's', right: 'sd', closed: [false, true] });
  cloister(m, [[41.4, 6.6, -.5], [67.9, 6.5, -.5]], { half: 2.75, eave: .9, h: 2.8, rise: 1.7, bay: 3, left: 'dsb', right: 'sd', closed: [false, true] });
  cloister(m, [[56.2, 4, -.45], [56.2, -10.8, -.35]], { half: 3.2, eave: .9, h: 3.2, rise: 1.9, bay: 3, left: 'o', right: 'o', closed: [false, true], paint: {} });
  return m.build('injeong-east');
}

/** 연경당: 사랑채(정면 6칸, 오른쪽 끝 누마루)와 뒤로 이어진 안채. 단청을 하지 않은 홑처마 집. */
export function yeongyeongdang(lib, place) {
  const m = new Mason(lib, place), paint = PLAIN, y = .75, body = { paint, white: false, double: false, dragon: 0, pitch: .5 }, ik = { kind: 'ik', height: .22, out: .12, tiers: 0 };
  terrace(m, [0, 17.4, -3.4, 5.6], -.8, y, { cap: .16 }); terrace(m, [-15, 1, -4.4, 1.6], -.8, y - .1, { cap: .16 }); terrace(m, [-15.2, -9.4, -4.4, 7], -.8, y - .1, { cap: .16 });
  const out = nested(m, 8.7, 0, 1), back = nested(m, -6.6, 0, -1.6), wing = nested(m, -12.3, 0, 1.6);
  hall(out, { ...body, y, levels: [{ bays: [[2.4, 2.4, 2.4, 2.4, 2.4, 2.7], [1.5, 2.6]], h: 2.75, r: .13, square: true, plate: 0, lintelH: .22, decor: false, inset: [1.5, 0, 0, 0], fill: ['dddddd', 'sdsdss', 's', 's'], leaves: 2, eave: 1.25, bracket: ik }], roof: { rise: 2.7, gable: .55, curl: .35, sweep: .2, eagle: 0, crest: .32, crestWide: .3 } });
  hall(back, { ...body, y: y - .1, levels: [{ bays: [[2.4, 2.4, 2.4, 2.4, 2.4], [1.3, 2.5]], h: 2.55, r: .12, square: true, plate: 0, lintelH: .2, decor: false, inset: [1.3, 0, 0, 0], fill: ['ddddd', 'sdsds', 's', 's'], leaves: 2, eave: 1.1, bracket: ik }], roof: { rise: 2.4, gable: .55, curl: .3, sweep: .15, eagle: 0, crest: .3, crestWide: .3 } });
  hall(wing, { ...body, y: y - .1, levels: [{ bays: [[3], [2.6, 2.6, 2.6]], h: 2.55, r: .12, square: true, plate: 0, lintelH: .2, decor: false, fill: ['d', 's', 'ddd', 'sds'], leaves: 2, eave: 1.1, bracket: ik }], roof: { rise: 1.9, run: 2.7, gable: 1, hip: 1, curl: .3, sweep: .15, eagle: 0, crest: .3, crestWide: .3 } });
  // 누마루 밑과 난간, 사랑채 앞 툇마루.
  railing(out, { ...south(2.1), ox: 5.8 }, -1.35, 1.35, y + .55, .25, paint, { h: .5 }); railing(out, { ...east(7.2), oz: -.6 }, -1.3, 2.7, y + .55, .2, paint, { h: .5 });
  m.box(1.6, 13, y, y + .42, 1.7, 3, m.finish('wood', '#8a6a4c', .3, .3), 'ft'); stairs(m, face(8, 5.7, 0, 1), -.9, .9, y, 0, { curb: .2 });
  plaque(out, south(2.1), -.2, y + 2.45, .2, 1.5, .5, '演慶堂', { rim: '#5d4a38' });
  return m.build('yeongyeongdang');
}

/** 영화당: 정면 5칸 측면 3칸의 팔작지붕, 이익공. 앞쪽은 트인 툇마루와 난간이다. */
export function yeonghwadang(lib, place) {
  const m = new Mason(lib, place), y = 1;
  terrace(m, [-7, 7, -5, 5.2], -1.2, y); for (const u of [-2.6, 2.6]) stairs(m, face(u, 5.3, 0, 1), -1, 1, y, 0, { curb: .25 });
  hall(m, { y, beasts: 3, pitch: .42, dragon: .7, levels: [{ bays: [[2.2, 2.3, 2.4, 2.3, 2.2], [2.3, 2.5, 2.3]], h: 3.1, r: .2, fill: ['ooooo', 'odddo', 'odd', 'ddo'], leaves: 4, eave: 1.5, bracket: { kind: 'ik', height: .55, out: .4, tiers: 2 } }], roof: { rise: 3.7, gable: .55, curl: .5, sweep: .3, eagle: .9, crest: .55, crestWide: .34 } });
  if (m.fine) for (const [a, b] of [[-5.5, -3.4], [-3.4, -1.2], [-1.2, 1.2], [1.2, 3.4], [3.4, 5.5]]) m.leaf(south(1.2), [[a + .1, y + .2, 0], [b - .1, y + .2, 0], [b - .1, y + 2.7, 0], [a + .1, y + 2.7, 0]], '#3a2c22', { rough: .9 });
  const floor = m.finish('wood', '#7a5d42', .3, .3); m.box(-5.6, 5.6, y, y + .5, -3.5, 3.5, floor, 'fblrt'); railing(m, south(3.55), -5.7, 5.7, y + .5, 0, { ...PLAIN, post: '#7e3428', panel: '#4f7a66', beam: '#3f7a68' }, { h: .55 });
  plaque(m, south(3.6), 0, y + 2.75, .3, 1.9, .65, '暎花堂');
  return m.build('yeonghwadang');
}

/** 부용정: 十자 평면의 정자. 앞쪽 두 기둥은 연못 안의 돌기둥 위에 선다. */
export function buyongjeong(lib, place) {
  const m = new Mason(lib, place), y = .9, ik = { kind: 'ik', height: .4, out: .3, tiers: 2 }, body = { y, pitch: .36, dragon: .5, beasts: 0, white: true }, level = { h: 2.4, r: .13, plate: 0, lintelH: .26, leaves: 2, sill: .3, eave: 1.05, bracket: ik };
  terrace(m, [-4.3, 4.3, -1.6, 4.4], -.8, .35, { cap: .15 });
  hall(nested(m, 0, 0, 0), { ...body, levels: [{ ...level, bays: [[2.5, 2.7, 2.5], [2.7]], fill: ['dod', 'dod', 'd', 'd'] }], roof: { rise: 2.2, gable: .55, curl: .4, sweep: .2, eagle: .5, crest: .38, crestWide: .26 } });
  hall(nested(m, 0, 0, -.1, Math.PI / 2), { ...body, levels: [{ ...level, bays: [[2.5, 2.7, 2.3], [2.7]], fill: ['dod', 'dod', 'd', 'd'] }], roof: { rise: 2.2, gable: .55, curl: .4, sweep: .2, eagle: .5, crest: .38, crestWide: .26 } });
  for (const [f, u0, u1] of [[south(1.36), -4.2, -1.5], [south(1.36), 1.5, 4.2], [north(-1.36), -4.2, -1.5], [north(-1.36), 1.5, 4.2], [south(3.9), -1.6, 1.6], [north(-3.7), -1.6, 1.6], [east(3.86), -1.6, 1.6], [west(-3.86), -1.6, 1.6]]) railing(m, f, u0, u1, y, .35, { post: '#7e3428', panel: '#4f7a66', beam: '#3f7a68' }, { h: .5, pitch: .6 });
  // 연못에 선 팔각 돌기둥 둘.
  const stone = m.finish('stone', '#bdb7aa', .3, .5); for (const [x, z] of [[-1.35, -3.6], [1.35, -3.6], [-1.35, 3.8], [1.35, 3.8], [-3.8, -1.3], [3.8, -1.3], [-3.8, 1.3], [3.8, 1.3]]) m.box(x - .2, x + .2, -1.4, y - .2, z - .2, z + .2, stone, 'fblr');
  plaque(m, east(3.9), 0, y + 2, .3, 1.3, .45, '芙蓉亭');
  return m.build('buyongjeong');
}
