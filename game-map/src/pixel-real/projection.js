/** Metres per picture pixel at each step of the zoom. */
export const steps = [3.2, 2.4, 1.6, 1.2, .8, .6, .4, .3];

/** Pixels a metre of height is drawn upwards, for one pixel a metre wide. */
export const rise = .62;

/** North is up, as on the course maps. Height lifts a point towards the top of the picture. */
export const pixelProjection = metres => (x, z, y = 0) => [x / metres, (z - y * rise) / metres];

/** The step that shows the whole region. */
export function stepFor([west, north, east, south], width, height) {
  return Math.max(0, steps.findLastIndex(metres => (east - west) / metres < width * 1.3 && (south - north) / metres < height * 1.5));
}
