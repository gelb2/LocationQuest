// Turns the triangles of a 3D model into picture pixels once, at the finest step of the zoom. The other steps pick from those pixels.
import { ink } from './inks.js';
import { rise, steps } from './projection.js';
import { linearToSrgb, sampleWallLinear } from './wall-print.js';

const step = steps.at(-1), side = 128;
/** The colours a model may use. The number of an ink fits a byte, so the models of the whole city share these few and a tone makes up the difference in light. */
const palette = ['#17181a', '#34383a', '#565b5c', '#7d807c', '#a7a69f', '#cdc9be', '#efece4', '#8f8675', '#b9b09c', '#d9d0bb', '#3e1d17', '#5d2a1e', '#8a3527', '#8a4a36', '#b5503a', '#c8262e', '#5c4a32', '#7a5a3c', '#b48a58',
  '#d8a52c', '#e8d9a0', '#1d3a32', '#2f6b5a', '#4f8a78', '#5f7d45', '#8fb08a', '#2f3d4d', '#44617a', '#5f7f93', '#8fb4c6', '#2a4f9c']
  .map(hex => ({ ink: ink(hex), rgb: [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16) / 255) }));
const lamplight = ink('#ffcf7a', true), light = ([r, g, b]) => r * .3 + g * .59 + b * .11;
/** What a pixel does after sunset: nothing, shine as a lit window, or stand in lamp light. */
export const glows = { none: 0, window: 1, flood: 2 };

const matches = new Map();
/** The ink nearest to an sRGB (0..1) triple, and the tone that makes up the rest. Reuses cached results without per-pixel allocations. */
function matchInk(sr, sg, sb) {
  const r = sr > 0 ? (sr >= 1 ? 31 : Math.round(sr * 31)) : 0;
  const g = sg > 0 ? (sg >= 1 ? 31 : Math.round(sg * 31)) : 0;
  const b = sb > 0 ? (sb >= 1 ? 31 : Math.round(sb * 31)) : 0;
  const key = r << 10 | g << 5 | b;
  let found = matches.get(key);
  if (!found) {
    // The rounded colour decides, so the order in which tiles are read does not change a tone.
    const rr = r / 31, gg = g / 31, bb = b / 31, luma = rr * .3 + gg * .59 + bb * .11;
    let best, least = Infinity;
    for (const each of palette) {
      // Hue counts for more than light, because a tone can mend the light.
      const off = luma - light(each.rgb);
      const dr = rr - each.rgb[0] - off, dg = gg - each.rgb[1] - off, db = bb - each.rgb[2] - off;
      const away = (dr * dr + dg * dg + db * db) * 3 + off * off;
      if (away < least) { best = each; least = away; }
    }
    const bestLuma = light(best.rgb);
    found = { ink: best.ink, tone: Math.max(-2.4, Math.min(2.4, (luma - bestLuma) / Math.max(.12, bestLuma) * 6)) };
    matches.set(key, found);
  }
  return found;
}

/** The ink nearest to a colour, and the tone that makes up the rest. `rgb` runs from 0 to 1 as on the screen. */
export function inkFor(colour) {
  return matchInk(colour[0], colour[1], colour[2]);
}

/** The light on a face, turned to the viewer in the south. The sun stands in the upper left, as for the other buildings. */
export function toneOf([ax, ay, az], [bx, by, bz], [cx, cy, cz]) {
  let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const size = Math.hypot(nx, ny, nz) * (ny + nz * rise < 0 ? -1 : 1) || 1;
  nx /= size; ny /= size; nz /= size;
  return 6.5 - 2.6 * nx + 2.7 * ny - 2 * ny * nz;
}

