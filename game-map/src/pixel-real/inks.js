/** Every colour is an ink with sixteen tones, from deep shade to a sunlit edge. Shade turns blue and light turns gold. */
const scales = {
  day: [[.17, .17, .32], [.23, .23, .39], [.31, .30, .47], [.39, .37, .54], [.49, .46, .61], [.6, .57, .68], [.73, .7, .76], [.87, .84, .84],
    [1, .97, .92], [1.1, 1.06, .96], [1.2, 1.14, 1], [1.3, 1.22, 1.03], [1.4, 1.3, 1.07], [1.5, 1.39, 1.12], [1.62, 1.5, 1.19], [1.75, 1.62, 1.28]],
  dusk: [[.07, .08, .2], [.09, .1, .25], [.13, .14, .31], [.18, .19, .38], [.24, .25, .45], [.32, .31, .5], [.43, .38, .53], [.58, .47, .54],
    [.74, .57, .54], [.9, .67, .55], [1.06, .77, .56], [1.2, .87, .57], [1.33, .96, .6], [1.45, 1.05, .64], [1.56, 1.14, .7], [1.66, 1.24, .78]],
  lamp: [[.24, .2, .22], [.32, .26, .25], [.4, .32, .28], [.5, .4, .32], [.62, .48, .36], [.74, .57, .4], [.88, .67, .45], [1.02, .77, .5],
    [1.16, .87, .55], [1.28, .97, .6], [1.4, 1.06, .66], [1.5, 1.14, .72], [1.58, 1.22, .78], [1.66, 1.3, .84], [1.74, 1.38, .9], [1.8, 1.45, .96]],
};
const inks = new Map(), tables = { day: [], dusk: [], lamp: [] };

const mix = (hex, scale) => {
  const [b, g, r] = [0, 8, 16].map((bits, index) => Math.min(255, Math.round((Number.parseInt(hex.slice(1), 16) >> bits & 255) * scale[2 - index])));
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
};

/** The number of a colour. A colour that glows keeps its daylight after sunset. */
export function ink(hex, glows = false) {
  const key = hex + glows;
  if (!inks.has(key)) {
    inks.set(key, inks.size);
    for (const light in tables) tables[light].push(...scales[glows ? 'day' : light].map(scale => mix(hex, scale)));
  }
  return inks.get(key);
}

export const tableFor = light => Uint32Array.from(tables[light]);
