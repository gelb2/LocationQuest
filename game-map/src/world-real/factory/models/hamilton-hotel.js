// 정본: [이태원 구역 건물](../../../../../design/landmarks/ITAEWON-CANON.md#해밀턴-호텔)
// 해밀턴 호텔(1970, 9층 34.65m). 윤곽은 브이월드 11170000300780, 앞동과 객실동의 경계와 옥상은 브이월드 항공 사진, 정면은 위키미디어 공용 2016-03-18, 서쪽 골목 면은 2022-11-02 사진에서 읽었다.
// 원점은 이태원로 쪽 정면의 서쪽 아래 모서리, x는 동쪽, z는 남쪽(길 쪽). y=0은 지도의 건물 바닥값(54.73m)이고 길 쪽 땅은 그보다 2.35m 낮다.
import { Mason, face } from './mason.js';
import { chillers, crate, deck, parapet, pierced } from './curtain.js';
import { letters } from './letters.js';

const street = -2.35, foot = -3.3, lowTop = 17.15, high = 34.65;
const glass = ['#33404a', '#2c3843', '#3b4954'], white = '#f2f1ec', sign = { rough: .5, metal: .1, glow: .35 };

export function hamiltonHotel(lib, place = {}) {
  const m = new Mason(lib, place);
  const brick = m.finish('brick', '#a86444', .3, .35), trim = m.finish('brick', '#8a4c34', .3, .35), maroon = m.finish('concrete', '#86474c', .3, .4);
  const brown = m.finish('metal-cassette', '#6a5047', .3, .3), blush = m.finish('metal-cassette', '#b1968a', .3, .3), green = m.finish('concrete', '#577f66', .3, .4), pale = m.finish('concrete', '#d6d1c6', .2, .3);
  const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1), west = x => face(x, 0, -1, 0), east = x => face(x, 0, 1, 0);
  // 작은 사각창이 같은 간격으로 선다. floors = 창 아래 높이 목록.
  const grid = (u0, u1, floors, width = 1.2, height = 1.35, pitch = 2.7) => {
    const count = Math.floor((u1 - u0 - .8) / pitch), start = (u0 + u1 - count * pitch) / 2 + (pitch - width) / 2;
    return floors.flatMap(y => Array.from({ length: Math.max(0, count) }, (_, i) => [start + i * pitch, start + i * pitch + width, y, y + height]));
  };
  const wall = (f, u0, u1, y0, y1, windows, finish = brick, seed = 1) => pierced(m, f, u0, u1, y0, y1, 0, windows, finish, { depth: .16, tones: glass, bay: 1.3, row: 1.5, frame: '#2a2d2f', seed });
  const rooms = Array.from({ length: 8 }, (_, k) => 3.4 + k * 3.55), over = rooms.filter(y => y > lowTop + .4);

  // 객실동: 9층. 남쪽 면의 서쪽 절반은 앞동 지붕 위로만 보인다.
  wall(south(-19), 0, 35, lowTop, high, grid(0, 35, over), brick, 3);
  wall(south(-19), 35, 68, foot, high, grid(35, 68, rooms), brick, 5);
  wall(north(-39), -21, 0, foot, high, grid(-21, 0, rooms), brick, 7);
  wall(north(-37), -35, -21, foot, high, grid(-35, -21, rooms), brick, 9);
  wall(north(-33.5), -68, -35, foot, high, grid(-68, -35, rooms), brick, 11);
  wall(west(21), -39, -37, foot, high, []); wall(east(21), 37, 39, foot, high, []); wall(east(35), 33.5, 37, foot, high, []);
  wall(east(68), 19, 33.5, foot, high, grid(19, 33.5, rooms), brick, 13);
  wall(west(0), -39, -30.7, foot, high, grid(-39, -30.7, rooms), brick, 15);
  wall(west(-1), -30.7, -19, foot, high, grid(-30.7, -19, rooms), brick, 17);
  m.floor([[-1, -30.7], [0, -30.7], [0, -39], [21, -39], [21, -37], [35, -37], [35, -33.5], [68, -33.5], [68, -19], [-1, -19]], high - .8, green);
  // 짙은 난간 띠는 벽돌 벽보다 3cm 나온다.
  for (const [a, b, c, d] of [[-.03, 21.03, -39.03, -38.7], [21, 35.03, -37.03, -36.7], [35, 68.03, -33.53, -33.2], [0, 68.03, -19.3, -18.97], [-1.03, -.7, -30.73, -19], [67.7, 68.03, -33.2, -19.3]]) m.box(a, b, high - .9, high, c, d, trim, 'fblrt');
  m.box(46, 52, high - .8, high + 2, -31, -25, brick, 'fblrt');
  chillers(m, 57, 64, -30, -25, high - .8, 1.2);

  // 앞동: 길에서 5층, 일곱 칸. 2층은 붉은 창, 4층에 칸마다 이름 한 글자, 5층 위에 뾰족 박공.
  const bay = 5, centres = Array.from({ length: 7 }, (_, i) => 2.5 + i * bay), ground = street + 4.6;
  const front = south(0), red = '#a8282f';
  wall(front, 0, 35, ground, lowTop, [
    ...centres.flatMap(x => [[x - 1.5, x + 1.5, 6.6, 8.5], [x - 1.1, x - .2, 13.6, 14.8], [x + .2, x + 1.1, 13.6, 14.8]]),
    ...centres.slice(3).map(x => [x - 1.5, x + 1.5, 2.9, 4.9])], brick, 19);
  for (const x of centres.slice(0, 3)) m.slab(front, x - 1.5, x + 1.5, 2.9, 4.9, 0, .06, m.finish('stucco', red, .2, .3), 'flrtu');
  // 1층 상가: 붉은 틀과 유리, 그 위 이름 띠.
  m.slab(front, 0, 35, foot, street, 0, 0, maroon, 'f');
  wall(front, 0, 35, street, ground - 1.1, centres.map(x => [x - 2.1, x + 2.1, street + .05, street + 3.1]), m.finish('stucco', red, .2, .3), 23);
  m.slab(front, 0, 35, ground - 1.1, ground, 0, .25, m.finish('stucco', red, .2, .3), 'flrtu');
  // 박공 장식.
  for (const x of centres) for (const [a, b] of [[[x - 2.3, 13.1], [x, 16.7]], [[x, 16.7], [x + 2.3, 13.1]]]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), px = -dy / L * .16, py = dx / L * .16;
    m.sheet(front, [[a[0] - px, a[1] - py, .12], [b[0] - px, b[1] - py, .12], [b[0] + px, b[1] + py, .12], [a[0] + px, a[1] + py, .12]], trim);
  }
  for (const y of [ground, lowTop - .35]) m.slab(front, 0, 35, y, y + .25, 0, .2, trim, 'flrtu');
  // 동쪽 면.
  wall(east(35), 0, 19, foot, lowTop, grid(0, 19, [2.9, 6.6, 10.4, 13.6], 1.6, 1.5, 4), brick, 29);
  // 서쪽 골목 면: 아래 검붉은 벽, 그 위 갈색 패널, 위쪽 살구색 패널.
  for (const [x, u0, u1] of [[-1, -19, -7.5], [0, -7.5, 0]]) {
    const f = west(x);
    wall(f, u0, u1, foot, street + 4.5, [], maroon); wall(f, u0, u1, street + 4.5, 11.5, [], brown); wall(f, u0, u1, 11.5, lowTop, [], blush);
  }
  m.box(-1, 0, foot, lowTop, -7.8, -7.5, brown, 'fb');
  m.box(-1, 0, foot, high - .8, -30.7, -30.4, brick, 'fb');

  // 옥상: 데크, 수영장, 탈의실.
  m.floor([[-1, -19], [35, -19], [35, 0], [0, 0], [0, -7.5], [-1, -7.5]], lowTop - .1, pale);
  parapet(m, .02, 34.98, -18.9, -.02, lowTop - .1, lowTop + .9, .3, '#9a5a3e', { rough: .85 });
  crate(m, 3, 24, lowTop - .1, lowTop + .45, -16, -7, white, { rough: .6 }, null);
  deck(m, front, 3, 24, lowTop + .45, -7.6, -7, white); deck(m, front, 3, 24, lowTop + .45, -16, -15.4, white); deck(m, front, 3, 3.6, lowTop + .45, -15.4, -7.6, white); deck(m, front, 23.4, 24, lowTop + .45, -15.4, -7.6, white);
  deck(m, front, 3.6, 23.4, lowTop + .3, -15.4, -7.6, '#4a97c4', { rough: .1, metal: .4 });
  if (m.fine) for (let u = 6.9; u < 23; u += 3.3) deck(m, front, u - .06, u + .06, lowTop + .32, -15.4, -7.6, '#b9dbe8', { rough: .3 });
  crate(m, 29, 33, lowTop - .1, lowTop + 2.4, -15, -4, '#cfc9bc', { rough: .8 }, '#b8b2a6');

  // 간판. 글자는 상호만 쓴다.
  crate(m, 9, 17, 3.2, 9.6, .05, .25, '#e9edf2', sign);
  crate(m, 3.4, 4.8, 8.8, 15.2, .05, .5, '#14213d', sign); crate(m, 3.3, 4.7, 4, 8.4, .05, .45, '#b3202a', sign); crate(m, 33.5, 34.9, 3.6, 13.4, .05, .5, '#1f4f8f', sign);
  if (m.fine) {
    const down = (text, u, top, size, w) => [...text].forEach((c, i) => letters(m, front, c, u, top - (i + 1) * size * 1.22, w, size, white, { thick: .1 }));
    down('신한은행', 3.6, 15, 1, .52); down('KFC', 3.55, 8.2, 1, .47); down('해밀톤쇼핑센터', 33.7, 13.2, 1, .52);
    letters(m, front, 'Hamilton', 10, 6.9, .27, 1.15, '#1d4f91'); letters(m, front, 'Shopping Center', 9.4, 4.8, .27, .62, '#1d4f91');
    letters(m, front, 'Hamilton Shopping Center', 10.5, ground - .9, .27, .66, white);
    [...'해밀톤쇼핑센터'].forEach((c, i) => letters(m, front, c, centres[i] - .7, 10.4, .08, 1.4, white, { thick: .11 }));
    const top = south(-19);
    letters(m, top, 'Hamilton', 5, 31.9, .08, 1.75, white, { thick: .12 }); letters(m, top, 'Hotel', 20, 31.9, .08, 1.75, white, { thick: .12 });
  }
  return m.build('Hamilton Hotel');
}
