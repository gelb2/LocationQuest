// 정본: [홍대 건물 외관](../../../../design/landmarks/HONGDAE-CANON.md)
// 홍대 구역의 이름 있는 건물: 외곽과 높이는 GIS건물통합정보, 층수는 건축물대장, 부위의 색·재료·창 분할은 실물 사진에서 읽은 값이다.
// 표의 값과 근거 사진은 정본 문서의 건물별 부위 표에 있다.
import * as THREE from 'three';
import { drawHongmun, drawSangsang } from '../hongdae-landmarks.js';
import { edgesOf, facadeSteps, finishes, frontEdge, hippedRoof, member, onEdge, pane } from './exterior.js';
import { lofted } from '../mesh-utils.js';

function* draw(parts, shells, ground, _local, spec) {
  for (const [index, item] of shells.entries()) {
    const table = { ...spec.table, ...spec.volumes?.[item.sourceId] };
    yield* facadeSteps(parts, { ring: item.ring, y: item.baseY, h: table.height ?? item.heightM }, ground, table, index * 97 + table.floors);
    if (index === 0) spec.extra?.(parts, item, edgesOf(item.ring), table, ground);
  }
}
const both = (...steps) => (...args) => steps.forEach(step => step(...args));
const front = (edges, table) => frontEdge(edges, table.facing);

/** A canopy over the main door: width along the front, depth out, height above the floor. */
const canopy = (width, depth, height, color, at = .5) => (parts, item, edges, table) => {
  const edge = front(edges, table);
  member(parts, edge, edge.length * at, depth / 2, item.baseY + height, [Math.min(width, edge.length - .4), .24, depth], color, finishes.metal);
  member(parts, edge, edge.length * at, depth - .04, item.baseY + height - .18, [Math.min(width, edge.length - .4), .14, .08], '#2c3134', finishes.metal);
};

/** A band of colour on the front: a sign field or a painted stripe. */
const band = (y, height, color, width = .8, at = .5, out = .36) => (parts, item, edges, table) => {
  const edge = front(edges, table);
  member(parts, edge, edge.length * at, out / 2, item.baseY + y, [edge.length * width, height, out], color, finishes.paint);
};

/** A box sign standing out of the front wall over the door. */
const signBox = ([width, height, depth], y, color, at = .5) => (parts, item, edges, table) => {
  const edge = front(edges, table);
  member(parts, edge, edge.length * at, depth / 2, item.baseY + y, [width, height, depth], color, finishes.paint);
  pane(parts, edge, edge.length * at, depth + .01, item.baseY + y, width * .9, height * .8, '#4d8fe0', { ...finishes.glass, glow: .6 });
};

/** A round column (mesh-utils `lofted`) standing at the front: brick or steel. */
const column = (radius, height, color, at, out = radius) => (parts, item, edges, table) => {
  const edge = front(edges, table), [x, , z] = onEdge(edge, edge.length * at, out, 0);
  const curve = new THREE.LineCurve3(new THREE.Vector3(x, item.baseY - .2, z), new THREE.Vector3(x, item.baseY + height, z));
  parts.add(lofted(curve, () => radius, 4, 14), [0, 0, 0], color, finishes.brick);
};

/** A floating curved canopy over the forecourt (mesh-utils `lofted`, flattened). */
const curvedCanopy = (span, reach, height, color) => (parts, item, edges, table) => {
  const edge = front(edges, table), mid = edge.length / 2;
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8 - .5, [x, , z] = onEdge(edge, mid + t * span, reach * (1 - 4 * t * t) + 1.2, 0);
    return new THREE.Vector3(x, item.baseY + height + Math.cos(t * Math.PI) * .8, z);
  });
  parts.add(lofted(new THREE.CatmullRomCurve3(points), () => [.12, 1.4], 24, 6), [0, 0, 0], color, finishes.paint);
  for (const t of [-.42, -.14, .14, .42]) {
    const [x, , z] = onEdge(edge, mid + t * span, reach * (1 - 4 * t * t) + 1.2, 0);
    parts.bar([x, item.baseY, z], [x, item.baseY + height + Math.cos(t * Math.PI) * .8, z], .09, '#3b4043', { sides: 8, ...finishes.metal });
  }
};

