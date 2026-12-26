// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 경복궁의 경회루, 편전과 침전, 흥례문, 향원정. 전각은 원점이 평면의 가운데이고, 행각은 근정전 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { balustrade, building, cloister, flat, hall, nested, PAINT, pavilion, plaque, post, railing, range, stairs, stations, terrace } from './parts-palace.js';
import { plankGate } from './gyeongbokgung.js';

const south = (z, ox = 0) => face(ox, z, 0, 1), north = (z, ox = 0) => face(ox, z, 0, -1), east = (x, oz = 0) => face(x, oz, 1, 0), west = (x, oz = 0) => face(x, oz, -1, 0);
/** 침전과 편전에 두루 쓰는 이익공 한 층. */
const ik = (front, side, o = {}) => ({ bays: [front, side], h: 3.4, r: .2, leaves: 4, transom: .55, eave: 1.7, ...o, bracket: { kind: 'ik', height: .6, out: .45, tiers: 2, ...o.bracket } });
const same = (n, w) => range(n, () => w);

/** 경회루: 네모난 섬 위 2층 누각, 정면 7칸 측면 5칸. 아래층은 돌기둥(바깥 네모, 안 둥근기둥)만 서고 위층은 사방이 트인 마루다. */
export function gyeonghoeru(lib, place) {
  const m = new Mason(lib, place), xb = [4.55, 4.85, 4.95, 5.7, 4.95, 4.85, 4.55], zb = [5.2, 5.75, 6.6, 5.75, 5.2], xs = stations(xb), zs = stations(zb), X = xs.at(-1), Z = zs.at(-1), y = .9, deck = y + 5.4, stone = m.finish('stone', '#c6c0b2', .25, .4), isle = [-19.45, 19.45, -25.4, 25.4];
  terrace(m, isle, -3.2, y - .35, { floor: '#a8a18c' }); terrace(m, [-X - 2.6, X + 2.6, -Z - 2.4, Z + 2.4], y - .4, y, { cap: .25 });
  // 동쪽 돌다리 셋과 섬 둘레 돌난간.
  const bridges = [-18.3, 1, 19.9];
  for (const z of bridges) { const b = [19.3, 29.6, z - 1.9, z + 1.9]; m.box(b[0], b[1], y - 1, y - .35, b[2], b[3], stone, 'fbtu'); if (m.fine) for (const x of [21.6, 24.4, 27.2]) for (const s of [-1.3, 1.3]) m.box(x - .3, x + .3, -3.2, y - 1, z + s - .3, z + s + .3, stone, 'fblr'); for (const s of [-1.75, 1.75]) balustrade(m, [[19.6, z + s], [29.4, z + s]], y - .35, { pitch: 3.3 }); }
  const gaps = [-24.9, ...bridges.flatMap(z => [z - 1.9, z + 1.9]), 24.9];
  balustrade(m, [[19.1, gaps[0]], [-19.1, -24.9], [-19.1, 24.9], [19.1, 24.9]], y - .35, { pitch: 4.3 }); for (let i = 0; i < gaps.length; i += 2) if (gaps[i + 1] - gaps[i] > 1) balustrade(m, [[19.1, gaps[i]], [19.1, gaps[i + 1]]], y - .35, { pitch: 4.3 });
  // 돌기둥: 바깥 줄은 네모, 안은 둥글고 위로 갈수록 가늘다.
  xs.forEach((x, i) => zs.forEach((z, k) => {
    const rim = !i || !k || i === 7 || k === 5; if (!m.fine) { if (rim) m.box(x - .42, x + .42, y, deck - .5, z - .42, z + .42, stone, 'fblr'); return; }
    if (rim) m.block([x - .48, x + .48, z - .48, z + .48], y, [x - .38, x + .38, z - .38, z + .38], deck - .75, stone, 'fblr'); else post(m, [x, z], y, deck - .75, .48, '#b5af9f', { top: .38 });
  }));
  // 마루 밑 틀과 우물마루, 둘레 난간.
  m.leaf(north(0), [[-X, deck - .5, 0], [X, deck - .5, 0], [X, deck - .5, 0.01], [-X, deck - .5, .01]], '#4f7a66');
  flat(m, [[-X, deck - .5, -Z], [X, deck - .5, -Z], [X, deck - .5, Z], [-X, deck - .5, Z]], '#4d7565'); flat(m, [[-X, deck, -Z], [X, deck, -Z], [X, deck, Z], [-X, deck, Z]], '#7a5d42');
  for (const [f, w] of [[south(Z), X], [north(-Z), X], [east(X), Z], [west(-X), Z]]) { const at = (a, b, y0, y1, d, hex) => flat(m, [m.on(f, a, y0, d), m.on(f, b, y0, d), m.on(f, b, y1, d), m.on(f, a, y1, d)], hex); at(-w - .2, w + .2, deck - .78, deck - .3, .3, PAINT.beam); railing(m, f, -w - .55, w + .55, deck + .05, .55, PAINT, { h: 1, pitch: 1.6 }); }
  hall(m, { y: deck, beasts: 11, pitch: .62, levels: [{ bays: [xb, zb], h: 4.3, r: .27, base: false, fill: ['o', 'o', 'o', 'o'], eave: 2.95, bracket: { kind: 'ik', height: .95, out: .75, tiers: 2 } }], roof: { rise: 8.8, gable: .55, curl: 1, sweep: .6, eagle: 1.9, crest: 1 } });
  // 기둥 사이 위쪽을 두르는 낙양각.
  if (m.fine) for (const [f, us] of [[south(Z), xs], [north(-Z), xs], [east(X), zs], [west(-X), zs]]) for (let i = 1; i < us.length; i++) { const a = us[i - 1] + .27, b = us[i] - .27, t = deck + 3.88; for (const [u, s] of [[a, 1], [b, -1]]) flat(m, [m.on(f, u, t, .02), m.on(f, u + s * 1.5, t, .02), m.on(f, u + s * .7, t - .34, .02), m.on(f, u + s * .22, t - 1.1, .02), m.on(f, u, t - 1.5, .02)], PAINT.arm); }
  plaque(m, south(Z), 0, deck + 4.55, .75, 3.6, 1.35, '慶會樓');
  return m.build('gyeonghoeru');
}

