import { Color, Float32BufferAttribute } from 'three';
import { GeometryBatch, addBatch } from '../geometry.js';
import { face, relief } from './exterior-geometry.js';
import { shopSignUV } from './terminal-materials.js';

const streetBays = [1.02, .78, 1.15, 1.36, .92, 1.13, .71, .77, 1.02, 1.09, .8, 1.2,
  1.18, .8, .75, 1.18, .93, 1.13, .64, 1.42, .87, .93, 1.2, .8, 1.26, .81];
const shopSignsByBay = new Map([[3, 0], [5, 1], [18, 2], [24, 3]]);

function glazedWall(batches, tint, wall, low, high, shade) {
  const { frame, glass } = batches;
  face(frame, wall, 0, wall.length, low, high, .028);
  const columns = Math.round(wall.length / 1.83);
  const width = wall.length / columns;
  const breaks = [0, .12, .32, .42, .62, .73, .91, 1];
  const paint = new Color();
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < breaks.length - 1; row++) {
      const bottom = low + (high - low) * breaks[row];
      const top = low + (high - low) * breaks[row + 1];
      const value = ((col * 13 + row * 19 + col * row * 7) % 23) / 22;
      const spandrel = [0, 2, 4].includes(row);
      paint.setRGB(spandrel ? .49 : .65, spandrel ? .61 : .78, spandrel ? .73 : .86);
      paint.multiplyScalar(shade * (.87 + value * .24));
      face(glass, wall, col * width + .041, (col + 1) * width - .041,
        bottom + .033, top - .033, .075);
      for (let i = 0; i < 6; i++) tint.push(paint.r, paint.g, paint.b);
    }
  }
}

// Texture coordinates in units of 5 m, as the concrete photograph is laid.
const metric = (from, to, bottom, top) => [[from / 5, bottom / 5], [to / 5, bottom / 5], [to / 5, top / 5], [from / 5, top / 5]];

/** The service side: precast panels with their joints, and windows set back in deep surrounds with a sill, a mullion and a transom.
 * Each pane is tinted a little differently and some have a blind let down behind them. */
function rearWall({ white, frame, pane, joint }, wall, low, high, tint) {
  face(white, wall, 0, wall.length, low, high, .03, metric(0, wall.length, 0, high - low));
  const storeys = 4, bays = Math.max(1, Math.round(wall.length / 5.2));
  const height = (high - low) / storeys, width = wall.length / bays, paint = new Color();
  for (let storey = 1; storey < storeys; storey++) face(joint, wall, 0, wall.length, low + storey * height - .015, low + storey * height + .015, .034);
  for (let bay = 1; bay < bays; bay++) face(joint, wall, bay * width - .015, bay * width + .015, low, high, .034);
  for (let storey = 0; storey < storeys; storey++) {
    for (let bay = 0; bay < bays; bay++) {
      const from = (bay + .12) * width, to = (bay + .88) * width, bottom = low + (storey + .34) * height, top = low + (storey + .78) * height;
      const mid = (from + to) / 2, cross = bottom + (top - bottom) * .7, key = (storey * 7 + bay * 13 + storey * bay * 5) % 17 / 16;
      for (const [left, right] of [[from, mid], [mid, to]]) {
        // A blind behind the glass shows pale over the part it covers; bare panes reflect the sky.
        const covered = key > .62 ? .35 + key * .5 : 0;
        paint.setRGB(.30, .37, .40).multiplyScalar(.86 + key * .3);
        if (covered) paint.lerp(new Color(.62, .61, .57), covered);
        face(pane, wall, left, right, bottom, top, .045);
        for (let i = 0; i < 6; i++) tint.push(paint.r, paint.g, paint.b);
      }
      relief(white, wall, from - .16, from, bottom - .1, top + .14, .03, .22);
      relief(white, wall, to, to + .16, bottom - .1, top + .14, .03, .22);
      relief(white, wall, from - .16, to + .16, top, top + .16, .03, .24);
      relief(white, wall, from - .22, to + .22, bottom - .13, bottom, .03, .3);
      relief(frame, wall, mid - .035, mid + .035, bottom, top, .045, .1);
      relief(frame, wall, from, to, cross - .03, cross + .03, .045, .1);
      relief(frame, wall, from, to, bottom, bottom + .05, .045, .1);
      relief(frame, wall, from, to, top - .05, top, .045, .1);
    }
  }
}

