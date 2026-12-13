// 정본: [동대문 부위별 정본](../../../design/landmarks/DONGDAEMUN-CANON.md)
// The named buildings of 동대문: the markets on the stream and the fashion towers around DDP. Every value comes from the canon's tables.
import * as THREE from 'three';
import { bakeVerticalAO, chiseled } from './mesh-utils.js';

const stone = { rough: .86 }, paint = { rough: .62 }, metal = { rough: .42, metal: .55 }, glass = { rough: .14, metal: .5, glow: .12 };
const flat = y => () => y;

/** A dressed granite plinth along an edge: chiseled blocks of `course` height, each shaded toward its foot. */
function plinth(parts, edge, y, course, depth, hex) {
  const count = Math.max(1, Math.round(edge.length / 1.8)), bay = edge.length / count;
  for (let i = 0; i < count; i++) {
    const at = (i + .5) * bay, block = chiseled(bay - .04, course, depth, 17 + i);
    const matrix = new THREE.Matrix4().makeRotationY(Math.atan2(-edge.tz, edge.tx))
      .setPosition(edge.a[0] + edge.tx * at + edge.nx * depth / 2, y + course / 2, edge.a[1] + edge.tz * at + edge.nz * depth / 2);
    parts.add(block, matrix, hex, stone);
  }
}

/** A sign box on legs above a roof: a steel frame, a face of `colour` and a pale panel where the letters stand. */
function roofSign(parts, edge, along, roof, width, height, colour, panel, tools) {
  const { panel: slab } = tools, legs = Math.max(2, Math.round(width / 6));
  for (let i = 0; i <= legs; i++) {
    const at = along - width / 2 + width * i / legs, x = edge.a[0] + edge.tx * at - edge.nx * 1.4, z = edge.a[1] + edge.tz * at - edge.nz * 1.4;
    parts.bar([x, roof, z], [x, roof + 2.4, z], .09, '#3d4144', metal);
    parts.bar([x, roof, z], [x + edge.nx * 1.2, roof + 2.4, z + edge.nz * 1.2], .06, '#3d4144', metal);
  }
  slab(parts, edge, along, roof + 2.4 + height / 2, width, height, colour, paint, { depth: .5, inset: -1.4 });
  slab(parts, edge, along, roof + 2.4 + height / 2, width * .86, height * .62, panel, { rough: .5, glow: .8 }, { depth: .08, inset: -.88 });
}

/** Shopfronts under a run of shop signs: rolling shutters and glass behind, signs of the listed colours above. */
function shopRow(parts, edge, y, tools, signs, { shop = 3.3, sign = 1.1 } = {}) {
  const { panel } = tools, count = Math.max(1, Math.round(edge.length / 4.2)), bay = edge.length / count;
  for (let i = 0; i < count; i++) {
    const at = (i + .5) * bay, open = i % 3 !== 1;
    panel(parts, edge, at, y + shop / 2, bay * .9, shop - .2, open ? '#2c3438' : '#9aa0a2', open ? glass : metal, { depth: .06, inset: .03 });
    panel(parts, edge, at, y + shop + sign / 2, bay * .94, sign, signs[i % signs.length], { rough: .45, glow: .55 }, { depth: .22 });
    panel(parts, edge, i * bay, y + (shop + sign) / 2, .34, shop + sign, '#b9b8b0', stone, { depth: .3 });
  }
}

/** 평화시장: three storeys of ribbon windows over a row of shops on the stream, a blue name box on the roof. */
function pyeonghwa(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf, panel } = tools;
  for (const item of shells) {
    const y = item.baseY, h = spec.displayHeight, edges = faces(item.ring), front = frontOf(edges, spec.facing);
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 6)) {
      const facing = edge === front || edge.nx * front.nx + edge.nz * front.nz > .7;
      if (facing) shopRow(parts, edge, y, tools, spec.signs);
      for (const [level, height] of spec.ribbons) {
        panel(parts, edge, edge.length / 2, y + level, edge.length - .6, height, '#3c4a52', glass, { depth: .05, inset: .03 });
        const mullions = Math.round(edge.length / 1.5);
        for (let i = 1; i < mullions; i++) panel(parts, edge, edge.length * i / mullions, y + level, .08, height, '#c8cac6', metal, { depth: .16 });
      }
      panel(parts, edge, edge.length / 2, y + h - .3, edge.length, .6, '#dcdcd5', stone, { depth: .28 });
    }
    // The name box stands over the west end of the stream front (P01).
    if (item.ring.length > 4 && front.length > 40) roofSign(parts, front, front.tx > 0 ? 16 : front.length - 16, y + h, 22, 4.2, spec.box, '#eef0ef', tools);
  }
}