/** 사정전: 정면 5칸 측면 3칸, 다포 팔작. */
export const sajeongjeon = building('sajeongjeon', { y: 1, rim: [1.7, 2, 1.7], steps: [['s', 0, 1.2], ['s', -5.4, 1.2], ['s', 5.4, 1.2], ['n', 0, 1.2]], beasts: 7, pitch: .5, plate: ['思政殿', 2.5, .9],
  levels: [{ bays: [[3.7, 3.7, 4.2, 3.7, 3.7], [3.9, 4.8, 3.9]], h: 4, r: .28, fill: ['d', 'd', 'd', 'd'], leaves: 4, transom: .7, eave: 2.2, bracket: { height: 1.1, out: .95, tiers: 2, between: [[2, 2, 2], [2, 2]] } }], roof: { rise: 6.4, gable: .55, curl: .8, sweep: .45, eagle: 1.4, crest: .8 } });
const side = { y: .9, rim: [1.2, 1.3, 1.2], white: false, pitch: .46, dragon: .6, roof: { rise: 4.4, gable: .55, curl: .55, sweep: .3, eagle: .9, crest: .5, crestWide: .34 } };
/** 천추전·만춘전: 정면 6칸 측면 4칸. */
export const cheonchujeon = building('cheonchujeon', { ...side, steps: [['s', 1.3, 1.1]], levels: [ik(same(6, 2.65), [1.7, 3.2, 3.2, 1.7], { fill: ['dodood', 'dsddsd', 'sdds', 'sdds'] })], porch: [['s', 0, 6, 1.7, 'd']] });
/** 연생전·경성전: 정면 7칸 측면 4칸. */
export const yeonsaengjeon = building('yeonsaengjeon', { ...side, white: true, beasts: 5, steps: [['s', 0, 1.2]], levels: [ik([2.35, 2.35, 2.35, 2.6, 2.35, 2.35, 2.35], [1.7, 3.1, 3.1, 1.7], { fill: ['doooood', 'dsdddsd', 'sdds', 'sdds'] })], porch: [['s', 0, 7, 1.7, 'd']] });
/** 응지당·연길당: 정면 4칸 측면 3칸. */
export const eungjidang = building('eungjidang', { ...side, y: .8, steps: [['s', 0, 1]], levels: [ik([2.9, 2.9, 2.9, 2.9], [1.6, 2.9, 2.5], { fill: ['dood', 'dssd', 'sds', 'sds'], h: 3.1 })], roof: { ...side.roof, rise: 3.7 }, porch: [['s', 0, 4, 1.6, 'd']] });
/** 흠경각·함원전: 정면 6칸 측면 4칸. */
export const heumgyeonggak = building('heumgyeonggak', { ...side, white: true, steps: [['s', 0, 1.4]], levels: [ik(same(6, 2.85), [1.8, 3.2, 3.2, 1.8], { fill: ['dooood', 'dsddsd', 'sdds', 'sdds'] })], porch: [['s', 0, 6, 1.8, 'd']] });
/** 강녕전: 정면 11칸 측면 5칸, 용마루 없는 지붕, 앞 월대. */
export const gangnyeongjeon = building('gangnyeongjeon', { y: 1.25, rim: [1.7, 1.7, 1.7], steps: [['s', -13, 1.2], ['s', 13.4, 1.2]], beasts: 7, pitch: .56, plate: ['康寧殿', 2.7, .95],
  levels: [ik([2.7, 3.2, 3.4, 3.4, 3.7, 4.2, 3.7, 3.4, 3.4, 3.2, 2.7], [2.4, 3.4, 3.5, 3.4, 2.4], { h: 3.9, r: .25, fill: ['ddddooodddd', 'ddsdddddsdd', 'dsdsd', 'dsdsd'], eave: 1.95, bracket: { height: .75, out: .6 } })], roof: { rise: 6.3, gable: .58, curl: .8, sweep: .45, crest: .75, bare: true }, porch: [['s', 4, 7, 2.4, 'd']],
  more(m, y, X, Z) { const z0 = Z + 1.6, z1 = Z + 10; terrace(m, [-6.3, 7.1, z0, z1], -.8, y); stairs(m, south(z1 + .1, .4), -1.9, 1.9, y, 0, { path: .9 }); for (const f of [east(7.2, z0 + 4.4), west(-6.4, z0 + 4.4)]) stairs(m, f, -1.1, 1.1, y, 0, { curb: .3 }); } });