/** A stair down to a basement hall beside the front: its rail and the dark opening. */
const stairDown = (width, length, color, at = .2) => (parts, item, edges, table) => {
  const edge = front(edges, table);
  member(parts, edge, edge.length * at, length / 2 + .2, item.baseY - .25, [width, .5, length], '#2b2d2f', finishes.concrete);
  for (const side of [-1, 1]) member(parts, edge, edge.length * at + side * width / 2, length / 2 + .2, item.baseY + .55, [.05, 1.1, length], color, finishes.metal);
};

/** A full-height glass strip set into the front at one end: the stair tower glazing of a stone building. */
const glassStrip = (width, glass, mullion, at) => (parts, item, edges, table) => {
  const edge = front(edges, table), h = item.heightM, along = edge.length * at;
  pane(parts, edge, along, .13, item.baseY + h / 2, width, h - 1, glass, { ...finishes.glass, glow: .3 });
  for (let x = -width / 2; x <= width / 2 + .01; x += width / 3) member(parts, edge, along + x, .2, item.baseY + h / 2, [.1, h - 1, .16], mullion, finishes.metal);
  for (let y = item.baseY + 3.6; y < item.baseY + h - 1; y += 3.6) member(parts, edge, along, .2, y, [width, .1, .16], mullion, finishes.metal);
};

/** A round emblem on the wall (the university seal): a navy disc with a light rim. */
const emblem = (diameter, y, color, at) => (parts, item, edges, table) => {
  const edge = front(edges, table), [x, , z] = onEdge(edge, edge.length * at, .18, 0);
  const turn = new THREE.Matrix4().makeRotationY(Math.atan2(edge.nx, edge.nz)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).setPosition(x, item.baseY + y, z);
  parts.add(new THREE.CylinderGeometry(diameter / 2, diameter / 2, .12, 32), turn, color, finishes.paint);
  parts.add(new THREE.TorusGeometry(diameter / 2, .06, 6, 32).rotateX(Math.PI / 2), turn, '#e8ecf0', finishes.metal);
};

/** A thick stone frame round the glass of the front: wide piers at both ends and a deep head over the top storey (평생학습관). */
const stoneFrame = (side, head, color) => (parts, item, edges, table) => {
  const edge = front(edges, table), h = item.heightM, y = item.baseY;
  for (const along of [side / 2, edge.length - side / 2]) member(parts, edge, along, .45, y + h / 2, [side, h, .9], color, finishes.stone);
  member(parts, edge, edge.length / 2, .45, y + h - head / 2, [edge.length, head, .9], color, finishes.stone);
};

/** Dark frames that bind two storeys and three bays, shifted every other pair of storeys (L7 정면). */
const staggeredFrames = (bay, storey, color) => (parts, item, edges) => {
  for (const edge of edges.filter(({ length }) => length > 8)) {
    const width = bay * 3, count = Math.floor(edge.length / width);
    for (let row = 0, y = item.baseY + 6; y + storey * 2 < item.baseY + item.heightM - 2; row++, y += storey * 2) {
      const shift = row % 2 ? width / 2 : 0;
      for (let i = 0; i < count; i++) {
        const along = shift + (i + .5) * width;
        if (along + width / 2 > edge.length) continue;
        for (const [a, b, w, h] of [[along, y + storey * 2 - .12, width, .24], [along, y + .12, width, .24], [along - width / 2 + .12, y + storey, .24, storey * 2], [along + width / 2 - .12, y + storey, .24, storey * 2]])
          member(parts, edge, a, .3, b, [w, h, .5], color, finishes.metal);
      }
    }
  }
};

/** Folded vertical fins over the front: white zigzag blades, each storey turning the other way (머큐어 정면). */
const zigzagFins = (spacing, color) => (parts, item, edges, table) => {
  const edge = front(edges, table), count = Math.floor(edge.length / spacing), h = item.heightM, start = item.baseY + 8, storey = (h - 8) / Math.max(1, table.floors - 2);
  for (let i = 1; i < count; i++) for (let row = 0, y = start; y < item.baseY + h - 1.5; row++, y += storey) {
    const turn = row % 2 ? .45 : -.45;
    const [x, , z] = onEdge(edge, i * spacing + (row % 2 ? .25 : -.25), .55, 0);
    parts.box([.16, storey, .9], [x, y + storey / 2, z], color, { ...finishes.paint, turn: [0, Math.atan2(-edge.tz, edge.tx) + turn, 0] });
  }
};

