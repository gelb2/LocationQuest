// Turns the triangles of a 3D model into picture pixels once, at the finest step of the zoom. The other steps pick from those pixels.
import { ink } from './inks.js';
import { rise, steps } from './projection.js';

const step = steps.at(-1), side = 128;
/** The colours a model may use. The number of an ink fits a byte, so the models of the whole city share these few and a tone makes up the difference in light. */
const palette = ['#17181a', '#34383a', '#565b5c', '#7d807c', '#a7a69f', '#cdc9be', '#efece4', '#8f8675', '#b9b09c', '#d9d0bb', '#3e1d17', '#5d2a1e', '#8a3527', '#8a4a36', '#b5503a', '#c8262e', '#5c4a32', '#7a5a3c', '#b48a58',
  '#d8a52c', '#e8d9a0', '#1d3a32', '#2f6b5a', '#4f8a78', '#5f7d45', '#8fb08a', '#2f3d4d', '#44617a', '#5f7f93', '#8fb4c6', '#2a4f9c']
  .map(hex => ({ ink: ink(hex), rgb: [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16) / 255) }));
const lamplight = ink('#ffcf7a', true), light = ([r, g, b]) => r * .3 + g * .59 + b * .11;
/** What a pixel does after sunset: nothing, shine as a lit window, or stand in lamp light. */
export const glows = { none: 0, window: 1, flood: 2 };

const matches = new Map();
/** The ink nearest to a colour, and the tone that makes up the rest. `rgb` runs from 0 to 1 as on the screen. */
export function inkFor(colour) {
  const [r, g, b] = colour.map(value => Math.max(0, Math.min(31, Math.round(value * 31)))), key = r << 10 | g << 5 | b;
  if (!matches.has(key)) {
    // The rounded colour decides, so the order in which tiles are read does not change a tone.
    const rgb = [r / 31, g / 31, b / 31];
    let best, least = Infinity;
    for (const each of palette) {
      // Hue counts for more than light, because a tone can mend the light.
      const off = light(rgb) - light(each.rgb), away = rgb.reduce((sum, value, at) => sum + (value - each.rgb[at] - off) ** 2, 0) * 3 + off * off;
      if (away < least) [best, least] = [each, away];
    }
    matches.set(key, { ink: best.ink, tone: Math.max(-2.4, Math.min(2.4, (light(rgb) - light(best.rgb)) / Math.max(.12, light(best.rgb)) * 6)) });
  }
  return matches.get(key);
}

/** The light on a face, turned to the viewer in the south. The sun stands in the upper left, as for the other buildings. */
function toneOf([ax, ay, az], [bx, by, bz], [cx, cy, cz]) {
  let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const size = Math.hypot(nx, ny, nz) * (ny + nz * rise < 0 ? -1 : 1) || 1;
  nx /= size; ny /= size; nz /= size;
  return 6.5 - 2.6 * nx + 2.7 * ny - 2 * ny * nz;
}

/** A picture that triangles are laid on. Points are [x, y, z] in metres of the city, with y upwards. */
export function solidPicture() {
  const pages = new Map();
  let page;
  function put(col, row, at, color, tone, glow) {
    const left = Math.floor(col / side), top = Math.floor(row / side);
    if (page?.left !== left || page.top !== top) {
      const key = left + '/' + top;
      page = pages.get(key);
      if (!page) pages.set(key, page = { left, top, at: new Float32Array(side * side).fill(-Infinity), inks: new Uint8Array(side * side), tones: new Uint8Array(side * side), glows: new Uint8Array(side * side) });
    }
    const index = (row - top * side) * side + col - left * side;
    if (at < page.at[index]) return;
    page.at[index] = at;
    page.inks[index] = color;
    page.tones[index] = Math.max(0, Math.min(240, Math.round(tone * 16)));
    page.glows[index] = glow;
  }
  return {
    /** Of two faces on one pixel the higher one stays: along the line of sight it is the nearer one. */
    triangle(a, b, c, rgb, glow = glows.none) {
      const { ink: color, tone: more } = inkFor(rgb), tone = toneOf(a, b, c) + more;
      const [p, q, r] = [a, b, c].map(([x, y, z]) => [x / step, (z - y * rise) / step, y]);
      const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), [from, to, long] = [[p, q], [q, r], [r, p]].map(([s, t]) => [s, t, Math.hypot(t[0] - s[0], t[1] - s[1])]).sort((s, t) => t[2] - s[2])[0];
      if (!Number.isFinite(area)) return;
      // A sliver narrower than a pixel is drawn along its long edge, or railings and wires would break up.
      if (Math.abs(area) < long) {
        const count = Math.max(1, Math.ceil(long));
        for (let i = 0; i <= count; i++) { const t = i / count; put(Math.floor(from[0] + (to[0] - from[0]) * t), Math.floor(from[1] + (to[1] - from[1]) * t), from[2] + (to[2] - from[2]) * t, color, tone, glow); }
        return;
      }
      for (let row = Math.ceil(Math.min(p[1], q[1], r[1]) - .5); row + .5 <= Math.max(p[1], q[1], r[1]); row++) {
        const y = row + .5, cuts = [];
        for (const [s, t] of [[p, q], [q, r], [r, p]]) if ((s[1] <= y) !== (t[1] <= y)) cuts.push(s[0] + (t[0] - s[0]) * (y - s[1]) / (t[1] - s[1]));
        if (cuts.length < 2) continue;
        for (let col = Math.ceil(Math.min(...cuts) - .5); col + .5 <= Math.max(...cuts); col++) {
          const x = col + .5, v = ((x - p[0]) * (r[1] - p[1]) - (y - p[1]) * (r[0] - p[0])) / area, w = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
          put(col, row, p[2] + (q[2] - p[2]) * v + (r[2] - p[2]) * w, color, tone, glow);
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