/** 동대문종합시장: white blocks ribbed with full-height fins, dark window strips between, name frames on the roof. */
function jonghap(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf, panel } = tools;
  const [main] = shells;
  for (const item of shells) {
    const y = item.baseY, h = item.heightM, edges = faces(item.ring), front = frontOf(edges, spec.facing), storeys = Math.max(1, Math.round(h / spec.storey));
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 6)) {
      shopRow(parts, edge, y, tools, spec.signs);
      const fins = Math.max(1, Math.round(edge.length / 4.2));
      for (let floor = 1; floor < storeys; floor++) {
        panel(parts, edge, edge.length / 2, y + floor * spec.storey + spec.storey * .55, edge.length - .5, spec.storey * .42, '#34414a', glass, { depth: .05, inset: .03 });
      }
      for (let i = 0; i <= fins; i++) panel(parts, edge, Math.min(edge.length - .3, Math.max(.3, edge.length * i / fins)), y + 4.4 + (h - 4.4) / 2, .55, h - 4.4, '#e4e2dc', paint, { depth: .7 });
      panel(parts, edge, edge.length / 2, y + h - .35, edge.length, .7, '#efede7', paint, { depth: .5 });
    }
    if (item === main) for (const along of [.3, .7]) roofSign(parts, front, front.length * along, y + h, 30, 5.5, spec.box, '#f4f3ee', tools);
  }
}

/** 광장시장: the corner gate's red and cream brick courses under a black name band that wraps the corner. */
function gwangjang(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, panel } = tools;
  for (const item of shells) {
    const y = item.baseY, h = item.heightM, edges = faces(item.ring);
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 3)) {
      for (let band = 4.6; band < h - 3.2; band += 1.2) panel(parts, edge, edge.length / 2, band + .3, edge.length, .6, '#a8473a', { rough: .88 }, { depth: .06 });
      panel(parts, edge, edge.length / 2, y + h - 1.6, edge.length, 2.2, '#1d1f20', paint, { depth: .45 });
      shopRow(parts, edge, y, tools, ['#7b3c34', '#2f4a63', '#d9cfa9'], { shop: 3.4, sign: .9 });
    }
  }
}

/** A glass skin folded into slanted planes (T01): every `band` metres the face kinks out and back, the kink moving across the face
 *  from band to band, with a metal grid along the folds and the floors. */
function foldedSkin(parts, edge, y0, y1, { band, fold, glass: tint, mullion, storey }) {
  const bands = Math.max(1, Math.round((y1 - y0) / band)), step = (y1 - y0) / bands, columns = 6;
  const at = (u, row) => {
    const peak = (row % 2 ? .3 : .7), crease = 1 - Math.abs(u - peak) / Math.max(peak, 1 - peak);
    const out = .08 + fold * crease * (row % 2 ? 1 : .6), along = edge.length * u, y = y0 + row * step;
    return [edge.a[0] + edge.tx * along + edge.nx * out, y, edge.a[1] + edge.tz * along + edge.nz * out];
  };
  for (let row = 0; row < bands; row++) {
    const grid = [row, row + 1].map(r => Array.from({ length: columns + 1 }, (_, c) => at(c / columns, r)));
    // Dark glass between the frames; at night the floors behind it are lit.
    parts.skin(grid, tint, { ...glass, glow: .55 });
    for (let c = 0; c <= columns; c++) parts.bar(grid[0][c], grid[1][c], .34, mullion, { sides: 4, ...metal });
    for (let floor = 0; floor * storey < step - .1; floor++) {
      const t = floor * storey / step;
      for (let c = 0; c < columns; c++) {
        const a = grid[0][c].map((v, k) => v + (grid[1][c][k] - v) * t), b = grid[0][c + 1].map((v, k) => v + (grid[1][c + 1][k] - v) * t);
        parts.bar(a, b, .22, mullion, { sides: 4, ...metal });
      }
    }
  }
}

