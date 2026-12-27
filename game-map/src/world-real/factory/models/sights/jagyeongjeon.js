// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 자경전의 서북쪽은 복안당, 동남쪽은 청연루와 협경당이다. 원점과 각도는 만세문이 있는 행각과 같다.
import { Mason, face } from '../mason.js';
import { stoneRings } from './stone-palace.js';
import { beam, doors, hall, nested, PAINT, pane, plaque, range, sillWindow, stairs, terrace } from './parts-palace.js';

const south = (z, x = 0) => face(x, z, 0, 1);
const west = (x, z = 0) => face(x, z, -1, 0);
const y = 1.49, porch = 4.15, bay = 2.754, step = 3.063;
const axis = 7.6, half = step * .5, edge = axis - half, outer = axis + half;
const left = edge - 9 * bay, centre = (left + outer) / 2, yard = edge - bay * 3.5;
const pitch = .62, roof = { rise: 3.564, gable: .58, curl: .67, sweep: .3, crest: .62, crestWide: .38, board: 'brick', eagle: .58 };
const paint = { paper: '#d4d1b9', door: '#748971', lattice: '#788b79', panel: '#647365', sillPanel: '#787e69', railHeight: .664 };
const body = { y, pitch, beasts: 4, dragon: .578, paint };
const level = (front, side, fill, opt = {}) => ({
  bays: [front, side], h: 3.421, square: true, r: .2, leaves: 4, transom: .43, eave: 1.6, drop: .32,
  bracket: { kind: 'ik', height: .6, out: .45, tiers: 2 }, fill, ...opt,
});
const western = -16.3, outerRun = 5.31, mainRun = 6.6, eastRun = 4.15;

function veranda(m, levelY, a, b, z, depth) {
  const plank = m.finish('wood', '#876544', .27, .28);
  m.box(a, b, levelY + .02, levelY + .22, z - depth, z + .13, plank, 'flrt');
  if (m.fine) for (let x = a + .4; x < b; x += .4) {
    m.poly([[x, levelY + .228, z - depth], [x + .015, levelY + .228, z - depth], [x + .015, levelY + .228, z], [x, levelY + .228, z]], plank, [0, 1, 0], { shade: .45 });
  }
}

function base(m) {
  // 양 끝 아래는 기단으로 막지 않는다.
  terrace(m, [left + bay, edge, .51, 5.4], -1, y, { courses: 4, courseHeight: .369 });
  terrace(m, [-21.6, -10.6, -20.6, -6.94], -1, y, { courses: 4 });
  terrace(m, [outer - .14, 26.6, -4.4, 4.6], -1, y - .15, { courses: 4 });
  terrace(m, [left - 1.207, outer, -7, .64], -1, y, { courses: 3 });
  terrace(m, [edge - .13, outer - .046, .585, 4.05], -1, y, { courses: 4 });
  terrace(m, [4.49, 10.763, 3.7, 11.373], -1, .225, { cap: .23 });
  terrace(m, [left - 1.24, left + bay, .72, 5.42], -1, .136, { cap: .21 });
  stairs(m, south(5.5, yard), -4.31, 4.31, y, -.017, { curb: 0, count: 5, tread: .425 });
  stairs(m, west(left + bay - .1, 4.77), -.65, .65, y, .136, { curb: 0, count: 5, tread: .213, foot: .11 });
  // 뒤뜰의 세 계단과 복안당 동쪽의 낮은 돌계단.
  stairs(m, face(18, -4.5, 0, -1), -1.094, 1.094, y - .15, .103, { curb: 0, count: 5 });
  for (const u of [4.36, -9.57]) stairs(m, face(u, -7.1, 0, -1), -.842, .842, y, .128, { curb: 0, count: 5 });
  stairs(m, face(-10.5, -12, 1, 0), -.947, .947, y, .15, { curb: 0, count: 5 });
  stairs(m, face(17.97, 4.7, 0, 1), -2.075, 2.075, y - .15, -.028, { curb: 0, count: 5 });
}