/** 교태전: 정면 9칸 측면 4칸, 용마루 없는 지붕. */
export const gyotaejeon = building('gyotaejeon', { y: 1.1, rim: [1.4, 1.7, 1.4], steps: [['s', 0, 2.2, 0, { path: .9 }]], beasts: 5, pitch: .52, plate: ['交泰殿', 2.5, .9],
  levels: [ik([2.8, 3.1, 3.1, 3.3, 3.7, 3.3, 3.1, 3.1, 2.8], [2.3, 3.7, 3.7, 2.3], { h: 3.7, r: .24, fill: ['dddoooddd', 'ddsdddsdd', 'dsdd', 'dsdd'], eave: 1.8, bracket: { height: .7, out: .55 } })], roof: { rise: 5.6, gable: .58, curl: .7, sweep: .4, crest: .7, bare: true }, porch: [['s', 3, 6, 2.3, 'd']] });

/** 교태전을 두르는 행각과 양의문. */
export function gyotaeWings(lib, place) {
  const m = new Mason(lib, place), o = { eave: .95, h: 2.9, rise: 1.9, bay: 3 };
  cloister(m, [[-14.6, -152.6, .35], [-25, -152.6, .35], [-24.8, -129.4, -.2], [-4.2, -129.4, -.2]], { ...o, half: 3.6, left: ['sd', 'sd', 'sds'], right: ['sds', 'b', 'sdb'], closed: [false, false] });
  cloister(m, [[8, -129.4, -.2], [28, -129.4, -.2], [28.2, -157.2, .4]], { ...o, half: 3.7, left: ['sds', 'sd'], right: ['sdb', 'b'], closed: [false, true] });
  cloister(m, [[18.4, -153, .35], [25, -153, .35]], { ...o, half: 3.6, left: 'sd', right: 'sd', closed: [false, false] });
  const gate = nested(m, 1.9, -.1, -129.3); cloister(gate, [[-6.1, 0, 0], [6.1, 0, 0]], { ...o, half: 3.75, h: 3.6, rise: 2.2, left: 'o', right: 'spppps', bay: 2 }); plankGate(gate, -4, -.05, .4, 3.4, -.1); plankGate(gate, .05, 4, .4, 3.4, -.1);
  return m.build('gyotae-wings');
}
/** 건순각: 교태전 뒤로 이어진 ㄱ자 온돌채. */
export function geonsungak(lib, place) { const m = new Mason(lib, place); cloister(m, [[9.3, -160.2, .2], [9.3, -169.5, .4], [22.4, -169.5, .4]], { half: 3.6, eave: .95, h: 3, rise: 2, bay: 2.8, left: ['sd', 'sd'], right: ['sd', 'sdd'], closed: [false, true] }); return m.build('geonsungak'); }

/** 수정전: 정면 10칸 측면 4칸, 넓은 앞 월대. */
export const sujeongjeon = building('sujeongjeon', { y: 1.1, rim: [1.3, 1.4, 1.3], beasts: 5, pitch: .52, plate: ['修政殿', 2.4, .85],
  levels: [ik(same(10, 2.79), [2.7, 4.1, 4.1, 2.7], { h: 3.6, r: .23, fill: ['dooooooood', 'dsddddddsd', 'dssd', 'dssd'], eave: 1.6 })], roof: { rise: 5.6, gable: .58, curl: .75, sweep: .4, eagle: 1.2, crest: .7 }, porch: [['s', 0, 10, 2.7, 'd']],
  more(m, y, X, Z) { const z0 = Z + 1.3, z1 = Z + 9.8; terrace(m, [-8.8, 7.7, z0, z1], -.8, y); for (const [u, w] of [[-4.7, 1.1], [0, 1.7], [3.4, 1.1]]) stairs(m, south(z1 + .1, u), -w, w, y, 0, { curb: .25 }); for (const f of [east(7.8, z0 + 4), west(-8.9, z0 + 4)]) stairs(m, f, -1.3, 1.3, y, 0, { curb: .25 }); } });

