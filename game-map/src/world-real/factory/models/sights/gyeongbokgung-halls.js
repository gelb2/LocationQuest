// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 경복궁의 편전과 침전, 흥례문. 전각은 원점이 평면의 가운데이고, 행각은 근정전 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { balustrade, building, pane, cloister, hall, nested, PAINT, pavilion, plaque, railing, range, stairs, terrace } from './parts-palace.js';
import { fireboxWall } from './stone-palace.js';
import { libraryWall } from './library-palace.js';
import { finial } from './roof-palace.js';
import { plankGate, threeGates } from './gyeongbokgung.js';

const south = (z, ox = 0) => face(ox, z, 0, 1), north = (z, ox = 0) => face(ox, z, 0, -1), east = (x, oz = 0) => face(x, oz, 1, 0), west = (x, oz = 0) => face(x, oz, -1, 0);
/** 침전과 편전에 두루 쓰는 이익공 한 층. */
const ik = (front, side, o = {}) => ({ bays: [front, side], h: 3.4, r: .2, leaves: 4, transom: .55, eave: 1.7, ...o, bracket: { kind: 'ik', height: .6, out: .45, tiers: 2, ...o.bracket } });
const same = (n, w) => range(n, () => w);

// 고종 연간 『궁궐지』의 칸 치수는 한 자를 306mm로 환산한다. 항공 사진에 맞춘 기단과 처마 끝은 따로 둔다.
const baysInJa = (...widths) => widths.map(n => n * .306);

/** 사정전. 가운데 칸은 네 면 모두 열여덟 자로 넓고 공포가 기둥 사이에 둘씩 들어간다. */
export const sajeongjeon = building('sajeongjeon', {
  y: 1, rim: [2.326, 2.486, 2.186], terrace: { courses: 3 }, beasts: 7, pitch: .5,
  steps: [['s', 0, 1.2, -.13], ['s', -5.4, 1.2, -.12, { curb: 0 }], ['s', 5.4, 1.2, -.14, { curb: 0 }], ['n', 0, 1.2, .23, { foot: .08 }]],
  plate: ['思政殿', 2.5, .9, { y: 5.98 }],
  levels: [{
    bays: [baysInJa(10, 10, 18, 10, 10), baysInJa(10, 18, 10)], h: 4.59, r: .28, roundBase: true,
    fill: ['d', 'd', 'd', 'd'], leaves: 4, transom: .7, eave: 2.2,
    bracket: { height: 1.1, out: .95, tiers: 2, between: [[1, 1, 2], [1, 2]] },
  }],
  roof: { X: 12.65, Z: 9.45, rise: 6.4, ridgeLength: 16.4, gableDepth: 10.8, curl: .8, sweep: .45, eagle: 1.4, crest: .8 },
});
const side = { y: .9, rim: [1.2, 1.3, 1.2], white: false, pitch: .46, dragon: .6, roof: { rise: 4.4, gable: .55, curl: .55, sweep: .3, eagle: .9, crest: .5, crestWide: .34 } };
/** 편전의 좌우 온돌채. 천추전 서쪽 대청 앞에 놓인 계단과 만춘전의 대칭 관계를 지킨다. */
function council(name, east) {
  const hearths = east ? [.38, [.37, .38], [-2.35, 2.35]] : [.37, .37, [-2.28, 1.93]];
  const ends = 1.92, bays = [ends, 2.79, 2.79, 2.79, 2.79, ends];
  return building(name, {
    ...side, terrace: { hearths: { e: hearths, w: hearths } },
    roof: { ...side.roof, rise: 4.12, ridgeLength: east ? 13 : 12.8, gableDepth: east ? 6.6 : 7, eagle: 0, variant: east ? 'tile' : 'head' }, dragon: 0, steps: [['s', east ? 1.395 : -1.395, 1.08, -.06]],
    levels: [ik(bays, [1.83, 2.75, 2.75, 1.83], { square: true, fill: ['dooood', 'dsddsd', 'sdds', 'sdds'], eave: 1.43 })],
    porch: [['s', 1, 5, 1.83, 'd']],
    more(m, y, X, Z) {
      veranda(m, y, -X + ends, X - ends, Z, 1.83);
    },
  });
}