function storefront(batches, wall, floor, podium, bays, signs) {
  const { board, frame, shop, white, liner, shopSigns } = batches;
  const unit = wall.length / bays.reduce((sum, width) => sum + width, 0);
  relief(white, wall, 0, wall.length, floor - .12, floor + .45, -.06, .25);
  relief(white, wall, 0, wall.length, floor + 3.66, floor + podium, -.1, .31);
  let left = 0;
  for (const [i, scale] of bays.entries()) {
    const width = unit * scale;
    relief(white, wall, left, left + .46, floor + .23, floor + 3.66, -.08, .25);
    face(board, wall, left + .47, left + width - .08, floor + 2.89, floor + 3.6, .077);
    const sign = signs?.get(i);
    if (sign !== undefined) {
      face(shopSigns, wall, left + .5, left + width - .17, floor + 2.99, floor + 3.55, .138, shopSignUV(sign));
    }
    face(frame, wall, left + .46, left + width - .06, floor + .28, floor + 2.88, .063);
    const panes = 3 + i % 2;
    for (let pane = 0; pane < panes; pane++) {
      const paneWidth = (width - .63) / panes;
      const start = left + .51 + paneWidth * pane;
      face(shop, wall, start, start + paneWidth - .081, floor + .41, floor + 2.83, .102);
    }
    if (i % 5 === 2) {
      relief(liner, wall, left + .5, left + width - .16, floor + 2.74, floor + 2.95, .05, 1.24);
    }
    if (i % 7 === 4) {
      face(white, wall, left + width * .56, left + width - .18, floor + .46, floor + 2.81, .124);
    }
    left += width;
  }
}

function louverBand(batches, wall, start, end, bottom, top) {
  const { louver, frame } = batches;
  face(frame, wall, start, end, bottom, top, .14);
  for (let y = bottom + .1; y < top - .12; y += .29) {
    relief(louver, wall, start, end, y, y + .106, .13, .37);
  }
}

function upperParts(batches, plan) {
  const { roof, liner, frame, white, board, yellow, northSign, southSign, plazaSign, paleBanner } = batches;
  const { sides: { west, south }, floor, eave, signTower } = plan;
  const { start, end, inset, rise } = signTower;
  const top = floor + eave;
  relief(liner, west, start, end, top, top + rise, -inset, -.28);
  relief(roof, west, start, end, top + rise, top + rise + .12, -inset, -.27);
  relief(yellow, west, start + .56, end - .48, top + 1.38, top + rise - .17, -.33, .18);
  face(southSign, west, start + .6, end - .52, top + 1.45, top + rise - .24, .19);
  relief(board, south, south.length - inset, south.length - .63, top + .26, top + rise - .16, -1.51, -1.13);
  relief(yellow, south, south.length - inset, south.length - .63, top + .26, top + .52, -1.15, -1.06);

  relief(liner, west, .08, west.length * .68, top - 2.86, top - .08, -.09, .24);
  relief(frame, west, .08, west.length * .68, top - 2.89, top - 2.68, .18, .56);
  face(northSign, west, west.length * .85, west.length * .96, top - 4.6, top - 2.84, .11);
  for (const [material, from, to, top] of [[plazaSign, .657, .704, 13.8], [paleBanner, .741, .788, 14.12]]) {
    face(material, west, west.length * from, west.length * to, floor + 5.6, floor + top, .17);
  }
  relief(white, west, 0, west.length, top - .17, top + .15, -.08, .23);
}

export function terminalMeshes(group, plan, materials, surveyedApronSpan) {
  const batches = Object.fromEntries(Object.keys(materials).map(name => [name, new GeometryBatch()]));
  const { item, sides: { west, south, north }, floor, podium, eave, pavement } = plan;
  const top = floor + eave;
  batches.slab.walls(item, floor - 4.8, top);
  batches.roof.floor(item, () => top);
  const tint = [];
  for (const [wall, shade] of [[west, 1], [south, 1.08], [north, .95]]) {
    glazedWall(batches, tint, wall, floor + podium, top - .18, shade);
  }

  const rearTint = [];
  for (const wall of plan.rear) rearWall(batches, wall, floor - .3, top - .4, rearTint);
  storefront(batches, west, floor, podium, streetBays, shopSignsByBay);
  storefront(batches, north, floor, podium, Array(10).fill(1));
  louverBand(batches, north, 1.3, north.length * .83, floor + 7.4, floor + 10.4);
  louverBand(batches, south, .35, south.length * .86, floor + 2.7, floor + 8.4);
  relief(batches.slab, south, .05, south.length * .84, floor - .25, floor + 3.13, -.11, .25);
  upperParts(batches, plan);
  const start = .5, end = west.length - .5;
  let apronRuns = [[start, end]];
  if (surveyedApronSpan) {
    const originZ = west.at(0, 0)[2], unitZ = west.at(1, 0)[2] - originZ;
    const cuts = surveyedApronSpan.map(z => (z - originZ) / unitZ);
    apronRuns = [[start, Math.min(...cuts, end)], [Math.max(...cuts, start), end]];
  }
  for (const [from, to] of apronRuns) {
    if (to - from < .08) continue;
    relief(batches.slab, west, from, to, floor - .65, pavement.y, .04, pavement.width);
    relief(batches.liner, west, from, to, floor - .66, pavement.y + .03, pavement.width - .19, pavement.width + .11);
  }
  for (const [name, batch] of Object.entries(batches)) {
    const mesh = addBatch(group, batch, materials[name], { cast: !['glass', 'shop', 'pane', 'joint'].includes(name) });
    if (name === 'glass') mesh?.geometry.setAttribute('color', new Float32BufferAttribute(tint, 3));
    if (name === 'pane') mesh?.geometry.setAttribute('color', new Float32BufferAttribute(rearTint, 3));
  }
}
