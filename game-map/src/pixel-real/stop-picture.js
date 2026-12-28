import { ink } from './inks.js';
import { fill } from './raster.js';

const steel = ink('#3a4044'), rim = ink('#bcc2c3'), roofTop = ink('#919ea1'), glass = ink('#5d8fa3'), wood = ink('#a47342');
const blueBand = ink('#2f6fb5'), greenBand = ink('#1d5a44'), signFace = ink('#e8e6dc'), signBody = ink('#2f6fb5'), poster = ink('#262b2f'), bulb = ink('#ffe9b4', true);

/** Unit vector towards the road. Falls back to south when `toRoad` is missing or zero. */
export function roadDir(toRoad) {
  if (!toRoad) return [0, 1];
  const [dx = 0, dz = 1] = toRoad, len = Math.hypot(dx, dz);
  return len > 1e-6 ? [dx / len, dz / len] : [0, 1];
}

function walk([ax, ay], [bx, by], visit) {
  const dx = bx - ax, dy = by - ay, count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) || 1;
  for (let step = 0; step <= count; step++) visit(Math.floor(ax + dx * step / count), Math.floor(ay + dy * step / count), step, count);
}

/**
 * Draws a bus stop in the 3D shelter frame (world-real/bus-stops.js & scenery.js `seat`):
 * `u` runs along the kerb, `v` towards `toRoad`. Unroofed stops draw only the sign pole.
 */