/** A tower of `storeys` floors: stone frame or glass skin, corner glass, a podium and a crown, from its spec. */
function fashionTower(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf, panel } = tools;
  const [item] = shells, y = item.baseY, h = item.heightM, edges = faces(item.ring), front = frontOf(edges, spec.facing);
  const storey = (h - spec.podium) / spec.storeys, top = y + h - spec.crown;
  envelope(parts, item, foundation(item, ground), flat(top), spec.wall, spec.roof);
  for (const edge of edges.filter(edge => edge.length >= 3)) {
    const bays = Math.max(1, Math.round(edge.length / spec.bay));
    plinth(parts, edge, y - .2, 1.1, .35, '#8c8980');
    // Podium: shop glass with a deep canopy.
    panel(parts, edge, edge.length / 2, y + spec.podium / 2 + .9, edge.length - .4, spec.podium - 1.8, spec.podiumGlass, glass, { depth: .06, inset: .03 });
    panel(parts, edge, edge.length / 2, y + 5.6, edge.length, .45, '#c9c9c3', metal, { depth: 2.4 });
    // Shaft: a folded glass skin, or one pane per bay and floor framed by the stone grid or held in the glass skin.
    if (spec.folds && edge.length > 12) {
      foldedSkin(parts, edge, y + spec.podium, top, { band: spec.folds[0], fold: spec.folds[1], glass: spec.glass, mullion: spec.mullion ?? '#a9b1b5', storey });
      continue;
    }
    for (let floor = 0; floor < spec.storeys; floor++) {
      const level = y + spec.podium + (floor + .5) * storey;
      panel(parts, edge, edge.length / 2, level, edge.length - .3, storey * (spec.grid ? .62 : .9), spec.glass, glass, { depth: .05, inset: .03 });
      if (spec.grid) panel(parts, edge, edge.length / 2, level + storey * .5, edge.length, storey * .3, spec.wall, stone, { depth: .22 });
    }
    if (spec.grid) for (let i = 0; i <= bays; i++) panel(parts, edge, Math.min(edge.length - .25, Math.max(.25, edge.length * i / bays)), (y + spec.podium + top) / 2, .5, top - y - spec.podium, spec.wall, stone, { depth: .3 });
    else for (let i = 1; i < bays; i++) panel(parts, edge, edge.length * i / bays, (y + spec.podium + top) / 2, .12, top - y - spec.podium, spec.mullion, metal, { depth: .14 });
  }
  // Billboards on the front, as the photographs show them, and a crown that steps back.
  const ahead = (spec.folds?.[1] ?? 0) + .1;
  for (const [lift, height, wide] of spec.boards ?? []) {
    panel(parts, front, front.length / 2, y + lift, front.length * wide + .8, height + .8, '#2e3133', metal, { depth: .3, inset: ahead });
    // The advertising face itself is the ground-ads layer's (SKY-ADS-CANON 지상 광고판 자리); the model keeps the cabinet only.
    panel(parts, front, front.length / 2, y + lift, front.length * wide, height, '#353a40', metal, { depth: .06, inset: ahead + .3 });
  }
  const center = item.ring.slice(1).reduce(([sx, sz], [x, z]) => [sx + x, sz + z], [0, 0]).map(sum => sum / (item.ring.length - 1));
  const inset = ratio => ({ ring: item.ring.map(([x, z]) => [center[0] + (x - center[0]) * ratio, center[1] + (z - center[1]) * ratio]) });
  envelope(parts, inset(.86), flat(top - .1), flat(top + spec.crown * .55), spec.crownWall ?? spec.wall, spec.roof);
  envelope(parts, inset(.62), flat(top + spec.crown * .55 - .1), flat(y + h), spec.crownWall ?? spec.wall, spec.roof);
  if (spec.mast) {
    const mast = bakeVerticalAO(new THREE.CylinderGeometry(.22, .5, spec.mast, 8), .7, 1);
    parts.add(mast, [center[0], y + h + spec.mast / 2, center[1]], '#c2c4c4', metal);
  }
  // A glass front that leans out over the street on 두산타워's podium (T01): one sloping skin with a mullion grid on it.
  if (spec.atrium) {
    const [height, lean] = spec.atrium, middle = front.length * .5, half = front.length * .36;
    const at = (along, rise, out) => [front.a[0] + front.tx * along + front.nx * out, y + rise, front.a[1] + front.tz * along + front.nz * out];
    const corner = (side, t) => at(middle + side * half * (1 - .3 * t), height * t, .1 + lean * (1 - t));
    parts.skin([[corner(-1, 0), corner(1, 0)], [corner(-1, 1), corner(1, 1)]], spec.atriumGlass ?? spec.podiumGlass, glass);
    for (let i = 0; i <= 8; i++) {
      const f = i / 8 * 2 - 1;
      parts.bar(at(middle + f * half, 0, lean + .16), at(middle + f * half * .7, height, .26), .07, '#aeb6bb', metal);
    }
    for (let row = 1; row < 6; row++) {
      const t = row / 6;
      parts.bar(corner(-1, t).map((v, k) => v + [front.nx, 0, front.nz][k] * .08), corner(1, t).map((v, k) => v + [front.nx, 0, front.nz][k] * .08), .06, '#aeb6bb', metal);
    }
  }
}