function veranda(m, y, a, b, z, depth) {
  const plank = m.finish('wood', '#876544', .27, .28);
  m.box(a, b, y + .02, y + .22, z - depth, z + .13, plank, 'flrt');
  if (m.fine) for (let x = a + .4; x < b; x += .4) {
    m.poly([[x, y + .228, z - depth], [x + .015, y + .228, z - depth], [x + .015, y + .228, z], [x, y + .228, z]], plank, [0, 1, 0], { shade: .45 });
  }
}
export const cheonchujeon = council('cheonchujeon', false);
export const manchunjeon = council('manchunjeon', true);

/** 강녕전 양옆 소침. 남쪽 두 칸과 북쪽 세 칸 사이에 두 칸 대청이 놓인다. */
function bedchamber(name, westFacing) {
  const front = [1.87, 2.22, 2.7, 2.7, 2.22, 2.22, 1.87];
  // 서향인 연생전은 모형의 +x, 동향인 경성전은 -x가 남쪽이다.
  if (westFacing) front.reverse();
  const centre = (westFacing ? 1 : -1) * 2.22 / 2;
  return building(name, {
    ...side, terrace: { hearths: { s: [.38, .38, [-6.58, -4.64, -2.65, 4.9, 6.74].map(u => westFacing ? u : -u)] } },
    white: true, beasts: 5, roof: { ...side.roof, ridgeLength: 14.7, gableDepth: 8 }, steps: [['s', centre, 1.13]],
    levels: [ik(front, [1.64, 2.73, 2.73, 1.64], { square: true, fill: ['doooood', 'dsdddsd', 'sdds', 'sdds'], eave: 1.48 })],
    porch: [['s', 1, 6, 1.64, 'd']],
    more(m, y, X, Z) { veranda(m, y, -X + 1.87, X - 1.87, Z, 1.64); },
  });
}
export const yeonsaengjeon = bedchamber('yeonsaengjeon', true);
// 월대 앞은 장대석으로 닫고 아궁이를 방 아래의 돌 한 단으로 물린다.
// 입구 크기는 경복궁 온돌방 조사표, 바깥의 연한 덮개와 대청의 주춧돌은 동쪽 사진을 따른다.
function chamberStones(m, y, x, z, centres) {
  const wall = m.finish('stone-large', '#aaa397'), stone = m.finish('stone', '#b5aea2');
  const f = south(z + .32), top = y + .536;
  if (m.fine) {
    fireboxWall(m, f, -x - .213, x + .213, y, top, wall, stone, [.38, .38, centres]);
    for (const u of centres) {
      pane(m, f, u - .183, u + .183, y + .087, y + .449, -.131, '#827f75');
      pane(m, f, u - .061, u + .061, y + .302, y + .334, -.12, '#3d3a36');
    }
    for (const u of [-x, -6.125, -3.675, -1.225, 1.225, 3.675, 6.125, x]) {
      m.slab(f, u - .245, u + .245, y, top, -.106, .047, stone, 'flr');
    }
  } else m.slab(f, -x - .213, x + .213, y, top, -.11, 0, wall, 'f');
  m.slab(f, -x - .213, x + .213, top, top + .046, -.287, .06, stone, 'flrt');
}

// 경성전. 동쪽으로 보이는 대청 두 칸만 안으로 물린다. 현판은 건물의 중심, 계단은 대청의 중심을 따른다.
const chamberBays = [1.54, 2.45, 2.45, 2.45, 2.45, 2.45, 1.54];
export const gyeongseongjeon = building('gyeongseongjeon', {
  ...side, y: 1.114, rim: [1.43, 1.48, 1.45], white: true, beasts: 5, pitch: .352,
  terrace: { courses: 2, cap: .245, courseHeight: .427 },
  steps: [['s', -1.225, 2.382, -.019, { count: 4, tread: .353, curb: 0 }]],
  levels: [ik(chamberBays, [1.64, 2.73, 2.73, 1.64], {
    h: 3.406, square: true, fill: ['hhoohhd', 'dsdddsd', 'sdds', 'sdds'], eave: 1.846, drop: .495,
    leaves: 4, transom: .412, sill: .215,
  })],
  porch: [['s', 2, 4, 1.64, 'd']],
  roof: { ...side.roof, X: 10.744, Z: 6.64, rise: 3.954, bend: .581, ridgeLength: 14.435, gableDepth: 8,
    curl: 1.113, sweep: .351, crest: .432, eagle: .722 },
  plate: ['慶成殿', 2.013, .834, { y: 4.451, w: 1.093, ink: '#e4b75d', board: '#40261d', thick: .094 }],
  paint: { post: '#794d44', door: '#7b7058', lattice: '#776e58', paper: '#bdbba4', panel: '#80775f', sillPanel: '#ac9b7a', railHeight: 1.049 },
  more(m, base, half, z) {
    veranda(m, base + .461, -3.675, 1.225, z + .246, 1.886);
    chamberStones(m, base, half, z, [-6.74, -4.9, 2.65, 4.64, 6.58]);
  },
});

