// 정본: [동대문 부위별 정본](../../../design/landmarks/DONGDAEMUN-CANON.md)
// The named buildings of 동대문: the markets on the stream and the fashion towers around DDP. Every value comes from the canon's tables.
import * as THREE from 'three';
import { bakeVerticalAO, chiseled } from './mesh-utils.js';
import { marketShops, marketTrades } from './dongdaemun-shops.js';

const stone = { rough: .86 }, paint = { rough: .62 }, metal = { rough: .42, metal: .55 }, glass = { rough: .14, metal: .5, glow: .12 };
const flat = y => () => y;

/** A dressed granite plinth along an edge: chiseled blocks of `course` height, each shaded toward its foot. */
function plinth(parts, edge, y, course, depth, hex) {
  const count = Math.max(1, Math.round(edge.length / 1.8)), bay = edge.length / count;
  for (let i = 0; i < count; i++) {
    const at = (i + .5) * bay, block = () => chiseled(bay - .04, course, depth, 17 + i);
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
  slab(parts, edge, along, roof + 2.4 + height / 2, width * .9, height * .8, colour, { rough: .5, glow: .5 }, { depth: .08, inset: -.88 });
}

// The shop names on the market signs are the markets' ground-floor shops in the shop list (dongdaemun-shops.js), then their trades.
// Cloth bolts and boxes: low-saturation tones.
const goods = ['#8a7566', '#6f7680', '#cfc6b5', '#7d7a68', '#a8957a', '#6e6560', '#bdb5a6'];
const ccw = ring => THREE.ShapeUtils.area(ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z))) > 0;
function ringFaces(ring) {
  const positive = ccw(ring);
  return ring.slice(1).map(([bx, bz], n) => {
    const [ax, az] = ring[n], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    return { a: [ax, az], b: [bx, bz], length, tx, tz, nx: positive ? tz : -tz, nz: positive ? -tx : tx };
  }).filter(face => face.length > .1);
}
function frontFace(edges, bearing) {
  const angle = bearing * Math.PI / 180, match = face => face.nx * Math.sin(angle) - face.nz * Math.cos(angle);
  return edges.reduce((best, face) => face.length * Math.max(0, match(face)) ** 4 > best.length * Math.max(0, match(best)) ** 4 ? face : best);
}

/** Every shop bay and roof name box of a market, the same list for the model and for its printed words. */
function marketSigns(name, spec, shells) {
  const bays = [], roofs = [], [main] = shells, small = name === '광장시장';
  const shop = small ? 3.4 : 3.3, sign = small ? .9 : name === '평화시장' ? 1.7 : 1.1, faces = small ? ['#22386a', '#7b3c34'] : spec.signs;
  for (const item of shells) {
    const edges = ringFaces(item.ring), front = frontFace(edges, spec.facing), y = item.baseY;
    const rows = name === '평화시장' ? edges.filter(edge => edge.length >= 6 && (edge === front || edge.nx * front.nx + edge.nz * front.nz > .7))
      : edges.filter(edge => edge.length >= (small ? 3 : 6));
    for (const edge of rows) {
      const count = Math.max(1, Math.round(edge.length / 4.2)), bay = edge.length / count;
      for (let i = 0; i < count; i++) {
        const k = bays.length;
        bays.push({ edge, at: (i + .5) * bay, y, bay, shop, sign, open: i % 3 !== 1, face: faces[(i * 5 + 3) % 7 < 5 ? 0 : 1 + i % (faces.length - 1)], name: k < marketShops[name].length ? marketShops[name][k] : marketTrades[name][k % marketTrades[name].length], i });
      }
    }
    if (name === '평화시장' && item.ring.length > 4 && front.length > 40) roofs.push({ edge: front, at: front.tx > 0 ? 18 : front.length - 18, roof: y + spec.displayHeight, width: 28, height: 6.5, words: '평화시장' });
    if (name === '동대문종합시장' && item === main) for (const along of [.3, .7]) roofs.push({ edge: front, at: front.length * along, roof: y + item.heightM, width: 30, height: 5.5, words: '동대문종합시장' });
  }
  return { bays, roofs };
}

