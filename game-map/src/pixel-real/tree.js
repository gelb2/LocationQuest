import { dot } from './grain.js';
import { ink } from './inks.js';

const leaves = ['#3f6d41', '#4a7a42', '#5a8a42', '#6d9645', '#7f9a48', '#577b4c'].map(color => ink(color)), needles = ['#2c5a44', '#356647'].map(color => ink(color)), bark = ink('#6b4c35');
const crowns = new Map();

/** A crown built from lit balls of leaves. Pines are taller, in four tiers. */
function crown(pine, size, variant) {
  const key = size * 32 + variant * 2 + Number(pine);
  if (crowns.has(key)) return crowns.get(key);
  const width = size, height = Math.round(size * (pine ? 1.55 : 1.1)), tones = new Int8Array(width * height).fill(-1);
  const balls = pine ? [0, 1, 2, 3].map(tier => [width / 2, height * (.17 + tier * .22), width * (.17 + tier * .105)])
    : [[width / 2, height / 2, width * .39], ...[0, 1, 2, 3, 4].map(side => [width / 2 + Math.cos(side * 1.26 + variant * 2.1) * width * .23, height / 2 + Math.sin(side * 1.26 + variant * 2.1) * height * .21, width * (.19 + dot(side, variant) / 2200)])];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let best = -9;
    for (const [cx, cy, radius] of balls) {
      const dx = (x + .5 - cx) / radius, dy = (y + .5 - cy) / radius, off = dx * dx + dy * dy;
      if (off <= 1) best = Math.max(best, -dx * .52 - dy * .55 + Math.sqrt(1 - off) * .6 - (cy / height - .5) * .6);
    }
    if (best > -9) tones[y * width + x] = Math.max(1, Math.min(12, Math.round(6 + best * 4.8 + (dot(x + variant * 13, y + size) > 190 ? 1 : dot(x, y + variant * 7) < 40 ? -1 : 0))));
  }
  const sprite = { width, height, tones };
  crowns.set(key, sprite);
  return sprite;
}

export function drawTree(sheet, tree) {
  const size = Math.max(4, Math.round(tree.size / sheet.metres)), { width, height, tones } = crown(tree.pine, size, tree.seed % 8), [x, foot] = sheet.project(tree.x, tree.z, tree.y);
  const left = Math.round(x - width / 2), stem = Math.round(size * .16), top = Math.round(foot) - height - stem;
  if (left > sheet.width || left + width < 0 || top > sheet.height || top + height + stem < 0) return;
  const color = tree.pine ? needles[tree.seed % 2] : leaves[tree.hue];
  const light = Math.max(-2.6, Math.min(1.6, sheet.slope(tree.x, tree.z))) + (sheet.shaded(tree.x, tree.z, tree.y + tree.size * .9) ? -2.4 : 0);
  for (let row = 0; row < stem; row++) for (let col = 0; col < Math.max(1, size >> 3); col++) sheet.put(Math.round(x) + col, top + height + row, tree.y + (stem - row) / sheet.lift, bark, 6 - col * 2 + light);
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const tone = tones[row * width + col];
    if (tone >= 0) sheet.put(left + col, top + row, tree.y + (height + stem - row) / sheet.lift + 1, color, tone + light);
  }
}