/** 두 당 모두 동쪽 대청과 서쪽 온돌방을 둔다. 너비와 계단 중심은 항공 사진의 처마와 디딤돌에서 읽었다. */
function smallResidence(name, front, centre, ridgeLength, gableDepth) {
  return building(name, {
    ...side, y: .8, terrace: { cap: .135, hearths: { w: [.39, .39, [-1.66, 1.14]] } },
    steps: [['s', centre, .95]], dragon: 0, roof: { ...side.roof, rise: 3.7, ridgeLength, gableDepth, eagle: 0 },
    levels: [ik(front, [1.53, 2.9, 2.42], { fill: ['ddoo', 'ddss', 'ods', 'sds'], h: 3.1, eave: 1.36 })],
    porch: [['s', 2, 4, 1.53, 'd']],
    more(m, y, X, Z) { veranda(m, y, -X + front[0] + front[1], X, Z, 1.53); },
  });
}
export const eungjidang = smallResidence('eungjidang', [2.52, 2.54, 2.76, 2.76], 2.4, 10.1, 6.4);
export const yeongildang = smallResidence('yeongildang', [2.54, 2.54, 2.8, 2.8], 1.68, 9.9, 6.3);

/** 흠경각과 함원전. 함원전은 툇간이 더 좁고 동쪽 교태전 행각으로 이어진다. */
function westernHouse(name, outer, depth, square, ridgeLength, gableDepth) {
  const spacing = square ? 2.48 : 2.62, hearths = [.39, .39, [-spacing, 0, spacing]];
  const front = [outer, 3, 3.15, 3.15, 3, outer];
  return building(name, {
    ...side, terrace: { hearths: { e: hearths, w: hearths } },
    white: true, roof: { ...side.roof, ridgeLength, gableDepth }, steps: [['s', 0, 1.4, square ? -.08 : -.03]],
    levels: [ik(front, [depth, 3, 3, depth], { square, fill: ['dooood', 'dsddsd', 'sdds', 'sdds'], eave: 1.49 })],
    porch: [['s', 1, 5, depth, 'd']],
    more(m, y, X, Z) { veranda(m, y, -X + outer, X - outer, Z, depth); },
  });
}
export const heumgyeonggak = westernHouse('heumgyeonggak', 2.26, 1.83, true, 14.4, 7.8);
export const hamwonjeon = westernHouse('hamwonjeon', 1.97, 1.68, false, 13.8, 8);
/** 강녕전 대청. 정면에서 세 칸이 모두 보이도록 툇간과 대청 사이 문짝을 들어 올린다. */
function openRoyalHall(m, y, Z) {
  const wall = south(Z), end = 5.442, floor = y + .773, stone = m.finish('stone', '#beb6a3', .34, .45);
  // 월대와 마루 사이를 받치는 돌. 양쪽 온돌방 아래의 머름과 구분한다.
  for (const [a, b] of [[-15.754, -end], [end, 15.754]]) {
    m.box(a, b, y, y + .542, Z - .28, Z + .331, stone, 'ftrl');
  }
  m.box(-end, end, y, floor - .161, Z - .304, Z + .128, stone, 'flr');
  m.box(-end, end, floor - .161, floor, -Z + .115, Z + .187, m.finish('wood', '#704839'), 'flrtu');
  // 열린 어칸 너머로 보이는 방의 안쪽 면을 벽과 같은 위치에 두지 않는다.
  const inside = south(.164 - Z);
  pane(m, inside, -end, end, floor, 5.16, 0, '#332821');
  for (const face of [east(-end), west(end)]) pane(m, face, .14 - Z, Z - .14, floor, 5.16, 0, '#4c2820');
  const beamZ = Z - 2.4;
  m.box(-end, end, 4.294, 4.53, beamZ - .145, beamZ + .145, m.finish('wood', '#5e3d30'), 'fu');
  if (!m.fine) return;
  for (const x of [-end, -1.798, 1.798, end]) {
    m.box(x - .334, x + .334, y, floor - .148, Z + .116, Z + .298, stone, 'flr');
    pane(m, inside, x - .12, x + .12, floor, 5.16, .026, '#40221a');
    pane(m, south(beamZ), x - .116, x + .116, floor, 4.294, .063, '#472019');
  }
  for (const x of [-3.62, 0, 3.62]) {
    for (let i = -2; i <= 2; i++) {
      const a = x + i * .63;
      pane(m, inside, a - .029, a + .029, floor + .27, 4.36, .051, '#241915');
    }
    // 대청 위로 들어 올린 분합문과 울거미.
    m.box(x - 1.63, x + 1.63, 4.346, 4.462, beamZ + .126, beamZ + 1.661, m.finish('wood', '#817454'), 'fu');
    pane(m, wall, x - 1.6, x + 1.6, 4.38, 5.048, -.716, '#846d4a');
    for (const a of [-1.23, 0, 1.23]) pane(m, wall, x + a - .043, x + a + .043, 4.381, 5.03, -.69, '#493721');
  }
}

