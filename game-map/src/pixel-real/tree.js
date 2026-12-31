import { dot } from './grain.js';
import { ink } from './inks.js';

const leaves = ['#3f6d41', '#4a7a42', '#5a8a42', '#6d9645', '#7f9a48', '#577b4c'].map(color => ink(color));
const needles = ['#2c5a44', '#356647'].map(color => ink(color));
const bark = ink('#6b4c35'), pineBark = ink('#7e543c'), cherryBark = ink('#5c463e');
// Six street-tree kinds in the order of mapped/tree-species.js: pine, oak, acacia, cherry, ginkgo, maple.
const speciesInk = [needles, [leaves[1], leaves[0]], [leaves[3], leaves[4]], [leaves[2], leaves[1]], [leaves[3], leaves[2]], [leaves[5], leaves[2]]];
const speciesBark = [pineBark, bark, bark, cherryBark, bark, bark];
const aspects = [1.0, 1.08, 1.12, .84, 1.45, 1.10];
const stems = [.34, .16, .24, .13, .15, .17];
const crowns = new Map();

/** Elliptical leaf clumps [cx, cy, rx, ry] for each species silhouette, plus woodland/model pine (6) and broadleaved (7). */
function crownBalls(shape, width, height, grain) {
  const sway = ((grain & 1) ? 1 : -1) * .04;
  if (shape === 0) {
    return [
      [width * .5, height * .22, width * .34, height * .20],
      [width * (.48 + sway), height * .46, width * .45, height * .22],
      [width * (.52 - sway), height * .68, width * .48, height * .22],
      [width * (.5 + sway * 3), height * .34, width * .28, height * .18],
    ];
  }
  if (shape === 2) {
    return [
      [width * .5, height * .48, width * .26, height * .24],
      ...[0, 1, 2, 3, 4].map(side => {
        const angle = side * 1.28 + grain * 1.9 + (dot(side, grain + 5) / 255 - .5) * .4;
        const reach = .26 + dot(side + 7, grain) / 2200;
        const radius = .21 + dot(side, grain + 11) / 3600;
        return [width * (.5 + Math.cos(angle) * reach), height * (.48 + Math.sin(angle) * reach * .9), width * radius, height * radius];
      }),
    ];
  }
  if (shape === 3) {
    return [
      [width * .5, height * .46, width * .38, height * .34],
      [width * .24, height * .58, width * .24, height * .28],
      [width * .76, height * .58, width * .24, height * .28],
      ...[-2.4, -1.7, -1.0, -.4].map((angle, side) => {
        const a = angle + (dot(side, grain) / 255 - .5) * .18;
        return [width * (.5 + Math.cos(a) * .30), height * (.52 + Math.sin(a) * .26), width * .21, height * .22];
      }),
    ];
  }
  if (shape === 4) {
    return [
      [width * .5, height * .14, width * .22, height * .14],
      [width * .5, height * .34, width * .34, height * .19],
      [width * .5, height * .58, width * .43, height * .22],
      [width * .5, height * .79, width * .46, height * .20],
      [width * (.5 + sway * 2.5), height * .46, width * .30, height * .15],
      [width * (.5 - sway * 2.5), height * .70, width * .35, height * .16],
    ];
  }
  if (shape === 5) {
    return [
      [width * .5, height * .52, width * .34, height * .32],
      [width * .5, height * .24, width * .28, height * .22],
      [width * (.31 + sway), height * .40, width * .24, height * .22],
      [width * (.69 + sway), height * .40, width * .24, height * .22],
      [width * (.27 - sway), height * .64, width * .25, height * .22],
      [width * (.73 - sway), height * .64, width * .25, height * .22],
    ];
  }
  if (shape === 6) {
    return [0, 1, 2, 3].map(tier => {
      const r = width * (.17 + tier * .105);
      return [width / 2, height * (.17 + tier * .22), r, r];
    });
  }
  return [
    [width / 2, height / 2, width * .39, width * .39],
    ...[0, 1, 2, 3, 4].map(side => {
      const r = width * (.19 + dot(side, grain) / 2200);
      return [width / 2 + Math.cos(side * 1.26 + grain * 2.1) * width * .23, height / 2 + Math.sin(side * 1.26 + grain * 2.1) * height * .21, r, r];
    }),
  ];
}