/** A shop bay: an open front shows lit shelves of goods under a rolled shutter, a closed one its ribbed shutter; a sign board above. */
function shopBay(parts, { edge, at, y, bay, shop, sign, open, face, i }, panel) {
  if (open) {
    panel(parts, edge, at, y + shop / 2, bay * .9, shop - .2, '#d9c49a', { rough: .7, glow: .55 }, { depth: .06, inset: .03 });
    for (let shelf = 0; shelf < 3; shelf++) {
      for (let pile = 0; pile < 4; pile++) {
        panel(parts, edge, at + (pile - 1.5) * bay * .21, y + .7 + shelf * .8, bay * .18, .42, goods[(i * 3 + shelf * 2 + pile) % goods.length], { rough: .9, glow: .25 }, { depth: .08, inset: .09 });
      }
    }
    panel(parts, edge, at, y + shop - .25, bay * .92, .3, '#8e9396', metal, { depth: .25, inset: .03 });
  } else {
    panel(parts, edge, at, y + shop / 2, bay * .9, shop - .2, '#9aa0a2', metal, { depth: .06, inset: .03 });
    for (let rib = 1; rib < 8; rib++) panel(parts, edge, at, y + .1 + rib * (shop - .2) / 8, bay * .9, .04, '#7d8486', metal, { depth: .02, inset: .09 });
  }
  panel(parts, edge, at, y + shop + sign / 2, bay * .96, sign, face, { rough: .45, glow: .5 }, { depth: .22 });
  panel(parts, edge, at - bay / 2, y + (shop + sign) / 2, .34, shop + sign, '#b9b8b0', stone, { depth: .3 });
}

/** Draws a market's shops and roof name boxes. */
function shops(parts, name, spec, shells, tools) {
  const { bays, roofs } = marketSigns(name, spec, shells);
  for (const bay of bays) shopBay(parts, bay, tools.panel);
  for (const roof of roofs) roofSign(parts, roof.edge, roof.at, roof.roof, roof.width, roof.height, spec.box, '#eef0ef', tools);
}

/** The markets' words in the plan's own frame: each shop's name on its sign, the roof names, 광장시장's gate band. */
export function marketPlan(plan, local, ground) {
  if (!plan) return plan;
  const placed = plan.name === '광장시장' ? gwangjangPlan(plan, local, ground) : plan;
  const spec = dongdaemunBuildings[plan.name], { bays, roofs } = marketSigns(plan.name, spec, plan.shells);
  const [ax, az] = plan.axis ?? [0, 1], turn = Math.atan2(ax, az), c = Math.cos(turn), s = Math.sin(turn);
  const turnIn = ([wx, wz]) => [wx * c - wz * s, wx * s + wz * c];
  const board = (edge, along, out, y, size, words) => {
    const [x, z] = turnIn([edge.a[0] + edge.tx * along + edge.nx * out - plan.point[0], edge.a[1] + edge.tz * along + edge.nz * out - plan.point[1]]);
    return { at: [x, y - plan.floor, z], run: turnIn([edge.nz, -edge.nx]), size, words };
  };
  const words = [
    ...bays.map(bay => ({ ...board(bay.edge, bay.at, .235, bay.y + bay.shop + bay.sign / 2, [bay.bay * .9, bay.sign * .86], bay.name), face: bay.face })),
    ...roofs.map(roof => ({ ...board(roof.edge, roof.at, -.79, roof.roof + 2.4 + roof.height / 2, [roof.width * .86, roof.height * .74], roof.words), face: spec.box, big: true })),
  ];
  return { ...placed, marketWords: words };
}