// 대청 앞 계단 오른쪽. 돌기둥 위에 앞발을 내밀고 앉았다.
function guardian(m) {
  const x = 1.13, z = 7.41, f = south(z, x);
  const base = r => [x - r, x + r, z - r, z + r];
  const stone = m.finish('stone', '#c9bda6', .36, .38);
  m.block(base(.232), -.92, base(.225), .944, stone, 'fblr');
  m.block(base(.213), .944, base(.334), 1.02, stone, 'fblr');
  m.block(base(.334), 1.02, base(.334), 1.18, stone);
  if (!m.fine) return;
  const round = (u, rows) => stoneRings(m, f, u, 1.18, 0, stone, rows);
  round(0, [[-.31, .06, .103, .103], [-.18, .077, .253, .189], [.014, .165, .225, .204],
    [.103, .29, .177, .19], [.17, .348, .134, .173], [.233, .337, .123, .146],
    [.282, .31, .096, .082], [.325, .322, .067, .052]]);
  for (const t of [-1, 1]) {
    round(t * .174, [[-.054, .123, .085, .139], [.105, .106, .076, .157], [.236, .045, .078, .075], [.295, .043, .072, .041]]);
    const eye = (a, h, w) => [t * a, 1.18 + h, w];
    m.sheet(f, [eye(.022, .392, .275), eye(.08, .422, .241), eye(.092, .382, .24), eye(.062, .364, .27)], stone, undefined, { shade: .48 });
    m.sheet(f, [eye(.009, .391, .28), eye(.037, .425, .263), eye(.098, .439, .224), eye(.079, .41, .257)], stone);
    m.sheet(f, [eye(.012, .291, .33), eye(.085, .322, .31), eye(.043, .283, .327)], stone, undefined, { shade: .54 });
  }
  round(0, [[.296, .345, .061, .049], [.356, .34, .045, .033]]);
}

// 서쪽 끝 한 칸은 온돌방과 달리 긴 초석과 나무 마루 위에 창을 낸다.
function endRoom(m) {
  const right = left + bay, stone = m.finish('stone', '#baaf9b', .24, .4), top = y + .72;
  for (const z of [1.01, 2.05, porch]) {
    m.block([left - .31, left + .31, z - .31, z + .31], .11,
      [left - .25, left + .25, z - .25, z + .25], top, stone, 'fblr');
  }
  m.box(left - .07, right, top - .1, top, .6, porch + .09, m.finish('wood', '#804333', .22, .36), 'fblru');
  sillWindow(m, south(porch), left + .14, right - .14, top, top, y + 2.79, 0,
    { ...PAINT, ...paint, railHeight: .394 }, { transom: 0, latticePitch: .117 }, 4);
}

// 대청 앞은 문짝을 두 장씩 묶어 들어 올린 상태다. 뒤쪽은 양끝 문짝 사이로 뒤뜰이 보인다.
function openHall(m) {
  const a = yard - bay * 1.5, b = yard + bay * 1.5;
  const floor = m.finish('wood', '#785441', .23, .41);
  m.box(a, b, y, y + .22, -4.98, porch + .13, floor, 'fblrt');
  for (const f of [west(b), face(a, 0, 1, 0)]) {
    pane(m, f, -4, 4, y + .22, y + 3.25, .013, '#654331');
    if (m.fine) for (const h of [.64, 2.48]) pane(m, f, -4, 4, y + h, y + h + .13, .03, PAINT.post);
  }
  for (let j = 0; j < 3; j++) {
    const mid = a + bay * (j + .5), f = face(mid, -4.95, 0, -1);
    for (const s of [-1, 1]) {
      const u = s * bay * .358;
      if (m.fine) {
        doors(m, f, u - .347, u + .347, y + .18, y + 2.87, .038, { ...PAINT, ...paint }, { leaves: 1, sill: .16, latticePitch: .102 });
        pane(m, f, u - .347, u + .347, y + .18, y + 2.87, -.086, '#676453');
        const p = south(2.05, mid), x = .697 * s;
        beam(m, p, x - .274, x + .274, y + 2.72, y + 2.822, 0, 2.09, paint.door, 'ulrf');
        beam(m, p, x - .217, x + .217, y + 2.707, y + 2.72, .074, 1.91, '#d6d4b6', 'u');
      } else pane(m, f, u - .347, u + .347, y + .18, y + 2.87, 0, paint.door);
    }
    beam(m, f, -1.36, 1.36, y + 2.87, y + 3.1, -.1, .1, PAINT.post, 'fu');
    const p = south(2.05, mid);
    if (m.fine) {
      for (const x of [-1.32, 1.32]) beam(m, p, x - .055, x + .055, y, y + 3, -.089, .089, PAINT.post, 'flr');
      for (const z of [-4.47, -1.2, 1.63]) beam(m, p, -1.382, 1.382, y + 2.85, y + 3.1, z - .11, z + .11, PAINT.board, 'fu');
    }
  }
  if (!m.fine) return;
  for (let i = 1; i < 24; i++) {
    const x = a + i * bay / 8;
    m.box(x - .01, x + .01, y + .22, y + .23, -4.95, porch + .13, floor, 't', { shade: .46 });
  }
}