export const dongdaemunBuildings = {
  평화시장: {
    sources: ['gis_buildings/11140000061990', 'gis_buildings/11140000139290', 'osm/way/759409643', 'osm/way/628936822'],
    facing: 0, displayHeight: 13.6, wall: '#cfcfc8', roof: '#8b908b', ribbons: [[5.7, 1.7], [9.1, 1.7], [12.1, 1.3]],
    signs: ['#2f5d8c', '#f0efe8', '#b23b33', '#3d6e52', '#e2c14a'], box: '#2b4e7a', draw: pyeonghwa,
  },
  동대문종합시장: {
    sources: ['gis_buildings/11110000090280', 'gis_buildings/11110000053990', 'gis_buildings/11110000061690'],
    facing: 180, storey: 3.9, wall: '#d9d7d0', roof: '#858d8d', signs: ['#30475e', '#f2f0e9', '#8a5547', '#d7b84c'], box: '#1f3b5e', draw: jonghap,
  },
  광장시장: {
    sources: ['gis_buildings/11110000209130'], facing: 270, wall: '#e2d2b4', roof: '#879fa4', draw: gwangjang,
  },
  두산타워: {
    sources: ['gis_buildings/11140000374420'], facing: 90, storeys: 30, podium: 22, crown: 9, bay: 3.2, grid: true, folds: [7, 3.2], mullion: '#dfe3e5',
    wall: '#d2d5d6', roof: '#6f7272', glass: '#2a3640', podiumGlass: '#33424c', atriumGlass: '#4f7aa3', crownWall: '#c2c2bc', mast: 14, atrium: [22, 5],
    boards: [[42, 30, .2]], draw: fashionTower,
  },
  밀리오레: {
    sources: ['gis_buildings/11140000040530'], facing: 90, storeys: 17, podium: 14, crown: 6, bay: 3.6, grid: true,
    wall: '#c9c4ba', roof: '#7a7d7c', glass: '#334652', podiumGlass: '#2f3f48', boards: [[24, 18, .5]], draw: fashionTower,
  },
  현대시티타워: {
    sources: ['gis_buildings/11140000065100'], facing: 0, storeys: 20, podium: 14, crown: 6, bay: 3.4, grid: false,
    wall: '#9ea4a8', roof: '#747a7c', glass: '#3e5463', mullion: '#c7cbcc', podiumGlass: '#2f4350', boards: [[34, 22, .38]], draw: fashionTower,
  },
  맥스타일: {
    sources: ['gis_buildings/11140000212170'], facing: 90, storeys: 16, podium: 12, crown: 5, bay: 3.4, grid: true,
    wall: '#b8b6b0', roof: '#7a7d7c', glass: '#34444e', podiumGlass: '#2f3f48', boards: [[22, 12, .55]], draw: fashionTower,
  },
};