/** Prints the market words onto the sheet: white Hangul on each sign's own colour. */
export function marketBoards(sheet, plan, write) {
  const cache = new Map(), many = [];
  const box = (face, words, big) => {
    const key = face + words + big;
    if (!cache.has(key)) cache.set(key, sheet.add(big ? 512 : 256, big ? 128 : 64, (ctx, width, height) => {
      ctx.fillStyle = face;
      ctx.fillRect(0, 0, width, height);
      write(ctx, words, [width * .06, height * .1, width * .88, height * .8], '#f6f4ee', 800);
    }));
    return cache.get(key);
  };
  for (const { at, run, size, words, face, big } of plan.marketWords) many.push({ at, run, size, box: box(face, words, big) });
  if (plan.gateBoard) many.push({ ...gwangjangBoard(sheet, plan, write), run: [1, 0] }, { at: plan.gateMural, run: [1, 0], size: [17.2, 4.7], box: gwangjangMural(sheet, write) });
  return { many };
}

/** 평화시장: three storeys of ribbon windows over a row of shops on the stream, a blue name box on the roof. */
function pyeonghwa(parts, shells, ground, local, spec, tools) {
  shops(parts, '평화시장', spec, shells, tools);
  const { envelope, faces, foundation, frontOf, panel } = tools;
  for (const item of shells) {
    const y = item.baseY, h = spec.displayHeight, edges = faces(item.ring), front = frontOf(edges, spec.facing);
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 6)) {
      for (const [level, height] of spec.ribbons) {
        panel(parts, edge, edge.length / 2, y + level, edge.length - .6, height, '#6f7e86', glass, { depth: .05, inset: .03 });
        const mullions = Math.round(edge.length / 1.5);
        for (let i = 1; i < mullions; i++) panel(parts, edge, edge.length * i / mullions, y + level, .08, height, '#c8cac6', metal, { depth: .16 });
      }
      panel(parts, edge, edge.length / 2, y + h - .3, edge.length, .6, '#dcdcd5', stone, { depth: .28 });
    }
    // The name box stands over the west end of the stream front (P01).
  }
}

/** 동대문종합시장 (J01): white panel walls with long glass bands, tall advertising boards on the front, and 동대문쇼핑타운's gold glass block. */
function jonghap(parts, shells, ground, local, spec, tools) {
  shops(parts, '동대문종합시장', spec, shells, tools);
  const { envelope, faces, foundation, frontOf, panel } = tools;
  const [main] = shells;
  for (const item of shells) {
    const y = item.baseY, h = item.heightM, edges = faces(item.ring), front = frontOf(edges, spec.facing), storeys = Math.max(1, Math.round(h / spec.storey));
    const gold = item !== main && item.heightM > 8;
    envelope(parts, item, foundation(item, ground), flat(y + h), gold ? spec.goldGlass : spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 6)) {
      if (gold) {
        // A gold curtain wall: mullions every 1.5 m and a transom per floor.
        panel(parts, edge, edge.length / 2, y + 4.4 + (h - 4.4) / 2, edge.length - .3, h - 4.6, spec.goldGlass, { rough: .18, metal: .75, glow: .2 }, { depth: .05, inset: .03 });
        for (let at = 1.5; at < edge.length; at += 1.5) panel(parts, edge, at, y + 4.4 + (h - 4.4) / 2, .1, h - 4.6, '#8a7a52', metal, { depth: .12 });
        for (let floor = 1; floor < storeys; floor++) panel(parts, edge, edge.length / 2, y + floor * spec.storey + 1, edge.length - .3, .14, '#8a7a52', metal, { depth: .12 });
        continue;
      }
      // White panel joints, then one continuous glass band per floor.
      for (let at = 2.4; at < edge.length; at += 2.4) panel(parts, edge, at, y + 4.4 + (h - 4.4) / 2, .05, h - 4.6, '#c9c7c0', paint, { depth: .04, inset: .02 });
      for (let floor = 1; floor < storeys; floor++) {
        panel(parts, edge, edge.length / 2, y + floor * spec.storey + spec.storey * .5, edge.length - 1.2, spec.storey * .34, '#2f3d47', glass, { depth: .05, inset: .03 });
      }
      panel(parts, edge, edge.length / 2, y + h - .35, edge.length, .7, '#efede7', paint, { depth: .5 });
    }
    if (item !== main) continue;
    // Tall advertising boards hung on the front (J01): cabinets only, the faces are the ground-ads layer's.
    for (const along of [.12, .5, .88]) panel(parts, front, front.length * along, y + 4.4 + (h - 4.4) * .5, 5, (h - 4.4) * .8, '#353a40', metal, { depth: .3, inset: .2 });
  }
}