/** 흥례문: 중층 우진각, 정면 3칸 측면 2칸. */
export function heungnyemun(lib, place) {
  const m = new Mason(lib, place), y = 1;
  terrace(m, [-9.6, 9.6, -5.7, 5.7], -1, y); for (const f of [south(5.8), north(-5.8)]) stairs(m, f, -7.3, 7.3, y, 0, { path: 1.6 });
  hall(m, { y, beasts: 7, pitch: .5, levels: [
    { bays: [[4.9, 5.6, 4.9], [3.8, 3.8]], h: 4.4, r: .29, fill: ['o', 'o', 'b', 'b'], eave: 2.35, bracket: { height: 1.15, out: 1, tiers: 2, between: [[2, 2], [2, 2]] }, roof: { run: 4.7, rise: 2.2, curl: .75, sweep: .45 } },
    { bays: [[3.8, 5.6, 3.8], [3, 3]], h: 1.8, r: .25, fill: ['w', 'w', 'w', 'w'], eave: 2.4, bracket: { height: 1.1, out: 1, tiers: 2, between: [[1, 2], [1, 1]] } }], roof: { rise: 5.6, gable: 1, hip: .95, curl: .85, sweep: .45, eagle: 1.4, crest: .8 } });
  if (m.fine) for (const [a, b] of [[-7.4, -3.1], [-2.5, 2.5], [3.1, 7.4]]) plankGate(m, a, b, y, y + 3.5);
  plaque(m, south(3.2), 0, 9.75, 1.4, 2.8, 1, '興禮門');
  return m.build('heungnyemun');
}
const big = { half: 4.85, h: 3.3, rise: 2.6 };
/** 흥례문 서행각과 유화문·기별청, 동행각과 덕양문. */
export function heungnyeWest(lib, place) { const m = new Mason(lib, place); cloister(m, [[-10.6, 176.3, 0], [-54.4, 176.3, 0], [-54.2, 120.5, 0]], { ...big, left: 'b', right: 'o', closed: [false, true] }); return m.build('heungnye-west'); }
export function heungnyeEast(lib, place) { const m = new Mason(lib, place); cloister(m, [[10.3, 176.6, 0], [53.7, 176.6, 0], [53.3, 94.3, .1]], { ...big, left: 'o', right: 'b', closed: [false, true] }); return m.build('heungnye-east'); }
export const yuhwamun = building('yuhwamun', { y: .8, rim: [1, 1.2, 1.2], steps: [['s', 0, 5.8], ['n', 0, 5.8]], beasts: 5, pitch: .46, levels: [ik([4.9, 5.4, 4.9], [4.1, 4.1], { h: 3.9, r: .24, fill: ['o', 'o', 'b', 'b'], eave: 1.8, bracket: { height: .7, out: .5 } })], roof: { rise: 4.7, gable: .55, curl: .7, sweep: .4, eagle: 1.1, crest: .65 }, more(m, y) { if (m.fine) for (const [a, b] of [[-7.4, -2.9], [-2.5, 2.5], [2.9, 7.4]]) plankGate(m, a, b, y, y + 3); } });
export const gibyeolcheong = building('gibyeolcheong', { y: .7, rim: [.6, .7, .7], steps: [['s', 0, 1]], white: false, pitch: .5, dragon: 0, levels: [ik([2.4, 2.6, 2.4], [2.6, 2.6], { h: 3, r: .18, fill: ['ddd', 's', 's', 's'], eave: 1.4, bracket: { height: .4, out: .3, tiers: 1 } })], roof: { rise: 3.1, gable: 0, over: 1.4, curl: .1, eagle: 0, crest: .45, crestWide: .34, down: .4 } });

/** 향오문: 강녕전 남행각의 문. 행각보다 지붕이 높다. */
export const hyangomun = building('hyangomun', { y: .5, rim: [0, .9, .9], steps: [['s', 0, 4.4, 0], ['n', 0, 4.4, 0]], pitch: .5, dragon: 0, levels: [ik([3.7, 4, 3.7], [2.4, 2.4], { h: 3.4, r: .2, fill: ['o', 'o', 's', 's'], eave: 1.2, bracket: { height: .45, out: .35, tiers: 1 } })], roof: { rise: 2.7, gable: 0, over: .7, curl: .1, eagle: 0, crest: .5, down: .4 }, more(m, y) { if (m.fine) for (const [a, b] of [[-5.4, -2.2], [-1.8, 1.8], [2.2, 5.4]]) plankGate(m, a, b, y, y + 2.6); } });