/** A crown built from lit balls of leaves, cached by shape, pixel dimensions and grain. */
function crown(shape, width, height, grain) {
  const key = `${shape}:${width}:${height}:${grain}`;
  if (crowns.has(key)) return crowns.get(key);
  const tones = new Int8Array(width * height).fill(-1);
  const balls = crownBalls(shape, width, height, grain);
  const detailed = width >= 8 && height >= 8, outside = -9;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let best = outside, second = outside, bestOff = 1, bestLight = 0;
    for (const [cx, cy, rx, ry] of balls) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, off = dx * dx + dy * dy;
      if (off <= 1) {
        const light = -dx * .52 - dy * .55;
        const score = light + Math.sqrt(1 - off) * .6 - (cy / height - .5) * .6;
        if (score > best) {
          second = best;
          best = score;
          bestOff = off;
          bestLight = light;
        } else second = Math.max(second, score);
      }
    }
    if (best === outside) continue;
    const speckle = dot(x + grain * 13, y + width) > 190 ? 1 : dot(x, y + grain * 7) < 40 ? -1 : 0;
    let accent = 0;
    if (detailed) {
      if (bestOff <= .45 && bestLight > .18) accent = 1;
      else if (bestOff > .45 && bestOff <= .85 && second > outside && best - second <= .22) accent = -1;
    }
    const tone = Math.round(6 + best * 4.8 + speckle) + accent;
    tones[y * width + x] = Math.max(1, Math.min(12, tone));
  }
  const sprite = { width, height, tones };
  crowns.set(key, sprite);
  return sprite;
}

export function drawTree(sheet, tree) {
  const seed = (tree.seed ?? 0) >>> 0, grain = seed & 7;
  const size = Math.max(4, Math.round(tree.size / sheet.metres));
  const hasVariant = Number.isInteger(tree.variant) && tree.variant >= 0 && tree.variant < 6;
  let shape, crownH, stem, color, trunk;
  if (hasVariant) {
    const variant = tree.variant, aspect = aspects[variant];
    const rawTotal = tree.height > 0 ? tree.height * sheet.lift + size * .28 : size * (aspect + stems[variant]);
    stem = Math.max(1, Math.round(Math.max(size * stems[variant], rawTotal * stems[variant])));
    const baseCrown = Math.max(4, Math.round(size * aspect));
    crownH = tree.height > 0
      ? Math.max(Math.max(4, Math.round(baseCrown * .75)), Math.min(Math.round(baseCrown * 1.4), Math.round(rawTotal - stem)))
      : baseCrown;
    shape = variant;
    color = speciesInk[variant][seed & 1];
    trunk = speciesBark[variant];
  } else {
    const pine = Boolean(tree.pine);
    shape = pine ? 6 : 7;
    crownH = Math.round(size * (pine ? 1.55 : 1.1));
    stem = Math.round(size * .16);
    const hue = Number.isInteger(tree.hue) ? ((tree.hue % leaves.length) + leaves.length) % leaves.length : seed % leaves.length;
    color = pine ? needles[seed & 1] : leaves[hue];
    trunk = bark;
  }
  const { width, height, tones } = crown(shape, size, crownH, grain), [x, foot] = sheet.project(tree.x, tree.z, tree.y);
  const left = Math.round(x - width / 2), top = Math.round(foot) - height - stem;
  if (left > sheet.width || left + width < 0 || top > sheet.height || top + height + stem < 0) return;
  const light = Math.max(-2.6, Math.min(1.6, sheet.slope(tree.x, tree.z))) + (sheet.shaded(tree.x, tree.z, tree.y + (tree.height ?? tree.size * .9)) ? -2.4 : 0);
  for (let row = 0; row < stem; row++) for (let col = 0; col < Math.max(1, size >> 3); col++) sheet.put(Math.round(x) + col, top + height + row, tree.y + (stem - row) / sheet.lift, trunk, 6 - col * 2 + light);
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const tone = tones[row * width + col];
    if (tone >= 0) sheet.put(left + col, top + row, tree.y + (height + stem - row) / sheet.lift + 1, color, tone + light);
  }
}