/** Horizontal stripes of two colours over every wall (토로스 상부). */
const stripes = (step, color) => (parts, item, edges) => {
  for (const edge of edges.filter(({ length }) => length > 3)) for (let y = item.baseY + 10; y < item.baseY + item.heightM - 1.5; y += step)
    member(parts, edge, edge.length / 2, .14, y, [edge.length + .1, step * .45, .04], color, finishes.paint);
};

/** AK플라자 홍대: a glass base, a white podium whose end carries a deep white frame round a big window over a sloping soffit,
 *  and a glass tower above it. The lower neighbour block is a white wall without windows. */
function* drawAk(parts, shells, ground) {
  const white = '#e3e4e1', glassTower = '#5a7a8d';
  for (const item of shells) {
    const y = item.baseY, h = item.heightM, edges = edgesOf(item.ring);
    if (h < 40) {
      yield* facadeSteps(parts, { ring: item.ring, y, h }, ground, { floors: 8, kind: 'blank', wall: white, jointColor: '#c9cbc8', joint: 1.5, glass: '#3a4a52', roof: '#8a8e8f', parapet: { h: 1.2, color: white } }, 7);
      continue;
    }
    const podium = 30;
    yield* facadeSteps(parts, { ring: item.ring, y, h: 6 }, ground, { floors: 1, kind: 'curtain', wall: white, glass: '#2f3d44', mullion: '#52565b', roof: white, grid: { bay: 2.4 }, parapet: { h: .3, color: white } }, 3);
    yield* facadeSteps(parts, { ring: item.ring, y: y + 6, h: podium - 6 }, ground, { floors: 6, kind: 'blank', wall: white, jointColor: '#cfd1ce', joint: 1.4, glass: '#3a4a52', roof: '#9a9e9e', parapet: { h: .6, color: white } }, 5);
    yield* facadeSteps(parts, { ring: item.ring, y: y + podium, h: h - podium }, ground, { floors: 9, kind: 'curtain', wall: white, glass: glassTower, mullion: '#cfd3d4', roof: '#8a8e8f', grid: { bay: 1.6 }, parapet: { h: 1.6, color: '#d7d8d6' } }, 9);
    // The framed window on the end that faces the street, standing out over a sloping soffit.
    const edge = frontEdge(edges, 317), width = Math.min(edge.length - 1, 16), mid = edge.length / 2, out = 1.8, low = y + 9, high = y + podium - 2;
    pane(parts, edge, mid, out - .3, (low + high) / 2, width - 2.4, high - low - 2.4, '#4c6878', { ...finishes.glass, glow: .4 });
    for (let x = -width / 2 + 2.4; x < width / 2 - 2.4; x += 1.6) member(parts, edge, mid + x, out - .25, (low + high) / 2, [.1, high - low - 2.4, .12], '#c9cdce', finishes.metal);
    for (const [along, rise, w, hh] of [[mid, high - .6, width, 1.2], [mid, low + .6, width, 1.2], [mid - width / 2 + .6, (low + high) / 2, 1.2, high - low], [mid + width / 2 - .6, (low + high) / 2, 1.2, high - low]])
      member(parts, edge, along, out / 2, rise, [w, hh, out], white, finishes.paint);
    const a = onEdge(edge, mid - width / 2, .05, y + 6), b = onEdge(edge, mid + width / 2, .05, y + 6), c = onEdge(edge, mid + width / 2, out, low), d = onEdge(edge, mid - width / 2, out, low);
    parts.flat([a, b, c, a, c, d].flat(), '#d4d6d3', finishes.paint);
    // The yellow round AK& mark over the frame, and on the side the white plate that leans out as it rises.
    const [lx, , lz] = onEdge(edge, mid - width * .25, out + .05, 0), mark = new THREE.Matrix4().makeRotationY(Math.atan2(edge.nx, edge.nz)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).setPosition(lx, high + 1.6, lz);
    parts.add(new THREE.CylinderGeometry(1.1, 1.1, .1, 32), mark, '#f2c400', { ...finishes.paint, glow: .4 });
    const side = frontEdge(edges, 47), run = Math.min(side.length - 1, 14), along = side.length * .35;
    const p = onEdge(side, along - run / 2, .05, y + 9), q = onEdge(side, along + run / 2, .05, y + 9), r = onEdge(side, along + run / 2, 2.6, y + podium), t = onEdge(side, along - run / 2, 2.6, y + podium);
    parts.flat([p, q, r, p, r, t].flat(), '#e9eae7', finishes.paint);
    for (let k = 1; k < 7; k++) { const u = along - run / 2 + k * run / 7, a1 = onEdge(side, u, .07, y + 9), a2 = onEdge(side, u, 2.62, y + podium); parts.bar(a1, a2, .03, '#c9cbc8', { sides: 4, ...finishes.metal }); }
  }
}

