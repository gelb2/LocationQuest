import { dot, speck, stain } from './grain.js';
import { exteriorOf } from './exteriors.js';
import { ink } from './inks.js';
import { fill } from './raster.js';
import { roofShape, slopes } from './roof.js';

const boards = ['#efe6cc', '#bf4130', '#e6a82e', '#2f65a6', '#2f8054', '#2c86a0', '#343840', '#d56c30'].map(color => ink(color)), lettering = ink('#f7f1de'), glass = ink('#3b5d70'), sky = ink('#86b6c6');
const lit = [ink('#ffcf7a', true), ink('#ffe2a4', true), ink('#f3a95a', true)], neon = boards.map((_, index) => ink(['#fff0c8', '#ff7a5c', '#ffd05a', '#7fb4ff', '#8fe6a8', '#7fe0f0', '#ffe2b0', '#ffa25c'][index], true));
const steel = ink('#c3c6c0'), fan = ink('#50575a'), tanks = ['#e3a834', '#3f78a8', '#d5d1c2'].map(color => ink(color)), solar = ink('#2d4468'), door = ink('#5b3f30'), awnings = ['#c4503c', '#3c7d5a', '#3a6ca0'].map(color => ink(color)), worn = ink('#a19c8e'), rust = ink('#96583a'), white = ink('#e9e3d2'), plants = ink('#8fb08a'), soilBed = ink('#7a5a3c'), timber = ink('#b48a58'), soot = ink('#34383c');