/** 자경전: ㄴ자로 꺾인 몸채와 앞으로 나온 청연루, 동쪽의 협경당. */
export function jagyeongjeon(lib, place) {
  const m = new Mason(lib, place), y = 1, body = { y, beasts: 0, pitch: .62, dragon: .7 }, roof = { rise: 5, gable: .58, curl: .55, sweep: .3, eagle: 0, crest: .6, crestWide: .38 };
  terrace(m, [-20.6, 9.6, -7, 5.4], -1, y); terrace(m, [-22, -10.6, -20.6, -5], -1, y); terrace(m, [9, 26.6, -4.4, 4.6], -1, y - .15); for (const u of [-6, .5]) stairs(m, south(5.5, u), -1.2, 1.2, y, 0, { curb: .25 });
  hall(nested(m, -5.4, 0, -.4), { ...body, levels: [ik([2.7, 2.9, 2.9, 2.9, 2.9, 2.9, 2.9, 2.9, 2.7], [2.1, 3.6, 3.4], { h: 3.5, fill: ['dddoooddd', 'dsdddsddd', 's', 's'], eave: 1.6 })], roof });
  hall(nested(m, -16.3, 0, -8.2, -Math.PI / 2), { ...body, levels: [ik([3.2, 3.2, 3.2, 3.2, 3.2], [3.6, 3.6], { h: 3.5, fill: ['dsdsd', 'dsdds', 'sd', 'sd'], eave: 1.6 })], roof: { ...roof, rise: 4.8 } });
  // 청연루: 돌기둥 위 누마루.
  const pav = nested(m, 7.6, 0, 7); hall(pav, { ...body, levels: [ik([4.4], [3, 3], { h: 3.3, fill: ['d', 'o', 'dd', 'dd'], eave: 1.35 })], roof: { ...roof, rise: 3.7 } }); const stone = m.finish('stone', '#bdb7aa', .3, .4); for (const x of [-2.2, 2.2]) for (const z of [-3, 0, 3]) pav.box(x - .28, x + .28, -1, y - .3, z - .28, z + .28, stone, 'fblr'); pav.box(-2.6, 2.6, y - .4, y, -3.4, 3.4, m.finish('wood', '#7a5d42', .3, .3), 'fblru'); for (const [f, w] of [[south(3), 2.2], [east(2.2), 3], [west(-2.2), 3]]) railing(pav, f, -w - .2, w + .2, y, .4, PAINT, { h: .6 });
  hall(nested(m, 18, 0, .1), { ...body, y: y - .15, levels: [ik(same(6, 2.5), [2.2, 4], { h: 3.2, fill: ['ddoodd', 'dsddsd', 's', 's'], eave: 1.5 })], roof: { ...roof, rise: 4.3 } });
  // 마루 안쪽 창호와 현판.
  if (m.fine) for (const [x0, x1, z] of [[-9.6, -.9, 1.6], [15.5, 20.5, 1]]) m.leaf(south(z), [[x0, y, 0], [x1, y, 0], [x1, y + 3.1, 0], [x0, y + 3.1, 0]], '#77705f');
  plaque(m, south(4.4), -5.4, y + 3.45, .6, 2.3, .85, '慈慶殿');
  return m.build('jagyeongjeon');
}
export function jagyeongYard(lib, place) { const m = new Mason(lib, place), o = { half: 3.5, eave: .95, h: 2.9, rise: 1.9, bay: 3 }; cloister(m, [[-23.5, 7.4, .3], [-23.5, 27.2, -.3], [26.6, 27.2, -.3], [26.6, 8.8, .3]], { ...o, left: ['sd', 'sddsd', 'sd'], right: ['b', 'bbsb', 'b'] }); const gate = nested(m, -3, -.3, 27.2); cloister(gate, [[-3.4, 0, 0], [3.4, 0, 0]], { ...o, half: 3.7, h: 3.6, bay: 3.4, left: 'p', right: 'p' }); return m.build('jagyeong-yard'); }