/** 강녕전. 앞쪽의 기둥 아홉 칸과 양옆의 툇간, 용마루 없이 이어진 곡와. */
const royalBays = [2.66, 3.18, 3.54, 3.592, 3.644, 3.596, 3.644, 3.592, 3.54, 3.18, 2.66];
export const gangnyeongjeon = building('gangnyeongjeon', {
  y: .865, rim: [1.7, 1.7, 1.7], terrace: { courses: 3 },
  beasts: 7, pitch: .417, plate: ['康寧殿', 3.058, .907, { y: 5.069, w: 1.39, rim: '#765239', ink: '#e4b75d', board: '#392220' }],
  paint: { door: '#867559', lattice: '#8f8267', paper: '#bfb9a5', panel: '#7e704f', sillPanel: '#89694d', railHeight: 1.286 },
  levels: [ik(royalBays, [2.4, 3.4, 3.5, 3.4, 2.4], {
    h: 4.532, lintelH: .329, plate: .14, r: .25, fill: ['dhhhooohhhd', 'ddsdddddsdd', 'dsdsd', 'dsdsd'], eave: 2.086,
    // 도리를 높이고 같은 만큼 처마를 내려 도리 윗면과 처마 밑이 한 평면을 이루지 않게 한다.
    drop: .449, transom: .572, bracket: { height: .571, out: .633 },
  })],
  roof: { X: 20.663, Z: 10.025, rise: 7.88, gableWidth: 33.94, gableDepth: 13.3,
    bend: 1.848, curl: 1.925, sweep: .45, crest: .649, bare: true, board: 'curved' },
  more(m, y, X, Z) {
    const z0 = Z + 1.9, z1 = Z + 10, front = south(z1 + .1);
    terrace(m, [-6.62, 6.62, z0, z1], -.8, y, { courses: 3 });
    // 정면의 세 줄 사이에만 소맷돌이 보인다.
    const step = { count: 6, tread: .338, curb: 0 };
    stairs(m, front, -.796, .796, y, -.35, { ...step, curb: .412 });
    stairs(m, front, -2.789, -1.193, y, -.35, step);
    stairs(m, front, 1.193, 2.789, y, -.35, step);
    for (const f of [east(6.72, z0 + 4.1), west(-6.72, z0 + 4.1)]) {
      stairs(m, f, -1.1, 1.1, y, -.23, { count: 6, curb: .3 });
    }
    openRoyalHall(m, y, Z);
  },
});
/** 교태전: 정면 9칸 측면 4칸, 용마루 없는 지붕. */
export const gyotaejeon = building('gyotaejeon', {
  y: 1.1, rim: [1.4, 1.7, 1.4], terrace: { courses: 3 }, beasts: 7, pitch: .52, plate: ['交泰殿', 2.5, .9],
  steps: [
    ['s', -3.5, 1.04, -.09, { count: 5, curb: .25 }], ['s', 0, 1.36, -.09, { count: 5, curb: .3 }],
    ['s', 3.5, 1.04, -.1, { count: 5, curb: .25 }], ['n', 0, 1.13, .19, { curb: .26, foot: .12 }],
  ],
  levels: [ik([2.8, 3.1, 3.1, 3.3, 3.7, 3.3, 3.1, 3.1, 2.8], [2.3, 3.7, 3.7, 2.3], {
    h: 3.7, r: .24, square: true, fill: ['o', 'ddsooosdd', 'dsdd', 'dsdd'], eave: 1.8, bracket: { height: .7, out: .55 },
  })],
  roof: { rise: 5.6, gableWidth: 25.3, gableDepth: 9.2, curl: .7, sweep: .4, crest: .7, bare: true },
  porch: [['s', 0, 9, 2.3, 'd'], ['n', 3, 6, 2.3, 'd']],
  more(m, y, X, Z) {
    veranda(m, y, -X + .03, X - .03, Z, 2.3);
    veranda(nested(m, 0, 0, 0, Math.PI), y, -5.15, 5.15, Z, 2.3);
  },
});