/** Walls that face the viewer, one column of pixels at a time. */
function drawWalls(sheet, item, look, full, storey) {
  const { metres, lift, dusk } = sheet, { seed, baseY, ring } = item, rows = Math.max(1, Math.floor(full / storey)), shops = item.shops?.length > 0;
  const turn = ring.reduce((sum, [x, z], index) => index ? sum + ring[index - 1][0] * z - x * ring[index - 1][1] : 0, 0) > 0 ? 1 : -1;
  const unit = storey < 3 ? 2 : storey < 5 ? 4 : 6, edges = [ring, ...item.holes].flatMap((path, hole) => path.slice(1).map((b, index) => [path[index], b, hole ? -turn : turn]));
  for (const [a, b, way] of edges) {
    const nx = (b[1] - a[1]) * way, nz = (a[0] - b[0]) * way, length = Math.hypot(nx, nz);
    if (nz <= 0 || !length) continue;
    const [start, end] = a[0] < b[0] ? [a, b] : [b, a], [ax, ay] = sheet.project(...start, baseY), [bx, by] = sheet.project(...end, baseY), from = Math.round(ax), wide = Math.round(bx) - from;
    if (wide <= 0 || from > sheet.width || from + wide < 0) continue;
    const base = 6.5 - nx / length * 2.6, shift = wide % unit >> 1, entry = Math.floor(wide / 2 / unit) * unit;
    for (let col = Math.max(0, -from); col < Math.min(wide, sheet.width - from); col++) {
      const foot = Math.round(ay + (by - ay) * (col + .5) / wide) - 1, pane = (col - shift + unit * 64) % unit, bay = Math.floor((col - shift) / unit), streak = dot(col + seed, seed >> 8) < 46;
      if (foot - full > sheet.height || foot < 0) continue;
      const lamp = sheet.lampAt(start[0] + (end[0] - start[0]) * (col + .5) / wide, start[1] + (end[1] - start[1]) * (col + .5) / wide + metres * 2);
      for (let up = -1; up <= full; up++) {
        const floor = Math.max(0, Math.floor(up / storey)), part = up - floor * storey, grain = dot(col + seed, up);
        let color = look.wall, tone = base + (up < 1 ? -1.8 : up < storey ? -.7 : 0) + (grain > 226 ? .7 : grain < 20 ? -.7 : 0) - (streak && up > full - storey * 1.6 ? .9 : 0);
        if (look.kind === 'brick' || look.kind === 'tile') tone += up & 1 ? .3 : -.3;
        if (look.kind === 'panel') tone += col % 3 === 0 ? -1.2 : col % 3 === 1 ? .6 : 0;
        if (look.kind === 'panel' && up < 3 && grain > 190) color = rust;
        const inner = floor < rows && col > 0 && col < wide - 1, night = dusk && dot(bay + seed, floor * 5) < 74;
        const window = inner && look.kind !== 'film' && (look.kind !== 'panel' || floor && bay % 3 === 0) && (storey < 3 ? part === 1 && pane === 0 : storey < 5 ? part > 0 && (pane === 1 || pane === 2) : part > 0 && pane > 0 && pane < 5);
        if (window) {
          color = night ? lit[(bay + floor + seed) % 3] : glass;
          tone = night ? 9 : 7.2;
          if (storey > 2 && part === storey - 1 && !night) { color = sky; tone = 7.6 + base * .3; }
          if (storey > 4) {
            if (pane === 1 || pane === 4) { color = look.frame; tone = base; } else if (part === 1) { color = look.trim; tone = base + 1.6; } else if (!night && (pane + part + bay) % 5 === 0) { color = sky; tone = 9.5; }
          }
        } else if (storey > 4 && look.kind !== 'panel' && inner && pane === 0 && part > 0 && part < 3 && (bay * 3 + floor + seed) % 4 === 0) {
          // Air conditioners hang beside the windows.
          color = part === 1 ? fan : steel;
          tone = base + 1.5;
        } else if (look.kind === 'tower' && (pane === 0 && bay % 5 === 0 || floor >= rows - 1)) { color = look.trim; tone = base + .4; }
        if (look.kind === 'tower' && up > 1 && up < full - 1) {
          // Stair shafts and balcony lines break up a long block.
          const shaft = (col - shift + 64 * 14) % (storey < 3 ? 14 : 24);
          if (shaft < 2) { color = look.trim; tone = base + (shaft ? -1.2 : .8); } else if (part === 0 && floor % 5 === 0) tone += 1.1;
        }
        if (look.kind === 'glass' && floor < rows && !night) {
          color = part === 0 ? look.frame : glass;
          tone = part === 0 ? base + 2.4 : base - .2 + ((col + up + seed) % 11 < 2 ? 3.4 : 0);
          if (pane === 0 && storey > 2) { color = look.frame; tone = base; }
        }
        if (look.kind === 'timber' && (pane === 0 || part === storey - 1)) { color = look.frame; tone = base; }
        if (shops && floor === 0 && storey > 2 && up >= 0) {
          const shop = Math.floor(col / (unit * 2)), board = (seed + shop * 3) % boards.length;
          if (part >= storey - (storey > 4 ? 2 : 1)) {
            color = dusk ? neon[board] : boards[board];
            tone = dusk ? 8.6 : 8.2;
            if (storey > 4 && part === storey - 2 && col % (unit * 2) > 1 && dot(col, shop + seed) > 110) { color = board === 0 || board === 2 ? soot : lettering; tone = 9; }
          } else if (storey > 3 && part === storey - (storey > 4 ? 3 : 2) && (seed + shop) % 3 === 0) { color = col & 1 ? white : awnings[(seed + shop) % 3]; tone = base + 2; }
          else { color = dusk ? lit[(shop + seed) % 3] : col % unit === 0 ? look.frame : glass; tone = dusk ? 8.2 : 6.4 + (part > 0 ? 1.4 : 0); }
        } else if (!shops && storey > 3 && floor === 0 && col >= entry && col < entry + 2 && up >= 0 && part < storey - 1 && wide > unit * 2) { color = door; tone = base + .5; }
        if (up >= full - 1) { color = look.trim; tone = base + (grain > 232 ? -1.5 : 2.2); }
        if (col === 0) tone += 1; else if (col === wide - 1) tone -= 1.5;
        const glow = lamp - up / lift / 14;
        sheet.put(from + col, foot - up, baseY + Math.max(0, up) / lift, color, tone + Math.max(0, glow) * 4, Number(glow > .16));
      }
    }
  }
}

/** The long axis and the middle of the outline, for ridges and seams. */
function axisOf(ring) {
  let best = 0, axis = [1, 0], x = 0, z = 0;
  for (let index = 1; index < ring.length; index++) {
    const dx = ring[index][0] - ring[index - 1][0], dz = ring[index][1] - ring[index - 1][1], length = Math.hypot(dx, dz);
    x += ring[index][0] / (ring.length - 1);
    z += ring[index][1] / (ring.length - 1);
    if (length > best) { best = length; axis = dx < 0 ? [-dx / length, -dz / length] : [dx / length, dz / length]; }
  }
  return { axis, x, z };
}