/** 향원정: 연못 가운데 둥근 섬 위 육모 이층 정자와 북쪽 나무다리(취향교). */
export function hyangwonjeong(lib, place) {
  const m = new Mason(lib, place), y = .8, grass = m.finish('stone', '#7f8464', .5, .6), stone = m.finish('stone', '#bdb7aa', .3, .4), ring = (r, y0, y1, n, fin, squash = 1) => { const p = range(n, i => { const a = i * 2 * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r * squash]; }); m.poly(p.map(([x, z]) => [x, y1, z]), fin, [0, 1, 0]); p.forEach(([x, z], i) => { const [u, v] = p[(i + 1) % n]; m.poly([[x, y0, z], [u, y0, v], [u, y1, v], [x, y1, z]], stone, [x + u, 0, z + v]); }); };
  const n = m.fine ? 28 : 10; ring(13.8, -2.6, -.5, n, grass, 1.03); ring(9.6, -.6, .1, n, grass, 1.02); ring(7, 0, .45, 6, stone); ring(5, .4, y, 6, stone);
  pavilion(m, { sides: 6, radius: 3.55, y, beasts: 0, white: true, levels: [
    { h: 3.15, r: .17, fill: 'd', leaves: 4, sill: .3, inset: .12, floor: .85, eave: 1.35, bracket: { height: .55, out: .35, tiers: 2 }, roof: { run: 2.1, rise: 1.15, curl: .45, sweep: .2 } },
    { h: 2.5, r: .16, fill: 'd', leaves: 4, sill: 0, inset: .12, floor: .7, eave: 1.4, bracket: { height: .55, out: .35, tiers: 2 } }], roof: { rise: 3.2, curl: .5, sweep: .22 }, finial: 1.7 });
  for (const [f, u] of [[south(9.7, 0), 1.3]]) stairs(m, f, -u, u, .1, -.6, { curb: .25 });
  // 취향교: 흰 난간의 무지개 나무다리.
  const wood = '#d9d6cc', len = 32, a = 11.6 * Math.PI / 180, dir = [Math.sin(a), -Math.cos(a)], from = [3.9, -9.8], half = 1.35, k = m.fine ? 16 : 4, at = (t, s, up) => [from[0] + dir[0] * len * t - dir[1] * s, -.35 + 1.35 * Math.sin(Math.PI * t) + up, from[1] + dir[1] * len * t + dir[0] * s];
  for (let i = 0; i < k; i++) { const [p, q] = [i / k, (i + 1) / k]; flat(m, [at(p, -half, 0), at(p, half, 0), at(q, half, 0), at(q, -half, 0)], wood); for (const s of [-half, half]) { flat(m, [at(p, s, -.45), at(q, s, -.45), at(q, s, .05), at(p, s, .05)], '#c9c5b8'); flat(m, [at(p, s, .82), at(q, s, .82), at(q, s, .95), at(p, s, .95)], wood); if (m.fine) { flat(m, [at(p, s, .4), at(q, s, .4), at(q, s, .48), at(p, s, .48)], wood); for (const t of [p, (p + q) / 2]) { const e = .06 / len; flat(m, [at(t - e, s, 0), at(t + e, s, 0), at(t + e, s, 1.02), at(t - e, s, 1.02)], wood); } } } if (m.fine && i % 3 === 1) for (const s of [-half + .1, half - .1]) { const [x, , z] = at(p, s, 0); m.box(x - .14, x + .14, -3, -.2, z - .14, z + .14, stone, 'fblr'); } }
  return m.build('hyangwonjeong');
}
/** 동십자각: 모서리 궁장이 헐려 길 가운데 홀로 선 망루. 돌로 쌓은 네모난 대 위 사모지붕 한 칸 집. */
export function dongsipjagak(lib, place) {
  const m = new Mason(lib, place), top = 4.6, stone = m.finish('stone-large', '#c0b9aa', .35, .5);
  m.block([-4.7, 4.7, -4.7, 4.7], -.6, [-4.4, 4.4, -4.4, 4.4], top, stone, 'fblrt'); if (m.fine) m.box(-4.6, 4.6, top - .32, top, -4.6, 4.6, m.finish('stone', '#c9c3b5', .25, .35), 'fblrtu');
  const brick = m.finish('long-brick', '#7d6f63', .4, .4), cap = m.finish('stucco', '#6c7072', .4, .5); for (const f of [south(4.35), north(-4.35), east(4.35), west(-4.35)]) { const w = 4.35; m.slab(f, -w, w, top, top + 1.05, -.42, 0, brick, 'fb'); m.slab(f, -w - .08, w + .08, top + 1.05, top + 1.25, -.5, .08, cap, 'fbtu'); if (m.fine) for (let u = -w + 1.1; u < w - .6; u += 2.15) m.leaf(f, [[u, top + .45, .02], [u + .3, top + .45, .02], [u + .3, top + .78, .02], [u, top + .78, .02]], '#2c2723'); }
  hall(m, { y: top + .15, beasts: 5, pitch: .4, levels: [ik([1.5, 2.4, 1.5], [1.5, 2.4, 1.5], { h: 2.5, r: .17, fill: ['ooo', 'ooo', 'ooo', 'ooo'], leaves: 2, transom: 0, eave: 1.25, bracket: { height: .5, out: .35 } })], roof: { rise: 3, gable: 1, hip: .98, curl: .5, sweep: .28, eagle: 0, crest: .5, crestWide: .34 } });
  if (m.fine) for (const [f, s] of [[south(1.2), 1], [north(-1.2), 1], [east(1.2), 1], [west(-1.2), 1]]) m.leaf(f, [[-1.2 * s, top + .15, 0], [1.2, top + .15, 0], [1.2, top + 2.6, 0], [-1.2, top + 2.6, 0]], '#5f8873');
  const knob = [[0, .42], [.3, .5], [.5, .24], [.85, .42], [1.15, .14], [1.5, .05]], peak = top + .15 + 2.5 + .22 + .5 + 3; knob.slice(1).forEach(([y, r], i) => post(m, [0, 0], peak + knob[i][0] - .2, peak + y - .2, knob[i][1], PAINT.ridge, { top: r, sides: m.fine ? 8 : 4 }));
  return m.build('dongsipjagak');
}
/** 신무문: 홍예를 튼 석축 위 단층 우진각 문루. */
export function sinmumun(lib, place) { return gateTower(lib, place, { name: 'sinmumun', half: 7.6, deep: 4.3, tall: 5.6, arch: 1.9, rise: 4.3, bays: [[3.6, 4, 3.6], [2.6, 2.6]], text: '神武門' }); }
/** 석축과 홍예 위에 문루를 얹은 성문. */
export function gateTower(lib, place, { name, half, deep, tall, arch, rise, bays, text, beasts = 5, h = 2.7, fill = ['o', 'o', 'o', 'o'], roof = {}, color = '#c0b9aa', parapet = '#7d6f63', slope = .3, plate }) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', color, .35, .5), dark = m.finish('stone', '#8f887b', .4, .6), spring = rise - arch, k = m.fine ? 10 : 4, hole = [[-arch, -1], ...range(k + 1, i => { const a = Math.PI - Math.PI * i / k; return [Math.cos(a) * arch, spring + Math.sin(a) * arch]; }), [arch, -1]];
  for (const s of [1, -1]) { const f = face(0, s * deep, 0, s), rim = hole.map(([u, y]) => [u, y]); // 홍예 둘레를 부채꼴로 채운다.
    const quad = (a, b, c, d) => m.sheet(f, [a, b, c, d], stone); quad([-half, -1, slope], [-arch, -1, slope], [-arch, tall, 0], [-half, tall, 0]); quad([arch, -1, slope], [half, -1, slope], [half, tall, 0], [arch, tall, 0]);
    for (let i = 1; i < rim.length - 2; i++) { const [p, q] = [rim[i], rim[i + 1]]; if (Math.abs(p[0] - q[0]) > 1e-3) m.sheet(f, [[p[0], p[1], .02], [q[0], q[1], .02], [q[0], tall, 0], [p[0], tall, 0]], stone); }
    if (m.fine) { const o = 1 + .55 / arch; for (let i = 1; i < rim.length - 2; i++) { const [p, q] = [rim[i], rim[i + 1]], out = ([u, y]) => [u * o, spring + (y - spring) * o]; m.sheet(f, [[...p, .12], [...q, .12], [...out(q), .12], [...out(p), .12]], m.finish('stone', '#cbc4b5', .2, .3)); } } }
  for (const s of [1, -1]) m.sheet(face(s * half, 0, s, 0), [[-deep, -1, 0], [deep, -1, 0], [deep, tall, 0], [-deep, tall, 0]], stone);
  for (let i = 0; i < hole.length - 1; i++) { const [p, q] = [hole[i], hole[i + 1]]; m.poly([[p[0], p[1], deep], [q[0], q[1], deep], [q[0], q[1], -deep], [p[0], p[1], -deep]], dark, [-(p[0] + q[0]) || .01, -(p[1] + q[1]) / 2 + spring - .5, 0]); }
  if (m.fine) for (const [a, b] of [[-arch, -.04], [.04, arch]]) m.leaf(south(0), [[a, 0, 0], [b, 0, 0], [b, rise, 0], [a, rise, 0]], '#7e3428');
  m.poly([[-half, tall, -deep], [half, tall, -deep], [half, tall, deep], [-half, tall, deep]], dark, [0, 1, 0]);
  const brick = m.finish('long-brick', parapet, .4, .4), cap = m.finish('stucco', '#6c7072', .4, .5); for (const f of [south(deep - .02), north(-deep + .02)]) { m.slab(f, -half, half, tall, tall + 1, -.4, 0, brick, 'fb'); m.slab(f, -half, half, tall + 1, tall + 1.2, -.48, .08, cap, 'fbtu'); }
  hall(m, { y: tall + .15, beasts, pitch: .44, levels: [ik(bays[0], bays[1], { h, r: .2, fill, eave: 1.5, transom: 0, leaves: 2, bracket: { height: .5, out: .38 } })], roof: { rise: 3.6, gable: 1, hip: .95, curl: .6, sweep: .35, eagle: 1, crest: .6, crestWide: .36, ...roof } });
  if (text) plaque(m, south(bays[1].reduce((a, b) => a + b) / 2), 0, tall + .15 + h - .05, .5, plate?.[0] ?? 2, plate?.[1] ?? .75, text);
  return m.build(name);
}

