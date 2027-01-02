import { drawBuilding } from './building.js';
import { drawBridge, drawCar, drawClutter, drawDeck, drawFence, drawPost, drawSpot, drawStructure, roadDir } from './furniture.js';
import { dot } from './grain.js';
import { groundPaint } from './ground.js';
import { tableFor } from './inks.js';
import { castShade, layPlan, plant, strew } from './plan.js';
import { rise } from './projection.js';
import { drawSolid } from './solid-picture.js';
import { drawTree } from './tree.js';
import { land } from './world.js';

const sunSlope = { day: .92, dusk: .52 };

/**
 * Draws one rectangle of the picture. `left` and `top` are picture pixels counted from the middle of the region.
 * `cover` marks what stands in front of the street (2 for a deck of a bridge or viaduct, 1 for anything else) and `ripples` the bright water.
 */
export function drawTile(world, { metres, dusk, ...frame }) {
  // One more pixel on every side, so the edges of things meet those of the next tile.
  const left = frame.left - 1, top = frame.top - 1, width = frame.width + 2, height = frame.height + 2;
  const { ground, slope } = world, lift = rise / metres, middle = [(left + width / 2) * metres, (top + height / 2) * metres];
  // On the heights of a whole city the search for a row starts from the low ground nearby. A region starts from its own zero.
  const deep = (world.level?.(...middle) ?? 0) * rise;
  // The ground a row shows lies further south the higher it is.
  const rowOf = (px, sy, guess) => {
    let y = guess;
    for (let pass = 0; pass < 10; pass++) y = (y + ground(px * metres, (sy + y * lift) * metres)) / 2;
    return y;
  };
  let low = Infinity, high = -Infinity, start = ground(middle[0], middle[1] + deep);
  for (let row = 0; row <= 6; row++) for (let col = 0; col <= 6; col++) {
    start = rowOf(left + width * col / 6, top + height * row / 6, start);
    low = Math.min(low, start);
    high = Math.max(high, start);
  }
  const north = Math.floor(top + (low - 5) * lift), reach = top + height + (high + 5) * lift, edge = Math.ceil(9 / metres) + 5;
  const tallest = Math.max(10, ...world.buildings([left * metres - 130, north * metres - 130, (left + width) * metres + 12, reach * metres + 80]).map(item => item.heightM));
  const cast = Math.min(170, Math.ceil(tallest / (Math.SQRT2 * metres * sunSlope[dusk ? 'dusk' : 'day']))) + edge, south = Math.ceil(reach + tallest * lift) + edge;
  const plan = layPlan(world, metres, { x0: left - cast, z0: north - cast, width: width + cast + edge, height: south - north + cast });
  const trees = plant(world, plan, metres), shade = castShade(plan, metres, sunSlope[dusk ? 'dusk' : 'day']);

  const size = width * height, inks = new Uint8Array(size), tones = new Float32Array(size), heights = new Float32Array(size), floors = new Float32Array(size), raised = new Uint8Array(size), glow = new Float32Array(dusk ? plan.width * plan.height : 0), warm = new Uint8Array(size);
  const shadedAt = (px, pz, y) => {
    const col = px - plan.x0, row = pz - plan.z0;
    return col >= 0 && row >= 0 && col < plan.width && row < plan.height && shade[row * plan.width + col] > y + .6;
  };
  const sheet = {
    // 다리와 고가의 상판을 칠하는 동안 참이다. 그 위를 달리는 전동차는 제 상판에 가리지 않는다.
    deck: false,
    metres, width, height, lift, dusk, ground, slope, shadedAt,
    project: (x, z, y) => [x / metres - left, z / metres - y * lift - top],
    plan: (sx, sy, y) => [left + sx, Math.floor(top + sy + y * lift + .5)],
    deckAt: (px, pz) => plan.decks[(pz - plan.z0) * plan.width + px - plan.x0],
    streetAt: (px, pz) => { const kind = plan.kinds[(pz - plan.z0) * plan.width + px - plan.x0]; return kind >= land.road && kind <= land.walk; },
    floor: (x, y, at) => { if (x >= 0 && y >= 0 && x < width && y < height) floors[y * width + x] = at; },
    lampAt: (x, z) => dusk ? glow[plan.at(x, z)] || 0 : 0,
    shaded: (x, z, y) => shadedAt(Math.floor(x / metres), Math.floor(z / metres), y),
    put(x, y, at, ink, tone, lamplit = 0) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const index = y * width + x;
      if (at < heights[index]) return;
      heights[index] = at;
      inks[index] = ink;
      tones[index] = tone;
      raised[index] = sheet.deck ? 2 : 1;
      warm[index] = lamplit;
    },
    darken(x, y, at, amount) {
      const index = y * width + x;
      if (x >= 0 && y >= 0 && x < width && y < height && !raised[index] && Math.abs(heights[index] - at) < 2) tones[index] -= amount;
    },
  };

  const posts = world.posts([left * metres - 14, north * metres - 14, (left + width) * metres + 14, reach * metres + 24]);
  if (dusk) for (const { kind, point: [x, z], toRoad, heightM = 7, y, across } of posts) if (kind === 'lamp') {
    const [dx, dz] = roadDir(toRoad);
    const wide = y !== undefined && across ? Math.min(heightM * 1.25, across / 2) : heightM * 1.25;
    const offset = y !== undefined && across ? Math.max(0, wide - .5) : 1.75;
    const spread = wide / metres, cx = (x + dx * offset) / metres - plan.x0, cz = (z + dz * offset) / metres - plan.z0;
    for (let row = Math.max(0, Math.floor(cz - spread)); row < Math.min(plan.height, cz + spread); row++) for (let col = Math.max(0, Math.floor(cx - spread)); col < Math.min(plan.width, cx + spread); col++) {
      const part = 1 - Math.hypot(col + .5 - cx, row + .5 - cz) / spread;
      if (part > 0) glow[row * plan.width + col] = Math.max(glow[row * plan.width + col], part);
    }
  }

  const paint = groundPaint(plan, metres), ripples = new Uint8Array(size);
  for (let sy = 0; sy < height; sy++) {
    let y = rowOf(left, top + sy, ground(left * metres, (top + sy) * metres + deep));
    for (let sx = 0; sx < width; sx++) {
      const x = (left + sx + .5) * metres;
      let pz = top + sy + .5 + y * lift;
      y = ground(x, pz * metres);
      pz = Math.floor(top + sy + .5 + y * lift);
      const index = sy * width + sx, at = (pz - plan.z0) * plan.width + left + sx - plan.x0, { ink, tone } = paint(left + sx, pz), wet = plan.kinds[at] === land.water;
      let light = tone + (wet ? 0 : slope(x, pz * metres));
      if (shade[at] > y + .6) light -= 3.5;
      else if (plan.tops[at + plan.width] > y + 2 || plan.tops[at + 1] > y + 2) light -= 1;
      if (dusk && glow[at] > 0) { light += glow[at] * 3.6; warm[index] = Number(glow[at] * 1.5 > .12 + dot(left + sx, pz) / 400); }
      if (wet && tone > 9) ripples[index] = 1;
      inks[index] = ink;
      tones[index] = light;
      heights[index] = floors[index] = y;
    }
  }

  const near = [left * metres - 12, north * metres - 12, (left + width) * metres + 12, reach * metres + 12];
  sheet.deck = true;
  for (const item of world.bridges(near)) drawBridge(sheet, item);
  for (const item of world.decks(near)) drawDeck(sheet, item);
  sheet.deck = false;
  for (const item of world.structures?.(near) ?? []) drawStructure(sheet, item);
  for (const item of world.fences(near)) if (!item.solid) drawFence(sheet, item);
  for (const item of plan.buildings) if (!item.solid) drawBuilding(sheet, item);
  for (const page of world.solids([left * metres, top * metres, (left + width) * metres, (top + height) * metres], near)) drawSolid(sheet, page);
  for (const item of world.cars(near)) drawCar(sheet, item);
  for (const item of strew(plan, metres, world.placementOrigin)) drawClutter(sheet, item);
  for (const item of posts) drawPost(sheet, item);
  for (const item of world.spots(near)) if (!item.solid && item.kind !== '타워') drawSpot(sheet, item);
  // A tower reaches into the tiles north of it: those look as far south as its height stands up.
  for (const item of world.spots([near[0], near[1], near[2], near[3] + 240 * rise])) if (item.kind === '타워' && !item.solid) drawSpot(sheet, item);
  for (const item of trees) drawTree(sheet, item);

  // A thing stands out from what lies behind and below it.
  const tables = [tableFor(dusk ? 'dusk' : 'day'), tableFor('lamp')], pixels = new Uint32Array(frame.width * frame.height), cover = new Uint8Array(frame.width * frame.height), glints = [];
  for (let row = 0; row < frame.height; row++) for (let col = 0; col < frame.width; col++) {
    const index = (row + 1) * width + col + 1, above = index - width;
    let tone = tones[index];
    if (raised[index]) { if (heights[index] - heights[index + 1] > 3) tone -= 1.2; } else if (raised[above] && heights[above] - heights[index] < 3) tone -= 1.5;
    cover[row * frame.width + col] = heights[index] > floors[index] + 1.3 ? raised[index] : 0;
    if (ripples[index] && !raised[index]) glints.push(row * frame.width + col);
    pixels[row * frame.width + col] = tables[warm[index]][inks[index] * 16 + Math.max(0, Math.min(15, Math.round(tone)))];
  }
  return { pixels, cover, ripples: Uint32Array.from(glints) };
}