// [longitude, latitude, front width, height]: the east gate is a wide front with rounded corners (G01).
const gwangjangGate = [126.998049, 37.5701803, 30, 15];

/** Where 광장시장's east gate tower stands in the plan's own frame, and its name board there (G01). */
export function gwangjangPlan(plan, local, ground) {
  if (!plan) return plan;
  const [lon, lat, , tall] = gwangjangGate, [gx, gz] = local(lon, lat), [ax, az] = plan.axis, turn = Math.atan2(ax, az);
  const spot = out => {
    const [wx, wz] = [gx + ax * out - plan.point[0], gz + az * out - plan.point[1]];
    return [wx * Math.cos(turn) - wz * Math.sin(turn), wx * Math.sin(turn) + wz * Math.cos(turn)];
  };
  const [x, z] = spot(1.8), [mx, mz] = spot(.24), floor = ground(gx, gz) - plan.floor;
  return { ...plan, gate: [gx, gz], gateBoard: [x, floor + tall - 1.9, z], gateMural: [mx, floor + 9.8, mz] };
}

/** The mural over the passage (G01): a black-and-white drawing of a tiled gate roof with its eaves turned up, and the market's name. */
function gwangjangMural(sheet, write) {
  return sheet.add(560, 196, (ctx, width, height) => {
    ctx.fillStyle = '#eeede8';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#3a3a38';
    ctx.lineWidth = 3;
    const roof = (cx, base, span, rise) => {
      ctx.beginPath();
      ctx.moveTo(cx - span, base - rise * .35);
      ctx.quadraticCurveTo(cx - span * .55, base, cx, base - rise * .05);
      ctx.quadraticCurveTo(cx + span * .55, base, cx + span, base - rise * .35);
      ctx.moveTo(cx - span * .8, base - rise * .1);
      ctx.lineTo(cx - span * .35, base - rise);
      ctx.lineTo(cx + span * .35, base - rise);
      ctx.lineTo(cx + span * .8, base - rise * .1);
      ctx.stroke();
      for (let k = -6; k <= 6; k++) { ctx.beginPath(); ctx.moveTo(cx + k * span * .1, base - rise * .05); ctx.lineTo(cx + k * span * .07, base - rise * .9); ctx.stroke(); }
    };
    roof(200, 110, 150, 70);
    roof(200, 170, 120, 45);
    ctx.fillStyle = '#8e8c86';
    for (let k = 0; k < 7; k++) ctx.fillRect(95 + k * 32, 122, 6, 40);
    write(ctx, '광장시장', [380, 60, 160, 70], '#2a2a28', 800);
  });
}

/** The black name band's words: 광장시장 and KWANG JANG MARKET in white. */
export function gwangjangBoard(sheet, plan, write) {
  const box = sheet.add(640, 200, (ctx, width, height) => {
    ctx.fillStyle = '#17191a';
    ctx.fillRect(0, 0, width, height);
    write(ctx, '광장시장', [16, 2, width - 32, 156], '#f6f4ee', 900);
    write(ctx, 'KWANG JANG MARKET', [150, 160, width - 300, 36], '#f6f4ee', 700);
  });
  return { at: plan.gateBoard, size: [11, 2.7], box };
}

/** 광장시장 (G01): cream walls with equal red and cream brick courses, and at the east gate a tower above the building with a dark red
 *  brick frame round the passage, a white mural board over it, shop light inside, and a black name band leaning out at the top. */