/** 집옥재: 벽돌 옆벽과 맞배지붕의 이층 서재. 왼쪽(서) 팔우정, 오른쪽(동) 협길당으로 유리문 복도가 이어진다. */
export function jibokjae(lib, place) {
  const m = new Mason(lib, place), y = 1.5, brick = m.finish('long-brick', '#8a7a6a', .35, .35), X = 7.3, Z = 5.1;
  terrace(m, [-9.2, 10.9, -6.2, 10.2], -1, y - .25); terrace(m, [-8.4, 8.4, -5.8, 6.2], y - .3, y); stairs(m, south(10.3, .9), -3.3, 3.3, y - .25, 0, { path: 2 }); balustrade(m, [[-2.9, 9.9], [-8.9, 9.9], [-8.9, 6.4]], y - .25, { pitch: 2.2 }); balustrade(m, [[4.7, 9.9], [10.6, 9.9], [10.6, 6.4]], y - .25, { pitch: 2.2 });
  hall(m, { y, pitch: .46, dragon: .8, levels: [{ bays: [[2.7, 2.9, 3.4, 2.9, 2.7], [2.2, 2.9, 2.9, 2.2]], h: 4.5, r: .24, fill: ['f', 's', 's', 's'], leaves: 4, transom: 1, eave: 1.5, bracket: { height: .95, out: .8, tiers: 2, between: [[1, 1, 2], [0, 0]] } }], roof: { rise: 4.7, gable: 0, over: 1.4, curl: .15, sweep: .1, eagle: 1.3, crest: .8, board: 'brick', down: .2 } });
  for (const s of [1, -1]) { const f = face(s * X, 0, s, 0); m.slab(f, -Z - .3, Z + .3, y - .1, y + 5.7, 0, .42, brick, 'flrt'); if (m.fine) for (const u of [-2.3, 2.3]) for (const [r, w, hex] of [[1, .45, '#cfc7b4'], [.8, .47, '#5f8873']]) m.leaf(f, range(16, i => [u + Math.cos(i * Math.PI / 8) * r, y + 3.4 + Math.sin(i * Math.PI / 8) * r, w]), hex); }
  m.slab(north(-Z), -X, X, y, y + 4.3, 0, .32, brick, 'f');
  cloister(m, [[-7.6, 2.8, .6], [-13.2, 2.8, .6]], { half: 1.9, eave: .5, h: 2.7, rise: 1.1, bay: 2.7, left: 'd', right: 'd', closed: [false, false] }); cloister(m, [[7.6, 3, .6], [12.6, 3, .6]], { half: 1.7, eave: .5, h: 2.7, rise: 1, bay: 2.4, left: 'd', right: 'd', closed: [false, false] });
  plaque(m, south(Z), 0, y + 4.15, .5, .85, 2.1, '集玉齋', { vertical: true });
  return m.build('jibokjae');
}
/** 팔우정: 집옥재 서쪽의 팔모 이층 정자. */
export function parujeong(lib, place) { const m = new Mason(lib, place), stone = m.finish('stone', '#bdb7aa', .3, .4), p = range(8, i => { const a = (i + .5) * Math.PI / 4; return [Math.cos(a) * 3.2, Math.sin(a) * 3.2]; }); for (const [x, z] of p) m.box(x - .2, x + .2, -1, 2.2, z - .2, z + .2, stone, 'fblr'); terrace(m, [-3.9, 3.9, -3.9, 3.9], -1, .4);
  pavilion(m, { sides: 8, radius: 3.2, y: 2.4, levels: [{ h: 3.3, r: .15, fill: 'd', leaves: 2, sill: .22, transom: .5, floor: .3, eave: 1.35, bracket: { height: .6, out: .4, tiers: 2 } }], roof: { rise: 3.3, curl: .45, sweep: .15 }, finial: 1.6 }); return m.build('parujeong'); }