/** A picture that triangles are laid on. Points are [x, y, z] in metres of the city, with y upwards. */
export function solidPicture() {
  const pages = new Map(), sample = new Float32Array(3);
  let page;
  function ensurePage(col, row) {
    const left = Math.floor(col / side), top = Math.floor(row / side);
    if (page?.left !== left || page.top !== top) {
      const key = left + '/' + top;
      page = pages.get(key);
      if (!page) pages.set(key, page = { left, top, at: new Float32Array(side * side).fill(-Infinity), inks: new Uint8Array(side * side), tones: new Uint8Array(side * side), glows: new Uint8Array(side * side) });
    }
    return (row - top * side) * side + col - left * side;
  }
  function put(col, row, at, color, tone, glow) {
    const index = ensurePage(col, row);
    if (at < page.at[index]) return;
    page.at[index] = at;
    page.inks[index] = color;
    page.tones[index] = Math.max(0, Math.min(240, Math.round(tone * 16)));
    page.glows[index] = glow;
  }
  return {
    /**
     * Of two faces on one pixel the higher one stays: along the line of sight it is the nearer one.
     * `paint` is an optional wall texture descriptor `{ texels, size, ua, va, ub, vb, uc, vc, ra, ga, ba, rb, gb, bb, rc, gc, bc }`.
     * Slivers narrower than a pixel keep the flat `rgb` path.
     */
    triangle(a, b, c, rgb, glow = glows.none, paint) {
      const px = a[0] / step, py = (a[2] - a[1] * rise) / step, pz = a[1];
      const qx = b[0] / step, qy = (b[2] - b[1] * rise) / step, qz = b[1];
      const rx = c[0] / step, ry = (c[2] - c[1] * rise) / step, rz = c[1];
      const area = (qx - px) * (ry - py) - (qy - py) * (rx - px);
      if (!Number.isFinite(area)) return;
      const lpq = Math.hypot(qx - px, qy - py), lqr = Math.hypot(rx - qx, ry - qy), lrp = Math.hypot(px - rx, py - ry);
      const long = Math.max(lpq, lqr, lrp), baseTone = toneOf(a, b, c);
      // A sliver narrower than a pixel is drawn along its long edge, or railings and wires would break up.
      if (Math.abs(area) < long) {
        const { ink: color, tone: more } = inkFor(rgb), tone = baseTone + more;
        let fx, fy, fz, tx, ty, tz;
        if (lpq >= lqr && lpq >= lrp) { fx = px; fy = py; fz = pz; tx = qx; ty = qy; tz = qz; }
        else if (lqr >= lrp) { fx = qx; fy = qy; fz = qz; tx = rx; ty = ry; tz = rz; }
        else { fx = rx; fy = ry; fz = rz; tx = px; ty = py; tz = pz; }
        const count = Math.max(1, Math.ceil(long));
        for (let i = 0; i <= count; i++) { const t = i / count; put(Math.floor(fx + (tx - fx) * t), Math.floor(fy + (ty - fy) * t), fz + (tz - fz) * t, color, tone, glow); }
        return;
      }
      const invArea = 1 / area, dqz = qz - pz, drz = rz - pz;
      const minY = Math.min(py, qy, ry), maxY = Math.max(py, qy, ry);
      let flatColor = 0, flatTone = 0;
      let texels, size = 0, ua = 0, va = 0, du1 = 0, dv1 = 0, du2 = 0, dv2 = 0;
      let ra = 0, ga = 0, ba = 0, dr1 = 0, dg1 = 0, db1 = 0, dr2 = 0, dg2 = 0, db2 = 0;
      if (paint) {
        ({ texels, size, ua, va, ra, ga, ba } = paint);
        du1 = paint.ub - ua; dv1 = paint.vb - va; du2 = paint.uc - ua; dv2 = paint.vc - va;
        dr1 = paint.rb - ra; dg1 = paint.gb - ga; db1 = paint.bb - ba;
        dr2 = paint.rc - ra; dg2 = paint.gc - ga; db2 = paint.bc - ba;
      } else {
        const matched = inkFor(rgb);
        flatColor = matched.ink;
        flatTone = baseTone + matched.tone;
      }
      for (let row = Math.ceil(minY - .5); row + .5 <= maxY; row++) {
        const y = row + .5;
        let cutMin = Infinity, cutMax = -Infinity, cuts = 0;
        if ((py <= y) !== (qy <= y)) { const cx = px + (qx - px) * (y - py) / (qy - py); if (cx < cutMin) cutMin = cx; if (cx > cutMax) cutMax = cx; cuts++; }
        if ((qy <= y) !== (ry <= y)) { const cx = qx + (rx - qx) * (y - qy) / (ry - qy); if (cx < cutMin) cutMin = cx; if (cx > cutMax) cutMax = cx; cuts++; }
        if ((ry <= y) !== (py <= y)) { const cx = rx + (px - rx) * (y - ry) / (py - ry); if (cx < cutMin) cutMin = cx; if (cx > cutMax) cutMax = cx; cuts++; }
        if (cuts < 2) continue;
        for (let col = Math.ceil(cutMin - .5); col + .5 <= cutMax; col++) {
          const x = col + .5;
          const v = ((x - px) * (ry - py) - (y - py) * (rx - px)) * invArea;
          const w = ((qx - px) * (y - py) - (qy - py) * (x - px)) * invArea;
          const at = pz + dqz * v + drz * w;
          if (!paint) {
            put(col, row, at, flatColor, flatTone, glow);
          } else {
            const index = ensurePage(col, row);
            if (at < page.at[index]) continue;
            sampleWallLinear(texels, size, ua + du1 * v + du2 * w, va + dv1 * v + dv2 * w, sample);
            const matched = matchInk(
              linearToSrgb(sample[0] * (ra + dr1 * v + dr2 * w)),
              linearToSrgb(sample[1] * (ga + dg1 * v + dg2 * w)),
              linearToSrgb(sample[2] * (ba + db1 * v + db2 * w)),
            );
            page.at[index] = at;
            page.inks[index] = matched.ink;
            page.tones[index] = Math.max(0, Math.min(240, Math.round((baseTone + matched.tone) * 16)));
            page.glows[index] = glow;
          }
        }
      }
    },
    /** The finished pages. Only the pixels that were painted are kept. */
    pages: () => [...pages.values()].map(({ left, top, at, inks, tones, glows }) => {
      const spots = Uint16Array.from(at.keys()).filter(index => at[index] > -Infinity), pick = list => list.constructor.from(spots, index => list[index]);
      return { left: left * side, top: top * side, box: [left * side * step, top * side * step, (left + 1) * side * step, (top + 1) * side * step], spots, at: pick(at), inks: pick(inks), tones: pick(tones), glows: pick(glows) };
    }),
  };
}

/** Lays one page of a model on the drawing at the step it is drawn in. */
export function drawSolid(sheet, { left, top, spots, at, inks, tones, glows: lamps }) {
  const { metres, dusk } = sheet, [ox, oy] = sheet.project(0, 0, 0), scale = step / metres;
  for (let i = 0; i < spots.length; i++) {
    const x = Math.floor((left + spots[i] % side + .5) * scale + 1e-6) + ox, y = Math.floor((top + (spots[i] >> 7) + .5) * scale + 1e-6) + oy, lit = dusk && lamps[i] === glows.window;
    sheet.put(x, y, at[i] + .4, lit ? lamplight : inks[i], lit ? 9 : tones[i] / 16, dusk && lamps[i] === glows.flood ? 1 : 0);
  }
}