function gwangjang(parts, shells, ground, local, spec, tools) {
  shops(parts, '광장시장', spec, shells, tools);
  const { envelope, faces, foundation, panel } = tools;
  const courses = (edge, from, to, base) => { for (let band = from; band < to - .3; band += 1.2) panel(parts, edge, edge.length / 2, base + band + .3, edge.length, .6, '#b0402f', { rough: .88 }, { depth: .06 }); };
  for (const item of shells) {
    const y = item.baseY, h = item.heightM, edges = faces(item.ring);
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 3)) {
      courses(edge, 4.6, h - 1, y);
    }
  }
  const [lon, lat, wide, tall] = gwangjangGate, [gx, gz] = local(lon, lat), y = ground(gx, gz), deep = 12, round = 3;
  const out = spec.facing * Math.PI / 180, f = [Math.sin(out), -Math.cos(out)], side = [-f[1], f[0]];
  const at = (u, v) => [gx + f[0] * u + side[0] * v, gz + f[1] * u + side[1] * v];
  // A front wider than it is tall with both street corners rounded (G01), on a block reaching back into the market.
  const arc = (grow, n = 7) => [
    ...Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * Math.PI / 2, r = round + grow; return [-round + r * Math.sin(a), -wide / 2 + round - r * Math.cos(a), Math.sin(a), -Math.cos(a)]; }),
    ...Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * Math.PI / 2, r = round + grow; return [-round + r * Math.cos(a), wide / 2 - round + r * Math.sin(a), Math.cos(a), Math.sin(a)]; }),
  ];
  const ring = [at(-deep, -wide / 2), ...arc(0).map(([u, v]) => at(u, v)), at(-deep, wide / 2), at(-deep, -wide / 2)];
  envelope(parts, { ring }, flat(y - .2), flat(y + tall), spec.wall, spec.roof);
  const edges = faces(ring), front = edges.reduce((best, edge) => edge.length > best.length && edge.nx * f[0] + edge.nz * f[1] > .9 ? edge : best, edges[0]);
  for (const edge of edges) courses(edge, 3.2, tall - 3.2, y);
  // The gate on the flat front: a dark red brick frame round a two-storey passage lit by its shops, people at its mouth; the mural over it is printed (gwangjangBoard).
  panel(parts, front, front.length / 2, y + 6.2, 19, 12.4, '#7a2219', stone, { depth: .1, inset: .06 });
  panel(parts, front, front.length / 2, y + 3.6, 12, 7.2, '#4a3a2a', { rough: .8, glow: .3 }, { depth: .06, inset: .17 });
  for (const row of [6.4, 4.2, 2]) panel(parts, front, front.length / 2, y + row, 11.6, .16, '#f3dca2', { rough: .5, glow: 1.4 }, { depth: .03, inset: .24 });
  for (let k = 0; k < 8; k++) panel(parts, front, front.length / 2 + (k < 4 ? -5.2 : 5.2) + (k % 2) * .5 * (k < 4 ? 1 : -1), y + .9 + (k % 4) * 1.2, .6, 1, goods[k % goods.length], { rough: .9, glow: .3 }, { depth: .1, inset: .24 });
  for (const [v, look] of [[-2.6, 0], [-1.1, 1], [.4, 2], [1.8, 3], [3.1, 1]]) {
    const [x, z] = at(.7, v);
    parts.box([.46, 1.65, .32], [x, y + .83, z], ['#3b4a63', '#7b3c34', '#2f2f2f', '#5d6b4f'][look], { rough: .8 });
    parts.box([.24, .24, .24], [x, y + 1.78, z], '#c69c7c', { rough: .8 });
  }
  panel(parts, front, front.length / 2, y + 9.8, 17.4, 4.8, '#ecebe6', paint, { depth: .06, inset: .17 });
  // The name band leans out over the street and follows the front round both corners; its words are the board.
  const top = y + tall - 3.4;
  parts.skin([0, 3.0].map(lift => arc(.9, 9).map(([u, v, nu, nv]) => { const [x, z] = at(u + nu * lift * .25, v + nv * lift * .25); return [x, top + lift, z]; })), '#17191a', { rough: .5 });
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
/** GIS gives the tower's register height and floors to small outlines on its other lots (DONGDAEMUN-CANON 패션 건물): those stand as low annexes. */
function annexes(parts, shells, ground, spec, { envelope, faces, foundation, panel }) {
  for (const item of shells.slice(1)) {
    const y = item.baseY, h = spec.annexHeight;
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.annexWall ?? '#bdbab2', spec.roof);
    for (const edge of faces(item.ring).filter(edge => edge.length >= 3)) {
      for (let level = 4.4; level < h - 1; level += 3.6) panel(parts, edge, edge.length / 2, y + level, edge.length - .4, 1.5, '#3a4850', glass, { depth: .05, inset: .03 });
    }
  }
}