function main(m) {
  const front = [...range(9, () => bay), step];
  hall(nested(m, centre, 0, -.4), {
    ...body,
    levels: [level(front, [1.93, 2.54, 2.53, 2.1], ['ohhhooohho', 'hdhooodhho', 'hhho', 'hhdh'])],
    roof: { ...roof, corners: {
      '-1': { axis: centre - western, run: outerRun, side: -1, hip: true, beasts: 4 },
      1: { axis: axis - centre, run: eastRun, side: 1, hip: true, beasts: 4 },
    } },
  });
  endRoom(m);
  openHall(m);
  plaque(m, south(porch), yard, y + 3.405, 1.28, 2.313, .815, '慈慶殿',
    { ink: '#e4b75d', rim: '#773825', thick: .087, tilt: .244 });
}

// 복안당의 용마루 남쪽 끝에서 몸채로 꺾인다.
function bogandang(m) {
  hall(nested(m, western, 0, -8.2, -Math.PI / 2), {
    ...body, levels: [level([2.4, 2.8, 2.8, 2.8, 2.8, 2.4], [3.6, 3.6], ['hhsshh', 'hhdhhh', 'oo', 'hh'], { eave: 1.26 })],
    roof: { ...roof, corners: { 1: { axis: 7.8, run: mainRun, side: -1 } } },
  });
}

// 청연루의 긴 초석 여섯 개는 마루 밑에서 끝난다. 지붕은 본채와 높이를 맞춘다.
function cheongyeonru(m) {
  const centreZ = porch + step, top = y + .727, stone = m.finish('stone', '#beb5a5', .3, .4);
  const pav = nested(m, axis, 0, centreZ);
  hall(nested(pav, 0, 0, 0, Math.PI / 2), {
    ...body, y: top, pitch: .385, beasts: 3, dragon: .502, paint: { ...paint, railHeight: .51 },
    levels: [level([step, step], [step], ['hh', 'hh', 'o', 'h'], {
      base: false, h: 2.694, eave: eastRun - half - .45, transom: 0, lintelH: .279, latticePitch: .12,
    })],
    roof: { ...roof, gableDepth: 1.79, eagle: .195, crest: .48, corners: { 1: { axis: centreZ + .4, run: mainRun, side: -1 } } },
  });
  for (const x of [-half, half]) for (const z of [-step, 0, step]) {
    pav.block([x - .32, x + .32, z - .32, z + .32], .208, [x - .268, x + .268, z - .268, z + .268], top, stone, 'fblr');
  }
  pav.box(-half - .12, half + .12, top - .13, top, -step, step + .09, m.finish('wood', '#704636', .3, .3), 'fblru');
  const door = south(.054 - step);
  pane(pav, door, -1.31, 1.31, .219, top, 0, '#422e20');
  if (m.fine) {
    for (let j = -9; j <= 9; j++) {
      const a = .131 * j;
      pane(pav, door, a - .013, a + .013, .229, top - .16, .019, '#261a12');
    }
    for (const a of [-.715, 0, .715]) pane(pav, door, a - .044, a + .044, .229, top - .16, .031, '#704532');
    for (const h of [.225, 1.048, top - .214]) pane(pav, door, -1.28, 1.28, h, h + .065, .047, '#543628');
  }
  plaque(pav, south(step), 0, 4.811, .75, 1.27, .468, '淸讌樓', { board: '#241e1a', ink: '#f6dfad', rim: '#854538', frame: .046 });
}

function hyeopgyeongdang(m) {
  hall(nested(m, 18, 0, .1), {
    ...body, y: y - .15, porch: [['s', 2, 4, 2.2, 'd']],
    levels: [level(range(6, () => 2.5), [2.2, 4], ['hhoodh', 'hhddhh', 'hh', 'hh'], { h: 2.88, eave: 1.5 })],
    roof: { ...roof, rise: 3.18, join: { sign: -1, axis: 10.4, run: eastRun } },
  });
  veranda(m, y - .15, 15.5, 20.5, 3.2, 2.2);
}

export function jagyeongjeon(lib, place) {
  const m = new Mason(lib, place);
  base(m);
  guardian(m);
  main(m);
  bogandang(m);
  cheongyeonru(m);
  hyeopgyeongdang(m);
  return m.build('jagyeongjeon');
}