export function drawStop(sheet, { point: [x, z], toRoad, roofed = false, seed = 0, y }) {
  const { metres, lift, dusk } = sheet;
  if (metres > .7) return;
  const [dx, dz] = roadDir(toRoad), baseY = y ?? sheet.ground(x, z), shade = sheet.shaded(x, z, baseY + 1.4) ? -2.2 : 0;
  const world = (u, v) => [x + u * dz + v * dx, z - u * dx + v * dz];
  const proj = (u, h, v) => {
    const [wx, wz] = world(u, v);
    return sheet.project(wx, wz, baseY + h);
  };
  const depth = (h, v, u = 0, bias = 0) => baseY + h + bias + (-u * dx + v * dz) * .02;

  const drawSignPole = (u, v) => {
    const [px, py] = proj(u, 0, v), sx = Math.floor(px), sy = Math.floor(py), tall = Math.max(2, Math.round(2.96 * lift));
    for (let up = 0; up < tall; up++) sheet.put(sx, sy - up, baseY + up / lift + .3, steel, 7.2 + shade);
    for (let step = 1; step < tall; step++) sheet.darken(sx + step, sy + step, baseY, 1.3);
    const [qx, qy] = proj(u, 2.42, v - .36), px0 = Math.floor(qx), py0 = Math.floor(qy), plateAt = depth(2.85, v - .36, u, .25);
    sheet.put(px0, py0 - 1, plateAt, signBody, 9.5 + shade);
    sheet.put(px0, py0, plateAt, signFace, 10 + shade);
    if (metres <= .45) {
      const [rx, ry] = proj(u, 1.52, v - .33);
      sheet.put(Math.floor(rx), Math.floor(ry), depth(1.85, v - .33, u, .2), signFace, 8.2 + shade);
    }
  };

  if (!roofed) {
    drawSignPole(0, -.52);
    return;
  }

  // Ground shadow under the shelter.
  const shadowRing = [[-2.12, -2.14], [2.12, -2.14], [2.12, -.60], [-2.12, -.60]].map(([u, v]) => {
    const [sx, sy] = proj(u, 0, v);
    return [sx + 1, sy + 1];
  });
  fill([[...shadowRing, shadowRing[0]]], sheet.width, sheet.height, (row, from, to) => {
    for (let col = from; col < to; col++) sheet.darken(col, row, baseY, 1.4);
  });

  // Back posts (u = -1.95, 0, 1.95; v = -2.08; h = 0..2.36).
  const postTall = Math.max(2, Math.round(2.36 * lift));
  for (const u of [-1.95, 0, 1.95]) {
    const [px, py] = proj(u, 0, -2.08), sx = Math.floor(px), sy = Math.floor(py);
    for (let up = 0; up < postTall; up++) sheet.put(sx, sy - up, depth(up / lift, -2.08, u, .15), steel, 7 + shade);
  }

  // Back glass panel with top and bottom steel rails (u = -1.90..1.90; v = -2.08; h = 0.34..2.14).
  const glassRows = Math.max(1, Math.round(1.8 * lift));
  walk(proj(-1.90, .34, -2.08), proj(1.90, .34, -2.08), (col, row) => {
    for (let up = 0; up <= glassRows; up++) {
      const h = .34 + up / lift, rail = up === 0 || up === glassRows;
      sheet.put(col, row - up, depth(h, -2.08, 0, rail ? .14 : .08), rail ? steel : glass, (rail ? 7.2 : 8.2 + up / glassRows * 1.4) + shade);
    }
  });

  // Poster box at the +u end (u = 1.97; v = -2.08..-1.08; h = 0.32..2.04).
  const boxRows = Math.max(1, Math.round(1.72 * lift));
  walk(proj(1.97, .32, -2.08), proj(1.97, .32, -1.08), (col, row) => {
    for (let up = 0; up <= boxRows; up++) sheet.put(col, row - up, depth(.32 + up / lift, -1.58, 1.97, .12), poster, 6.8 + shade);
  });

  // Wooden bench seat (u = -0.90..1.60; v = -1.92..-1.48; h = 0.45).
  const seatRing = [[-.90, -1.92], [1.60, -1.92], [1.60, -1.48], [-.90, -1.48]].map(([u, v]) => proj(u, .45, v));
  fill([[...seatRing, seatRing[0]]], sheet.width, sheet.height, (row, from, to) => {
    for (let col = from; col < to; col++) sheet.put(col, row, depth(.45, -1.70, .35, .14), wood, 8.8 + shade);
  });
  walk(proj(-.90, .45, -1.70), proj(1.60, .45, -1.70), (col, row) => {
    sheet.put(col, row, depth(.45, -1.70, .35, .14), wood, 9 + shade);
  });

  // Roof surface with metallic perimeter edges and highlighted corners (u = -2.12..2.12; v = -2.14..-0.60; h = 2.58).
  const roofRing = [[-2.12, -2.14], [2.12, -2.14], [2.12, -.60], [-2.12, -.60]].map(([u, v]) => proj(u, 2.58, v));
  const roofMinY = Math.min(...roofRing.map(p => p[1])), roofMaxY = Math.max(...roofRing.map(p => p[1]));
  fill([[...roofRing, roofRing[0]]], sheet.width, sheet.height, (row, from, to) => {
    const sun = 1 - (row - roofMinY) / Math.max(1, roofMaxY - roofMinY);
    for (let col = from; col < to; col++) sheet.put(col, row, baseY + 2.58, roofTop, 8.4 + sun * 1.4 + shade);
  });
  for (let i = 0; i < 4; i++) {
    walk(roofRing[i], roofRing[(i + 1) % 4], (col, row) => sheet.put(col, row, baseY + 2.62, rim, (i === 0 || i === 3 ? 10.2 : 8.2) + shade));
  }
  for (const [cx, cy] of roofRing) sheet.put(Math.floor(cx), Math.floor(cy), baseY + 2.66, rim, 11 + shade);
  if (metres <= .45) walk(proj(0, 2.60, -2.14), proj(0, 2.60, -.60), (col, row) => sheet.put(col, row, baseY + 2.61, rim, 9.2 + shade));

  // Road-facing signboard fascia and side returns (v = -0.60; u = -2.12..2.12; h = 2.34..2.68).
  const band = (seed & 1) ? greenBand : blueBand, bandRows = Math.max(1, Math.round(.36 * lift));
  walk(proj(-2.12, 2.34, -.60), proj(2.12, 2.34, -.60), (col, row, step, count) => {
    const mid = count >= 4 && step > 0 && step < count && step % 2 === 0;
    for (let up = 0; up <= bandRows; up++) {
      const namePixel = mid && up === (bandRows >> 1);
      sheet.put(col, row - up, baseY + 2.68 + up * .02, namePixel ? signFace : band, (namePixel ? (dusk ? 10.5 : 10.2) : 9) + shade, dusk && namePixel ? 1 : 0);
    }
  });
  for (const u of [-2.12, 2.12]) {
    walk(proj(u, 2.50, -1.73), proj(u, 2.50, -.60), (col, row) => sheet.put(col, row, baseY + 2.64, band, 8.2 + shade));
  }
  if (dusk) walk(proj(-1.5, 2.42, -.60), proj(1.5, 2.42, -.60), (col, row) => sheet.put(col, row + 1, baseY + 2.42, bulb, 10, 1));

  // Sign pole beside the shelter (signAt = [-3.05, -0.52]).
  drawSignPole(-3.05, -.52);
}