function fashionTower(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf, panel } = tools;
  if (spec.annexHeight) annexes(parts, shells, ground, spec, tools);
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
    facing: 0, displayHeight: 13.6, wall: '#e4e0d4', roof: '#8b908b', ribbons: [[6.2, 1.3], [9.4, 1.3], [12.2, 1.0]],
    signs: ['#22386a', '#2f5d8c', '#b23b33', '#1f4f3a'], box: '#22386a', draw: pyeonghwa,
  },
  동대문종합시장: {
    sources: ['gis_buildings/11110000090280', 'gis_buildings/11110000053990', 'gis_buildings/11110000061690'],
    facing: 180, storey: 3.9, wall: '#e6e5e0', roof: '#858d8d', goldGlass: '#b0934f', signs: ['#22386a', '#2f5d8c', '#8a5547'], box: '#1f3b5e', draw: jonghap,
  },
  광장시장: {
    sources: ['gis_buildings/11110000209130'], facing: 270, wall: '#e8d8b8', roof: '#879fa4', draw: gwangjang,
  },
  두산타워: {
    sources: ['gis_buildings/11140000374420'], facing: 90, storeys: 30, podium: 22, crown: 9, bay: 3.2, grid: true, folds: [7, 3.2], mullion: '#dfe3e5',
    wall: '#d2d5d6', roof: '#6f7272', glass: '#2a3640', podiumGlass: '#33424c', atriumGlass: '#2a3640', crownWall: '#c2c2bc', mast: 14, atrium: [22, 5],
    boards: [[42, 30, .2]], draw: fashionTower,
  },
  밀리오레: {
    sources: ['gis_buildings/11140000040530', 'gis_buildings/11140000042900', 'gis_buildings/11140000080170', 'gis_buildings/11140000202430'], annexHeight: 10.5, facing: 90, storeys: 17, podium: 14, crown: 6, bay: 3.6, grid: true,
    wall: '#c9c4ba', roof: '#7a7d7c', glass: '#334652', podiumGlass: '#2f3f48', boards: [[24, 18, .5]], draw: fashionTower,
  },
  현대시티타워: {
    sources: ['gis_buildings/11140000065100', 'gis_buildings/11140000022260', 'gis_buildings/11140000071630', 'gis_buildings/11140000082120', 'gis_buildings/11140000116310', 'gis_buildings/11140000158600'], annexHeight: 14, facing: 0, storeys: 20, podium: 14, crown: 6, bay: 3.4, grid: false,
    wall: '#9ea4a8', roof: '#747a7c', glass: '#3e5463', mullion: '#c7cbcc', podiumGlass: '#2f4350', boards: [[34, 22, .38]], draw: fashionTower,
  },
  맥스타일: {
    sources: ['gis_buildings/11140000212170'], facing: 90, storeys: 16, podium: 12, crown: 5, bay: 3.4, grid: true,
    wall: '#b8b6b0', roof: '#7a7d7c', glass: '#34444e', podiumGlass: '#2f3f48', boards: [[22, 12, .55]], draw: fashionTower,
  },
};