/** 협길당: 집옥재 동쪽의 ㄱ자 온돌집. */
export function hyeopgildang(lib, place) {
  const m = new Mason(lib, place), y = 1.1, body = { y, white: true, pitch: .46, dragon: .6, beasts: 0 }, roof = { rise: 3.6, gable: .55, curl: .45, sweep: .25, eagle: 0, crest: .45, crestWide: .32 };
  terrace(m, [-7.7, 7.7, -4.1, 4.2], -1, y); terrace(m, [.4, 7.9, -10.2, -3.6], -1, y); stairs(m, south(4.3), -1.1, 1.1, y, 0, { curb: .25 });
  hall(m, { ...body, levels: [ik([2.1, 2.2, 2.3, 2.3, 2.2, 2.1], [1.7, 2.8, 1.7], { h: 3, r: .17, fill: ['ddooood'.slice(0, 6), 'dsddsd', 'dsd', 'dsd'], leaves: 2, eave: 1.4, bracket: { height: .45, out: .3 } })], roof });
  hall(nested(m, 4.1, 0, -5.4, Math.PI / 2), { ...body, levels: [ik([2.4, 2.4, 2.4], [2.6, 2.6], { h: 3, r: .17, fill: ['dsd', 'sds', 'sd', 'sd'], leaves: 2, eave: 1.4, bracket: { height: .45, out: .3 } })], roof: { ...roof, rise: 3.4 } });
  if (m.fine) m.leaf(south(1.4), [[-2.3, y, 0], [4.6, y, 0], [4.6, y + 2.7, 0], [-2.3, y + 2.7, 0]], '#77705f');
  return m.build('hyeopgildang');
}