function drawRoof(sheet, item, look, full) {
  const { metres, lift } = sheet, { seed } = item, top = item.baseY + full / lift;
  const rings = [item.ring, ...item.holes].map(ring => ring.map(([x, z]) => { const [px, py] = sheet.project(x, z, item.baseY); return [px, py - full]; }));
  let left = Infinity, high = Infinity, right = -Infinity, low = -Infinity;
  for (const [x, y] of rings[0]) { left = Math.min(left, x); right = Math.max(right, x); high = Math.min(high, y); low = Math.max(low, y); }
  if (right < 0 || low < 0 || left > sheet.width || high > sheet.height) return;
  left = Math.floor(left) - 2; high = Math.floor(high) - 2;
  const width = Math.ceil(right) - left + 4, height = Math.ceil(low) - high + 4, mask = new Uint8Array(width * height);
  fill(rings.map(ring => ring.map(([x, y]) => [x - left, y - high])), width, height, (row, from, to) => mask.fill(1, row * width + from, row * width + to));
  const { axis: [ux, uz], x: cx, z: cz } = axisOf(item.ring), color = look.roofs[seed % look.roofs.length], pitched = look.roof === 'tiles' || look.roof === 'hanok', small = width < 14 || height < 12, seam = Math.max(5, Math.round(4 / metres));
  for (let row = 1; row < height - 1; row++) for (let col = 1; col < width - 1; col++) {
    const at = row * width + col;
    if (!mask[at]) continue;
    const sx = left + col, sy = high + row;
    if (sx < 0 || sy < 0 || sx >= sheet.width || sy >= sheet.height) continue;
    const [px, pz] = sheet.plan(sx, sy, top), dx = px * metres - cx, dz = pz * metres - cz, across = dz * ux - dx * uz, along = dx * ux + dz * uz, grain = dot(px, pz);
    const north = !mask[at - width], west = !mask[at - 1], south = !mask[at + width], east = !mask[at + 1];
    let paint = color, tone = 9 + stain(px, pz) * .8 + (grain < 14 ? -1.2 : grain > 244 ? .9 : 0);
    if (pitched) {
      // Rows of tiles run down both sides of the ridge.
      tone = (across < 0 ? 9.9 : 6.9) + (Math.floor(Math.abs(across) / Math.max(1, metres)) & 1 ? .5 : -.5) + (grain > 230 ? .8 : 0);
      if (Math.abs(across) < metres * .55) { paint = look.roof === 'hanok' ? white : color; tone = look.roof === 'hanok' ? 8 : 12; }
      if (south || east) tone -= 2;
      if (look.roof === 'hanok' && (north || west) && grain > 90) tone += 1.6;
    } else if (look.roof === 'film') {
      // Vegetables show through the film between the hoops.
      const hoop = Math.floor(along / Math.max(1.5, metres * 2)) & 1;
      if (!hoop && Math.abs(across) > metres && grain > 120) paint = plants;
      tone = 7.8 - across * .9 + (hoop ? .8 : -.4);
      if (Math.abs(across + 1.2) < metres * .6) tone = 11;
      if (south || east) tone -= 2;
    } else if (look.roof === 'metal') {
      const rib = Math.floor(along / Math.max(1, metres)) % 4;
      tone += rib === 0 ? -1.5 : rib === 1 ? .9 : 0;
      if (speck(px, pz) + stain(px, pz) > 1.02) { paint = rust; tone -= .6; }
      if (Math.abs(across) < metres * .6) tone = 11.5;
      if (north || west) { paint = look.trim; tone = 11; } else if (south || east) { paint = look.trim; tone = 7; }
    } else {
      if (metres < 1 && !small) {
        if (stain(px + seed % 60, pz) + speck(px, pz) * .4 > .82) { paint = worn; tone -= .5; }
        if ((px % seam === 0 || pz % seam === 0) && grain > 130) tone -= .6;
      }
      if (north || west) { paint = small ? color : grain > 244 ? rust : look.trim; tone = grain > 236 ? 7.6 : small ? 10.4 : metres < .7 && (px + pz) % 6 === 0 ? 12.5 : 11; } else if (south || east) { paint = small ? color : look.trim; tone = small ? 8 : 9.2; } else if (!small && (!mask[at - 2 * width] || !mask[at - 2])) tone -= 3;
    }
    if (sheet.shadedAt(px, pz, top)) tone -= 3.4;
    sheet.put(sx, sy, top + .2, paint, tone);
  }
  if (metres > 1.3 || pitched || small || look.roof === 'film') return;
  // Stair heads, tanks, machines and panels stand on flat roofs.
  const box = (col, row, wide, deep, tall, paint, kind) => {
    for (let y = -1; y <= deep; y++) for (let x = -1; x <= wide; x++) if (!mask[(row + y) * width + col + x]) return false;
    for (let y = 0; y < deep + 1; y++) for (let x = 0; x < wide + tall; x++) if (mask[(row + y) * width + col + x + 1]) sheet.put(left + col + x + 1, high + row + y + (y === deep ? 0 : 1) - 1, top + .25, color, 5);
    for (let x = 0; x < wide; x++) {
      for (let y = 0; y < deep; y++) {
        const ruled = kind === 'solar' ? (x + y) % 3 === 0 : kind === 'machine' && x === wide >> 1 && y === deep >> 1;
        sheet.put(left + col + x, high + row + y - tall, top + 2, ruled ? kind === 'solar' ? sky : fan : paint, ruled ? 8 : y === 0 || x === 0 ? 11.6 : 9.8);
      }
      for (let y = 0; y < tall; y++) sheet.put(left + col + x, high + row + deep - 1 - y, top + 1.9, kind === 'stairs' && x === wide >> 1 && y < tall - 1 ? door : paint, x === wide - 1 ? 4.4 : 6.4);
    }
    return true;
  };
  const px = size => Math.max(2, Math.round(size / metres)), things = Math.min(14, 1 + Math.floor(width * height * metres * metres / 60)), home = look.roof === 'slab' && !['glass', 'tower'].includes(look.kind);
  const hall = Math.min(12, Math.max(3.2, Math.sqrt(width * height) * metres * .2));
  const spot = (index, wide, deep) => [3 + dot(index * 13, seed >> 4 & 255) % Math.max(1, width - wide - 6), 3 + dot(seed >> 12 & 255, index * 29) % Math.max(1, height - deep - 6)];
  for (let index = 0; index < things; index++) {
    const pick = dot(seed & 255, index * 7 + (seed >> 8 & 31)), kind = index === 0 ? 'stairs' : ['tank', 'machine', home ? 'garden' : 'machine', 'solar', 'machine', home ? 'laundry' : 'duct', home ? 'deck' : 'duct'][pick % 7];
    if (kind === 'solar' && (metres > .7 || pick > 120) || metres > .7 && ['garden', 'laundry', 'deck'].includes(kind)) continue;
    const [wide, deep, tall, paint] = {
      stairs: [px(hall), px(hall * .75), px(Math.min(3.6, hall * .7) * .62), look.wall], tank: [px(1.7), px(1.5), px(1.1), tanks[seed % 3]], machine: [px(1.5), px(1.1), px(.7), steel], solar: [px(4), px(2.4), 1, solar],
      garden: [px(2.6), px(1.4), 1, soilBed], deck: [px(2.2), px(1.8), 1, timber], duct: [px(5), px(.7), px(.5), steel], laundry: [px(3), 1, 1, steel],
    }[kind], [col, row] = spot(index, wide, deep);
    if (!box(col, row, wide, deep, tall, paint, kind) || kind !== 'garden' && kind !== 'laundry') continue;
    // Rooftop vegetables and washing lines.
    for (let x = 0; x < wide; x++) for (let y = 0; y < (kind === 'garden' ? deep : Math.max(2, Math.round(.9 / metres))); y++) {
      if (kind === 'garden' ? (x + y) % 2 : x % 3 < 2) sheet.put(left + col + x, high + row + y - 1 + (kind === 'laundry' ? 1 : 0), top + 2.4, kind === 'garden' ? plants : boards[(seed + Math.floor(x / 3)) % boards.length], kind === 'garden' ? 8.5 : 9.4 - y * .6);
    }
  }
}