export const hongdaeBuildings = {
  '홍익대학교 정문(홍문관)': {
    sources: ['gis_buildings/11440000248140', 'osm/way/1441620363'], facing: 315, surveyHeight: 64.75, draw: drawHongmun,
  },
  'KT&G 상상마당 홍대': {
    sources: ['gis_buildings/11440000282410', 'osm/way/299797614'], facing: 90, surveyHeight: 28.1, draw: drawSangsang,
  },
  // 사진: 분홍빛 회색 석재 테두리 안의 청색 유리 격자, 계단 옆 경사로, 유리문 위 긴 차양.
  마포평생학습관: {
    sources: ['gis_buildings/11440000024020'], facing: 300, draw,
    table: { facing: 300, floors: 5, kind: 'punched', frontKind: 'curtain', wall: '#beaba3', glass: '#3f6a82', mullion: '#8d989c', roof: '#7f8582', finish: 'stone',
      grid: { bay: 3.4, pier: .9, pierDepth: .35, sill: 1.1 }, plinth: { h: 1.2, color: '#9a918a' }, parapet: { h: 1.1, color: '#b39f96' }, lit: .5,
      top: [{ at: [.5, .5], size: [6, 3, 5], color: '#a8988f' }] },
    extra: both(stoneFrame(4.5, 5.5, '#beaba3'), canopy(11, 3.4, 3.6, '#f1f0ea')),
  },
  // 사진: 가로 줄눈의 갈색 석판, 창이 거의 없는 계단식 측벽, 중앙의 청록 유리 세로 띠와 유리 캐노피.
  '연세대학교 김대중도서관': {
    sources: ['gis_buildings/11440000208660', 'gis_buildings/11440000269630'], facing: 200, draw,
    table: { facing: 200, floors: 5, kind: 'blank', wall: '#a78b73', jointColor: '#86705d', glass: '#3f8a86',
      roof: '#6f726f', finish: 'stone', parapet: { h: 1.0, color: '#8f7764' } },
    extra: both(glassStrip(4.2, '#3f8a86', '#9aa4a3', .92), canopy(7, 2.8, 3.6, '#c9d6d6'), emblem(2.4, 19, '#2a4f8f', .72)),
  },
  // 사진: 회백색 판재의 두 날개와 중앙 푸른 격자 커튼월, 기둥 뒤로 물러난 1층.
  마포중앙도서관: {
    sources: ['gis_buildings/11440000480030'], facing: 180, draw,
    table: { facing: 180, floors: 6, kind: 'ribbon', frontKind: 'curtain', wall: '#d6d5cf', glass: '#4e7ea0', mullion: '#c4c8c8', roof: '#8a8f8d',
      grid: { bay: 2.2, sill: 1.3 }, ground: { h: 5, glass: '#3f5961', frame: '#3b3f41' }, parapet: { h: 1.2, color: '#dcdad3' } },
    extra: canopy(16, 4, 5.2, '#e4e2dc'),
  },
  // 사진: 미색 판재, 층마다 어긋난 검청색 창, 자주색 'MAPO 소금나루도서관' 간판.
  마포소금나루도서관: {
    sources: ['osm/way/1546680609'], facing: 200, draw,
    table: { facing: 200, floors: 3, kind: 'punched', wall: '#d3c3a9', glass: '#2f4552', roof: '#7d8380', finish: 'render',
      grid: { bay: 3.6, pier: 1.6, sill: 1.0 }, ground: { h: 3.2, glass: '#36474c' }, parapet: { h: .9, color: '#c7b69c' } },
    extra: band(8.6, .9, '#7d2f6e', .5, .35, .12),
  },
  // 사진: 왼쪽 옅은 청록 커튼월 상자와 오른쪽 베이지 석재 수직 벽, 하부 긴 차양.
  마포구립서강도서관: {
    sources: ['gis_buildings/11440000140610'], facing: 181, draw,
    table: { facing: 181, floors: 5, kind: 'punched', frontKind: 'curtain', wall: '#c5b69f', glass: '#8fbcc0', mullion: '#b8c4c4', roof: '#7c817f', finish: 'stone',
      grid: { bay: 1.5, pier: .7, sill: 1.0 }, ground: { h: 4.2, glass: '#3e5358', frame: '#33383a' }, parapet: { h: 1, color: '#bdb6a8' } },
    extra: canopy(20, 3, 4, '#d9dad6', .45),
  },
  // 사진: 황회색 석판, 정면의 작은 세로창, 비어 있는 1층과 ㄱ자 문틀, 돌출 석판 명패.
  이한열기념관: {
    sources: ['gis_buildings/11440000295700'], facing: 25, draw,
    table: { facing: 25, floors: 4, kind: 'punched', wall: '#bbae99', glass: '#2c3a3f', roof: '#5f625f', finish: 'stone',
      grid: { bay: 3.6, pier: 2.6, sill: 1.0 }, ground: { h: 3.2, glass: '#1d2123', frame: '#6b5a48' }, parapet: { h: .8, color: '#ad9f89' }, lit: .3 },
    extra: band(3.9, .7, '#c7bba6', .45, .3, .3),
  },
  // 사진: 적벽돌과 밝은 석재의 2층 주택, 녹색 기와 우진각 지붕, 흰 처마선.
  '최규하 가옥': {
    sources: ['gis_buildings/11440000288390'], facing: 237, draw,
    table: { facing: 237, floors: 2, kind: 'punched', wall: '#975d49', glass: '#2f3b3f', roof: '#4b4f53', finish: 'brick',
      grid: { bay: 2.6, pier: 1.2, sill: .9 }, plinth: { h: 1.0, color: '#c5baac' }, parapet: { h: .3, color: '#e8e4da' }, lit: .2 },
    extra: (parts, item) => hippedRoof(parts, item.ring, item.baseY + item.heightM, 2.2, '#5f8f6a'),
  },
  // 사진: 둥근 모서리의 황갈색 타일 본체, 상층의 짙은 녹색 띠창, 지붕 위 철골.
  탈영역우정국: {
    sources: ['gis_buildings/11440000139130'], facing: 270, draw,
    table: { facing: 270, floors: 2, kind: 'ribbon', wall: '#a86f4f', glass: '#2e4a3f', roof: '#767a78', finish: 'tile',
      grid: { bay: 1.4, sill: 1.4 }, parapet: { h: .7, color: '#9c6547' }, lit: .3 },
  },
  // 극장은 지하에 있다. 사진의 주인공은 입구 위로 깊게 돌출한 푸른 간판 상자와 남색 계단 벽이다. 위층 외관은 표현값.
  극장PLOT: {
    sources: ['gis_buildings/11410000427650'], facing: 137, draw,
    table: { facing: 137, floors: 5, kind: 'punched', wall: '#8c8a86', glass: '#303b3f', roof: '#6d706f', finish: 'concrete',
      grid: { bay: 3, pier: .8 }, ground: { h: 3.6, glass: '#24344d', frame: '#334969' }, parapet: { h: .8, color: '#7c7a76' } },
    extra: both(signBox([2.6, 1.6, 1.8], 4.6, '#334969', .3), stairDown(1.6, 4, '#2f6bd1', .3)),
  },
  // 사진: 은회색 패널, 광장 쪽 푸른 격자 커튼월, 떠 있는 곡선 차양.
  마포아트센터: {
    sources: ['gis_buildings/11440000321610'], facing: 113, draw,
    table: { facing: 113, floors: 5, kind: 'ribbon', frontKind: 'curtain', wall: '#cdd0d1', glass: '#3e6578', mullion: '#5b6266', roof: '#7f8482',
      grid: { bay: 2.2, sill: 1.6 }, ground: { h: 5.4, glass: '#3c5158' }, parapet: { h: 1.4, color: '#c3c6c7' } },
    extra: curvedCanopy(26, 6, 9, '#e6e7e3'),
  },
  // 사진: 미색 벽과 층마다 두른 주황색 띠, 모서리를 감싼 통유리.
  신촌문화발전소: {
    sources: ['gis_buildings/11410001216200'], facing: 143, draw,
    table: { facing: 143, floors: 4, kind: 'punched', frontKind: 'curtain', wall: '#e4dcd1', glass: '#3a5560', mullion: '#4a5054', roof: '#606463', finish: 'render',
      grid: { bay: 3, pier: 1.4, sill: 1.1 }, parapet: { h: 1.1, color: '#be7d39' },
      bands: [{ y: 4, h: .7, color: '#be7d39', depth: .45, finish: 'paint' }, { y: 8, h: .7, color: '#be7d39', depth: .45, finish: 'paint' }] },
  },
  // 메세나폴리스몰 안의 곡면 상가 벽: 갈색 금속 루버, 검은 띠에 흰 이름.
  '신한카드 SOL페이 스퀘어': {
    sources: ['gis_buildings/11440000019930'], facing: 360, draw,
    table: { facing: 360, floors: 1, kind: 'curtain', wall: '#675440', glass: '#2a3238', mullion: '#675440', roof: '#4c5052',
      grid: { bay: .6 }, parapet: { h: .6, color: '#26292c' }, lit: .8 },
    extra: band(4.3, .9, '#151617', .9, .5, .3),
  },
  // 지하 극장: 녹슨 갈색 금속 띠와 청록 유리로 둘러싼 지하 계단 마당, 검은 돌출 간판(B1).
  연희예술극장: {
    sources: ['gis_buildings/11410001094410'], facing: 216, draw,
    table: { facing: 216, floors: 8, kind: 'punched', wall: '#c3bcb0', glass: '#2f5a5c', roof: '#757a78', finish: 'stone',
      grid: { bay: 2.8, pier: .8 }, ground: { h: 3.6, glass: '#2c5856' }, parapet: { h: .9, color: '#a99d8b' } },
    extra: both(band(.6, 1.1, '#784d38', .7, .5, 2.2), signBox([1.6, 1.6, 1.6], 3.2, '#121314', .85), stairDown(2.4, 5, '#1f2224', .5)),
  },
  // 지하 공연장. 지상은 연회색 석재의 4층 상가, 상층 한 줄 다섯 칸의 사각창, 1층 유리 점포.
  '콘서트홀 나누': {
    sources: ['gis_buildings/11440000028170'], facing: 255, draw,
    table: { facing: 255, floors: 4, kind: 'punched', wall: '#c3bcae', glass: '#2f3c40', roof: '#686b69', finish: 'stone',
      grid: { bay: 2.6, pier: .9 }, ground: { h: 3.4, glass: '#34464c' }, parapet: { h: .8, color: '#b3ab9c' } },
  },
  // 사진: 적벽돌, 둥근 벽돌 기둥과 반원통 유리창, 검은 세로판의 노랑·녹색 이름.
  포스트극장: {
    sources: ['gis_buildings/11440000295740'], facing: 103, draw,
    table: { facing: 103, floors: 7, kind: 'punched', wall: '#914e3f', glass: '#34464c', roof: '#777c7a', finish: 'brick',
      grid: { bay: 2.8, pier: .8 }, ground: { h: 3.6 }, parapet: { h: .9, color: '#7f4436' } },
    extra: both(column(1.1, 24, '#8a4a3c', .2), band(9, 6, '#141516', .08, .72, .3)),
  },
  // 사진(2023): 높은 건물 옆에 낮게 나온 붉은 입구 벽과 상자형 차양, 흰 'Rollinghall'.
  '홍대 롤링홀': {
    sources: ['gis_buildings/11440000245540'], facing: 114, draw,
    table: { facing: 114, floors: 6, kind: 'punched', wall: '#bfbeb9', glass: '#2c363a', roof: '#666967', finish: 'render',
      grid: { bay: 2.8, pier: .8 }, ground: { h: 3.6, glass: '#262e31' }, parapet: { h: .8, color: '#a9a8a3' } },
    extra: both(band(3.2, 6.4, '#a4302a', .35, .25, .9), canopy(3.4, 1.8, 3, '#1b1c1d', .25)),
  },
  // 높이 상위·이름 있는 건물. 근거 사진은 정본 문서의 부위 표.
  // 사진: 흰 패널 저층부의 끝면에 굵은 흰 틀로 액자처럼 두른 큰 유리창, 그 아래 기울어진 면, 위로 올라가는 유리 탑. 옆 동은 창이 없는 흰 벽.
  'AK플라자 홍대': {
    sources: ['gis_buildings/11440000676010', 'gis_buildings/11440000676000'], facing: 317, draw: drawAk,
    table: { facing: 317, floors: 13 },
  },
  '롯데호텔 L7 홍대': {
    sources: ['gis_buildings/11440000490260'], facing: 317, draw,
    table: { facing: 317, floors: 20, kind: 'curtain', wall: '#46494d', glass: '#4d6271', mullion: '#b0b3b3', roof: '#55595c',
      grid: { bay: 1.8 }, ground: { h: 6, glass: '#3a4348', frame: '#b08a3a' }, parapet: { h: 2.2, color: '#46494d' } },
    extra: both(staggeredFrames(1.8, 3.6, '#2a2c2f'), band(78.6, 1.6, '#f2c230', .25, .2, .3)),
  },
  라이즈호텔: {
    sources: ['gis_buildings/11440000544140'], facing: 138, draw,
    table: { facing: 138, floors: 20, kind: 'punched', frontKind: 'punched', wall: '#414247', glass: '#3d5466', roof: '#4b4d50', finish: 'stone',
      grid: { bay: 3.2, pier: 1.1, sill: 1.1 }, ground: { h: 7, glass: '#2f3a40', frame: '#1e1f21' }, parapet: { h: 1.2, color: '#38393d' } },
  },
  'MERCURE 앰배서더 HOTEL 홍대': {
    sources: ['gis_buildings/11440000617670'], facing: 156, draw,
    table: { facing: 156, floors: 18, kind: 'punched', frontKind: 'curtain', wall: '#d6d3cc', glass: '#4f6270', mullion: '#c8c4bc', roof: '#7a7470', finish: 'render',
      grid: { bay: 1.6, pier: 1, sill: 1 }, ground: { h: 6, glass: '#333b40', frame: '#1c1d1f' }, parapet: { h: 1.4, color: '#cfcbc3' } },
    extra: zigzagFins(1.6, '#ece8df'),
  },
  서교타워: {
    sources: ['gis_buildings/11440000223990'], facing: 137, draw,
    table: { facing: 137, floors: 19, kind: 'punched', wall: '#b49891', glass: '#4e6b62', roof: '#857570', finish: 'stone',
      grid: { bay: 2.6, pier: .8, sill: 1 }, ground: { h: 5, glass: '#3e5a52' }, parapet: { h: 1.4, color: '#a88c85' } },
  },
  LG팰리스빌딩: {
    sources: ['gis_buildings/11440000291480'], facing: 317, draw,
    table: { facing: 317, floors: 18, kind: 'ribbon', wall: '#d8d7ce', glass: '#2f5f63', roof: '#8a8c86', finish: 'stone',
      grid: { bay: 3.4, sill: 1.3 }, ground: { h: 5, glass: '#3a4b50' }, parapet: { h: 1.2, color: '#cfcec5' } },
  },
  파라다이스텔: {
    sources: ['gis_buildings/11440000027680'], facing: 136, draw,
    table: { facing: 136, floors: 19, kind: 'curtain', wall: '#bcb9af', glass: '#3f6e62', mullion: '#939d9b', roof: '#878a85',
      grid: { bay: 1.5 }, ground: { h: 5, glass: '#3a4a46' }, parapet: { h: 1.2, color: '#bcb9af' } },
  },
  '마젤란21 오피스텔': {
    sources: ['gis_buildings/11440000030340'], facing: 136, draw,
    table: { facing: 136, floors: 18, kind: 'curtain', wall: '#cbbca4', glass: '#3e6a8c', mullion: '#a6adb2', roof: '#878580',
      grid: { bay: 1.6 }, ground: { h: 8, glass: '#33474f' }, plinth: { h: 1.2, color: '#b9aa91' }, parapet: { h: 1.2, color: '#cbbca4' } },
    extra: both(column(.55, 8, '#cbbca4', .2, 1.4), column(.55, 8, '#cbbca4', .4, 1.4), column(.55, 8, '#cbbca4', .6, 1.4), column(.55, 8, '#cbbca4', .8, 1.4)),
  },
  미래프라자: {
    sources: ['gis_buildings/11440000306670'], facing: 47, draw,
    table: { facing: 47, floors: 15, kind: 'curtain', wall: '#b5ada1', glass: '#1f3a6a', mullion: '#393f4b', roof: '#7f7a73',
      grid: { bay: 1.3 }, ground: { h: 5, glass: '#2a3a50' }, parapet: { h: 1.2, color: '#b5ada1' } },
  },
  '토로스 쇼핑타워': {
    sources: ['gis_buildings/11440000027340'], facing: 317, draw,
    table: { facing: 317, floors: 11, kind: 'blank', wall: '#878291', jointColor: '#dadae1', joint: 1.6, glass: '#3a3236', roof: '#76737a',
      ground: { h: 9, glass: '#3a2f33', frame: '#1f1f22' }, parapet: { h: 1.2, color: '#9c97a5' } },
    extra: stripes(2.2, '#e4e3ea'),
  },
  제2기숙사: {
    sources: ['gis_buildings/11440000393870'], facing: 344, draw,
    table: { facing: 344, floors: 24, kind: 'punched', wall: '#d3d1c9', glass: '#3e5560', roof: '#7d8180', finish: 'stone',
      grid: { bay: 2.4, pier: 1, sill: 1.1 }, parapet: { h: 1.2, color: '#62676b' } },
  },
  메세나폴리스: {
    sources: ['gis_buildings/11440000239600'], facing: 256, draw,
    table: { facing: 256, floors: 39, kind: 'ribbon', wall: '#8d949a', glass: '#4a6b7c', roof: '#6e7275', finish: 'metal',
      grid: { bay: 1.8, sill: 1.2 }, parapet: { h: 2, color: '#8d949a' }, lit: .55 },
  },
  '마포 한강 2차 푸르지오': {
    sources: ['gis_buildings/11440000396820'], facing: 257, draw,
    table: { facing: 257, floors: 36, kind: 'punched', wall: '#dfdfd8', glass: '#3f5a60', roof: '#365354', finish: 'render',
      grid: { bay: 2.2, pier: 1.1, sill: 1 }, parapet: { h: 3, color: '#365354' }, lit: .55 },
  },
  'DMC 래미안 e편한세상': {
    sources: ['gis_buildings/11410000340210'], facing: 173, draw,
    table: { facing: 173, floors: 35, kind: 'punched', wall: '#e2dad0', glass: '#3d4e55', roof: '#826d60', finish: 'render',
      grid: { bay: 2.4, pier: 1.2, sill: 1 }, parapet: { h: 2.5, color: '#826d60' }, lit: .55 },
  },
  '세브란스병원 본관': {
    sources: ['gis_buildings/11410000467150'], facing: 318, draw,
    table: { facing: 318, floors: 21, kind: 'ribbon', wall: '#e3e5e5', glass: '#5d7380', roof: '#9a9d9e', finish: 'metal',
      grid: { bay: 2.4, sill: 1.4 }, ground: { h: 8, glass: '#3b4a52' }, parapet: { h: 1.6, color: '#e3e5e5' } },
  },
};