/** 교태전을 두르는 행각과 양의문. */
export function gyotaeWings(lib, place) {
  const m = new Mason(lib, place), o = { eave: .95, h: 2.9, rise: 1.9, bay: 3 };
  cloister(m, [[-14.6, -152.6, .35], [-25, -152.6, .35], [-24.8, -129.4, -.2], [-4.2, -129.4, -.2]], { ...o, half: 3.6, left: ['sd', 'sd', 'sds'], right: ['sds', 'b', 'sdb'], closed: [false, false] });
  cloister(m, [[8, -129.4, -.2], [28, -129.4, -.2], [28.2, -157.2, .4]], { ...o, half: 3.7, left: ['sds', 'sd'], right: ['sdb', 'b'], closed: [false, true] });
  cloister(m, [[18.4, -153, .35], [25, -153, .35]], { ...o, half: 3.6, left: 'sd', right: 'sd', closed: [false, false] });
  // 양의문은 행각 양옆보다 높은 지붕 아래 여섯 짝을 단다.
  const gate = nested(m, 1.9, -.1, -129.3);
  cloister(gate, [[-6.1, 0, 0], [6.1, 0, 0]], { ...o, half: 3.75, h: 3.6, rise: 2.2, left: 'o', right: 'o', bay: 4 });
  for (const mid of [-4.07, 0, 4.07]) plankGate(gate, mid - 1.87, mid + 1.87, .5, 3.42, 0, mid ? 0 : 1.52);
  for (const f of [south(3.35), north(-3.35)]) stairs(gate, f, -1.9, 1.9, .5, f.nz > 0 ? -.25 : -.1, { lip: 0, curb: .21 });
  return m.build('gyotae-wings');
}
/** 건순각: 교태전 뒤로 이어진 ㄱ자 온돌채. */
export function geonsungak(lib, place) { const m = new Mason(lib, place); cloister(m, [[9.3, -160.2, .2], [9.3, -169.5, .4], [22.4, -169.5, .4]], { half: 3.6, eave: .95, h: 3, rise: 2, bay: 2.8, left: ['sd', 'sd'], right: ['sd', 'sdd'], closed: [false, true] }); return m.build('geonsungak'); }

/** 흥례문: 중층 우진각, 정면 3칸 측면 2칸. */
export function heungnyemun(lib, place) {
  const m = new Mason(lib, place), y = 1;
  terrace(m, [-9.6, 9.6, -5.7, 5.7], -1, y);
  stairs(m, south(5.8), -7.3, 7.3, y, 0, { path: 1.6, carved: 'lobed', guards: 'inner' });
  stairs(m, north(-5.8), -7.3, 7.3, y, 0, { path: 1.6 });
  hall(m, { y, beasts: 7, pitch: .5, levels: [
    { bays: [[4.9, 5.6, 4.9], [3.8, 3.8]], h: 4.4, r: .29, fill: ['o', 'o', 'b', 'b'], eave: 2.35, bracket: { height: 1.15, out: 1, tiers: 2, between: [[2, 2], [2, 2]] }, roof: { run: 4.7, rise: 2.2, curl: .75, sweep: .45 } },
    { bays: [[3.8, 5.6, 3.8], [3, 3]], h: 1.8, r: .25, fill: ['l', 'l', 'l', 'l'], eave: 2.4, bracket: { height: 1.1, out: 1, tiers: 2, between: [[1, 2], [1, 1]] } }], roof: { rise: 5.6, ridgeLength: 8.8, curl: .85, sweep: .45, eagle: 1.4, crest: .8 } });
  threeGates(m, y, { half: 7.7, centre: 2.8, r: .29, top: 4.4, height: 3.5 });
  plaque(m, south(3.2), 0, 9.75, 1.4, 2.8, 1, '興禮門');
  return m.build('heungnyemun');
}
const big = { half: 4.85, h: 3.3, rise: 2.6 };
/** 흥례문 서행각과 유화문·기별청, 동행각과 덕양문. */
export function heungnyeWest(lib, place) { const m = new Mason(lib, place); cloister(m, [[-8.79, 176.3, 0], [-54.4, 176.3, 0], [-54.2, 118.54, 0]], { ...big, left: 'o', right: 'b', closed: [false, true] }); return m.build('heungnye-west'); }
export function heungnyeEast(lib, place) { const m = new Mason(lib, place); cloister(m, [[7.39, 176.6, 0], [53.7, 176.6, 0], [53.3, 94.3, .1]], { ...big, left: 'b', right: 'o', closed: [false, true] }); return m.build('heungnye-east'); }
export const yuhwamun = building('yuhwamun', { y: .8, rim: [1, 1.2, 1.2], steps: [['s', 0, 5.8, -.04], ['n', 0, 5.8, -.04]], beasts: 5, pitch: .46, levels: [ik([4.9, 5.4, 4.9], [4.1, 4.1], { h: 3.9, r: .24, fill: ['o', 'o', 'b', 'b'], eave: 1.8, bracket: { height: .7, out: .5 } })], roof: { rise: 4.7, ridgeLength: 12.8, gableDepth: 7.8, curl: .7, sweep: .4, eagle: 1.1, crest: .65 }, more(m, y) { threeGates(m, y, { half: 7.6, centre: 2.7, r: .24, top: 3.9, height: 3 }); } });
export const gibyeolcheong = building('gibyeolcheong', { y: .7, rim: [.6, .7, .7], steps: [['s', 0, 1]], white: false, pitch: .5, dragon: 0, levels: [ik([3, 3.2, 3], [2.6, 2.6], { h: 3, r: .18, fill: ['ddd', 's', 's', 's'], eave: 1.4, bracket: { height: .4, out: .3, tiers: 1 } })], roof: { rise: 3.1, gable: 0, over: .43, curl: .1, eagle: 0, crest: .45, crestWide: .34, down: .4 } });