export function drawBuilding(sheet, item) {
  const look = exteriorOf(item), { lift, metres } = sheet, storey = Math.max(2, Math.round(3.1 * lift)), floors = Math.max(1, Math.min(item.floors, Math.round(item.heightM / 2.6)));
  const roof = metres < 2 && look.kind !== 'film' ? roofShape(item) : undefined;
  // Low houses keep a readable front when the map is small.
  const least = look.roof === 'film' ? 1 : Math.min(floors, metres > 2 ? 1 : metres > 1 ? 2 : 3) * storey + 1, full = Math.max(metres < 2 ? 1 : least, Math.round((roof?.wall ?? item.heightM) * lift));
  // 길 위에 뜬 건물은 3D와 같은 기둥 사이로 길이 보인다.
  for (const [x, foot, z] of item.posts ?? []) {
    const [px, top] = sheet.project(x, z, item.baseY), [, bottom] = sheet.project(x, z, foot);
    const radius = Math.max(.5, .6 / metres);
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(sheet.height, bottom); y++) {
      const half = y - top < 1.5 * lift ? radius * 1.8 : radius;
      for (let col = Math.round(px - half); col < Math.round(px + half); col++) sheet.put(col, y, item.baseY - (y - top) / lift, look.trim, col < px ? 8 : 6);
    }
  }
  drawWalls(sheet, item, look, full, storey);
  if (roof) slopes(sheet, item, roof, look);
  else drawRoof(sheet, item, look, full);
}
