import laneColors from '../world-real/lane-colors.json' with { type: 'json' };
import { dot, drift, speck, stain } from './grain.js';
import { ink } from './inks.js';
import { land } from './world.js';

const colors = {
  wood: '#4c6f42', shrub: '#738a4c', grass: '#86a04f', crop: '#b59b55', furrow: '#94783f', yard: '#b3a88f', bare: '#b99a6e', reeds: '#93a054', straw: '#c3b56a', water: '#2f7f94', deep: '#23667f', shoal: '#5aa6a4', foam: '#bfe3d8',
  lawn: '#78a64c', pitch: '#b97f4c', court: '#c3b79b', road: '#5d6066', lane: '#706f6b', lot: '#585c63', line: '#d9d5c6', centre: '#efb93a', white: laneColors.laneWhite, yellow: laneColors.laneYellow, blue: laneColors.laneBlue, stripe: '#f1ecdb', hump: '#e5b23c', walk: '#c9bfa5', kerb: '#e6dcc2', trail: '#cdb27c', bike: '#a45a49', moss: '#6f8a4a', none: '#8d9276', ballast: '#8b8078', rail: '#c9ccc8',
};
const inks = Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, ink(color)])), names = Object.keys(land);
const paved = new Set([land.road, land.lane, land.lot, land.line, land.centre, land.white, land.yellow, land.blue, land.stripe, land.hump]);

/** Colour of the street that runs over a bridge. */
export const deckInk = kind => inks[names[kind]];

/** Colour and tone of one ground pixel. Textures keep to the map, so a tile meets its neighbours. */
export function groundPaint(plan, metres) {
  const { kinds, width, x0, z0 } = plan, fine = metres < 1, row = Math.max(2, Math.round(1.6 / metres)), slab = Math.max(2, Math.round(1.2 / metres)), joint = Math.max(6, Math.round(5 / metres));
  const water = at => kinds[at] === land.water;
  const paint = { ink: 0, tone: 0 };
  return (px, pz) => {
    const at = (pz - z0) * width + px - x0, kind = kinds[at], grain = dot(px, pz), up = kinds[at - width], left = kinds[at - 1];
    let color = inks[names[kind]], tone = 8;
    switch (kind) {
      case land.wood: tone = 6.4 + (grain > 200 ? 1 : grain < 60 ? -1 : 0); break;
      case land.shrub: tone += stain(px, pz) + (grain > 190 ? 1 : grain < 50 ? -1.4 : 0); break;
      case land.lawn: case land.grass: tone += stain(px, pz) * 1.1 + speck(px, pz) * .5 + (grain > 226 ? 1.3 : grain < 24 ? -1.2 : 0); break;
      case land.reeds: if (grain > 200 && speck(px, pz) > -.2) color = inks.straw; tone += stain(px, pz) * 1.3 + (grain < 40 ? -1.5 : 0); break;
      case land.crop: {
        const turned = drift(px >> 1, pz >> 1) > 0;
        if (Math.floor((turned ? px : pz) / row) & 1) color = inks.furrow;
        tone += (grain > 222 ? 1 : 0) + stain(px, pz) * .6;
        break;
      }
      case land.yard: {
        // Yards are old concrete with joints, stains and weeds.
        const weed = stain(px, pz) + speck(px, pz) * .5;
        if (weed > .86 && grain > 70) { color = inks.moss; tone = 7.6 + (grain > 190 ? 1 : 0); break; }
        tone = 7.7 + drift(px, pz) * .9 + stain(px + 60, pz) * .8 + (grain > 240 ? .9 : grain < 16 ? -1.3 : 0);
        if (fine && (px % joint === 0 || pz % joint === 0) && grain > 120 && drift(px, pz) > -.2) tone -= .7;
        break;
      }
      case land.court: {
        const garden = stain(px, pz) + drift(px, pz);
        if (garden > .05) { color = inks.lawn; tone = 7.8 + speck(px, pz) * .6 + (grain > 226 ? 1.2 : 0) - (garden < .16 ? 1.4 : 0); } else tone = 8 + ((Math.floor(px / slab) + Math.floor(pz / slab)) & 1 ? .4 : -.2);
        break;
      }
      case land.bare: tone += drift(px, pz) + stain(px, pz) * 1.1 + (grain < 26 ? -1.3 : grain > 236 ? 1 : 0); break;
      case land.pitch: tone += grain > 225 ? .8 : 0; break;
      case land.water: {
        const shore = !water(at - width) || !water(at - 1) || !water(at + 1) || !water(at + width);
        if (shore) { color = !water(at - width) ? inks.deep : inks.foam; tone = !water(at - width) ? 4.6 : 8.4; break; }
        const shoal = !water(at - 3) || !water(at + 3) || !water(at - 3 * width) || !water(at + 2 * width);
        color = shoal ? inks.shoal : drift(px, pz) + stain(px, pz) * .9 + grain / 900 > .2 ? inks.water : inks.deep;
        tone = 7.6 + ((px + (pz >> 1) * 5) % 13 < 3 && dot(px >> 2, pz) > 192 ? 2.2 : 0);
        break;
      }
      case land.road: case land.lane: case land.lot: {
        tone = 7.8 + drift(px, pz) * .7 + stain(px, pz) * .5 + (grain < 12 ? -1.2 : grain > 248 ? 1 : 0);
        // Patched asphalt and wheel wear show up close.
        if (fine && stain(px >> 1, pz) > .8) tone -= .9;
        if (!paved.has(up) || !paved.has(left)) tone -= 1.5;
        // A manhole every now and then.
        if (metres < .7 && px % 37 < 2 && pz % 41 < 2 && dot(Math.floor(px / 37), Math.floor(pz / 41)) > 170) tone = px % 37 ? 5.4 : 6.6;
        break;
      }
      case land.walk: {
        tone = 8 + ((Math.floor(px / slab) + Math.floor(pz / slab)) & 1 ? .45 : -.15) + (grain < 14 ? -1 : 0);
        if (paved.has(kinds[at + width]) || paved.has(kinds[at + 1]) || paved.has(up) || paved.has(left)) { color = inks.kerb; tone = 9; }
        break;
      }
      case land.trail: tone = 8.4 + (grain > 225 ? .9 : grain < 30 ? -1.1 : 0); break;
      case land.bike: tone = 8 + (grain < 20 ? -1 : 0); break;
      case land.none: tone = 8; break;
      case land.ballast: tone = 7.4 + (grain > 190 ? 1.2 : grain < 60 ? -1.2 : 0); break;
      case land.rail: tone = 9.4; break;
      default: tone = 8.6 + (grain < 30 ? -1.2 : 0);
    }
    paint.ink = color;
    paint.tone = tone;
    return paint;
  };
}