/** 향오문: 강녕전 남행각의 문. 행각보다 지붕이 높다. */
export const hyangomun = building('hyangomun', { y: .5, rim: [0, .9, .9], steps: [['s', 0, 4.4, -.09], ['n', 0, 4.4, .07]], pitch: .5, dragon: 0, levels: [ik([3.7, 4, 3.7], [2.4, 2.4], { h: 3.4, r: .2, fill: ['o', 'o', 's', 's'], eave: 1.2, bracket: { height: .45, out: .35, tiers: 1 } })], roof: { rise: 2.7, gable: 0, over: .7, rake: { span: 12.7, depth: 6.45 }, curl: .1, eagle: 0, crest: .5, crestWide: .35, down: .4 }, more(m, y) { threeGates(m, y, { half: 5.7, centre: 2, r: .2, top: 3.4, height: 2.6 }); } });

/** 동십자각: 모서리 궁장이 헐려 길 가운데 홀로 선 망루. 돌로 쌓은 네모난 대 위 사모지붕 한 칸 집. */
export function dongsipjagak(lib, place) {
  const m = new Mason(lib, place), top = 4.6, stone = m.finish('stone-large', '#c0b9aa', .35, .5);
  m.block([-4.7, 4.7, -4.7, 4.7], -.6, [-4.4, 4.4, -4.4, 4.4], top, stone, m.fine ? 'fblr' : 'fblrt'); if (m.fine) m.box(-4.6, 4.6, top - .32, top, -4.6, 4.6, m.finish('stone', '#c9c3b5', .25, .35), 'fblrtu');
  const brick = m.finish('long-brick', '#7d6f63', .4, .4), cap = m.finish('stucco', '#6c7072', .4, .5); for (const f of [south(4.35), north(-4.35), east(4.35), west(-4.35)]) { const w = 4.35; m.slab(f, -w, w, top, top + 1.05, -.42, 0, brick, 'fb'); m.slab(f, -w - .08, w + .08, top + 1.05, top + 1.25, -.5, .08, cap, 'fbtu'); if (m.fine) for (let u = -w + 1.1; u < w - .6; u += 2.15) m.leaf(f, [[u, top + .45, .02], [u + .3, top + .45, .02], [u + .3, top + .78, .02], [u, top + .78, .02]], '#2c2723'); }
  hall(m, { y: top + .15, beasts: 5, pitch: .4, levels: [ik([1.5, 2.4, 1.5], [1.5, 2.4, 1.5], { h: 2.5, r: .17, fill: ['ooo', 'ooo', 'ooo', 'ooo'], leaves: 2, transom: 0, eave: 1.25, bracket: { height: .5, out: .35 } })], roof: { rise: 3, gable: 1, hip: .98, curl: .5, sweep: .28, eagle: 0, crest: .5, crestWide: .34 } });
  if (m.fine) for (const [f, s] of [[south(1.2), 1], [north(-1.2), 1], [east(1.2), 1], [west(-1.2), 1]]) m.leaf(f, [[-1.2 * s, top + .15, 0], [1.2, top + .15, 0], [1.2, top + 2.6, 0], [-1.2, top + 2.6, 0]], '#5f8873');
  const peak = top + .15 + 2.5 + .22 + .5 + 3;
  finial(m, peak - .2, [
    [0, .42, true], [.22, .49], [.31, .5, true], [.42, .348], [.48, .23, true],
    [.6, .3], [.75, .4], [.86, .42, true], [.99, .356], [1.15, .14, true], [1.5, 0, true],
  ]);
  return m.build('dongsipjagak');
}
/** 집옥재: 벽돌 옆벽과 맞배지붕의 이층 서재. 왼쪽(서) 팔우정, 오른쪽(동) 협길당으로 유리문 복도가 이어진다. */
export function jibokjae(lib, place) {
  const m = new Mason(lib, place), y = 1.5, brick = m.finish('long-brick', '#955f4b', .35, .35), X = 7.3, Z = 5.1;
  terrace(m, [-9.2, 10.9, -6.2, 10.2], -1, y - .25, { hearths: { n: [.37, .33, [-5.95, -3.15, 3.15, 5.95]] } });
  terrace(m, [-8.4, 8.4, -5.8, 6.2], y - .3, y); stairs(m, south(10.3, .9), -3.3, 3.3, y - .25, -.55, { count: 9, path: 2, carved: 'dragon', guards: 'outer', curb: .52 });
  balustrade(m, [[-2.9, 9.9], [-8.9, 9.9], [-8.9, 6.4]], y - .25, { pitch: 2.2 }); balustrade(m, [[4.7, 9.9], [10.6, 9.9], [10.6, 6.4]], y - .25, { pitch: 2.2 });
  hall(m, { y, pitch: .46, dragon: .8, levels: [{ bays: [[2.7, 2.9, 3.4, 2.9, 2.7], [2.2, 2.9, 2.9, 2.2]], h: 4.5, r: .24, fill: ['f', 's', 's', 's'], leaves: 4, transom: 1, eave: 1.5, bracket: { height: .95, out: .8, tiers: 1, byFace: ['dapo', 'ik', 'wall', 'wall'], byTier: [1, 2], between: [[1, 1, 2], [0, 0]] } }], roof: { rise: 4.7, gable: 0, over: 1.4, curl: .15, sweep: .1, eagle: 1.16, variant: 'chiwen', crest: .8, board: 'brick', down: .2 } });
  for (const s of [1, -1]) {
    const f = face(s * X, 0, s, 0);
    m.slab(f, -Z - .34, Z + .34, y - .1, y + 5.7, 0, .42, brick, 'flrt');
    // 양옆 전돌벽은 도리보다 앞뒤로 길다. 모서리 안쪽도 막아 비스듬히 볼 때 하늘이 비치지 않게 한다.
    m.slab(face(s * (X + .012), 0, -s, 0), -Z - .34, Z + .34, y - .1, y + 5.7, -.01, 0, brick, 'f');
    if (m.fine) for (const u of [-2.3, 2.3]) for (const [r, w, hex] of [[1, .45, '#cfc7b4'], [.8, .47, '#5f8873']]) {
      m.leaf(f, range(16, i => [u + Math.cos(i * Math.PI / 8) * r, y + 3.4 + Math.sin(i * Math.PI / 8) * r, w]), hex);
    }
  }
  libraryWall(m, north(-Z), X, y, brick);
  // 서쪽 복도 두 마루는 팔우정(바닥값이 0.15m 높다)의 두 마루와 같은 높이에 닿는다.
  const link = { eave: .5, rise: 1, left: 'd', right: 'd', closed: [false, false], courses: [[y]], leaves: 2, transom: .35 };
  const edge = 17.75446 - 3.58 * Math.cos(Math.PI / 8);
  cloister(m, [[-7.6, 4.1], [-15.08, 4.1]], { ...link, trim: 15.08 - edge, half: 1.87, h: 4.5, loft: 2.5, bay: 2.7, paint: { paper: '#6f8a8c', glass: true } });
  cloister(m, [[7.6, 3], [14.25, 2.15]], { ...link, half: 1.7, h: 2.7, bay: 2.4 });
  plaque(m, south(Z), 0, y + 4.15, .5, .85, 2.1, '集玉齋', { vertical: true });
  return m.build('jibokjae');
}
/** 팔우정: 집옥재 서쪽의 팔모 이층 정자. */
export function parujeong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone', '#bdb7aa', .3, .4), wood = m.finish('wood', '#824033', .3, .4);
  const corners = range(8, i => { const a = (i + .5) * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; });
  const slab = (r, lo, hi, finish, dx = 0, dz = 0) => {
    const ring = corners.map(([x, z]) => [dx + r * x, hi, dz + r * z]);
    if (!dx && !dz) m.poly(ring, finish, [0, 1, 0]);
    if (finish === wood && m.fine) m.poly(ring.map(([x, , z]) => [x, lo, z]), finish, [0, -1, 0]);
    ring.forEach(([x, , z], i) => {
      const [u, , v] = ring[(i + 1) % 8];
      m.poly([[x, lo, z], [u, lo, v], [u, hi, v], [x, hi, z]], finish, [x + u - 2 * dx, 0, z + v - 2 * dz]);
    });
  };
  slab(4.23, -1.2, .58, stone);
  for (const [x, z] of corners) slab(.23, .58, 1.1, stone, 3.2 * x, 3.2 * z);
  slab(3.58, 1.1, 1.35, wood);
  slab(3.58, 3.58, 3.85, wood);
  const windows = { r: .15, fill: 'd', leaves: 2, sill: .22, transom: .38 };
  pavilion(m, { sides: 8, radius: 3.2, y: 1.35, paint: { paper: '#6f8a8c', glass: true },
    levels: [{ ...windows, h: 2.5 },
      { ...windows, h: 2.45, floor: .3, eave: 1.35, squareRafters: true, nakyang: true, bracket: { height: .6, out: .4, tiers: 2 } }],
    roof: { rise: 3.3, curl: .45, sweep: .15 }, crown: { petals: 8, color: '#3d4949', metal: .32, profile: [
      [0, .335, true], [.17, .37, true, .022], [.24, .358, false, .036], [.31, .27, false, .04],
      [.4, .155, true, .009], [.42, .194], [.46, .195], [.48, .157],
      [.59, .219], [.7, .239, true], [.79, .23], [.92, .178], [1.02, .09, true],
      [1.09, .07], [1.13, .104, true], [1.2, .055], [1.44, .029, true], [1.6, 0, true],
    ] } });
  return m.build('parujeong');
}
/** 협길당: 집옥재 동쪽의 ㄱ자 온돌집. */
export function hyeopgildang(lib, place) {
  const m = new Mason(lib, place), y = 1.1, body = { y, white: true, pitch: .46, dragon: .6, beasts: 0 }, roof = { rise: 3.6, gable: .55, curl: .45, sweep: .25, eagle: .94, crest: .45, crestWide: .32 };
  terrace(m, [-7.7, 7.7, -4.1, 4.2], -1, y, { hearths: { e: [.36, .35, [-1.76, 1.2]], w: [.37, .32, [-1.78, 1.13]] } });
  terrace(m, [1, 7.7, -10.2, -3.6], -1, y, { hearths: { e: [.36, .35, [4.91, 7.82]] } });
  stairs(m, south(4.3), -1.1, 1.1, y, -.63, { curb: .25 });
  // 실록사전의 정면 다섯 칸, 대청 두 칸과 뒤로 꺾인 네 칸. 측면 툇간만 따로 물린다.
  const frame = { h: 3, r: .17, leaves: 2, eave: 1.4, bracket: { height: .45, out: .3, tiers: 1 } };
  hall(m, { ...body, porch: [['s', 1, 3, 1.7, 'd'], ['n', 2, 4, 1.7, 'd']],
    levels: [ik([2.6, 2.7, 2.7, 2.9, 2.3], [1.7, 2.8, 1.7], { ...frame, fill: ['doodd', 'ooood', 'dsd', 'dsd'] })],
    roof: { ...roof, corners: { 1: { axis: 4.3, run: 4, side: -1, hip: true } } } });
  veranda(m, y, -4, 1.4, 3.1, 1.7);
  hall(nested(m, 4.3, 0, -5.9, Math.PI / 2), { ...body,
    levels: [ik([2.8, 2.8], [2.3, 2.3], { ...frame, fill: ['ds', 'sd', 'sd', 'o'] })],
    roof: { ...roof, corners: { '-1': { axis: 5.9, run: 4.8, side: -1 } } } });
  return m.build('hyeopgildang');
}
