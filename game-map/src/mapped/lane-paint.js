// 정본: [차선과 정지선](../../../design/GRAPHICS-RENDERING-CANON.md#차선과-정지선)
import { aside } from './aside.js';

/** Middle, lane and edge lines for one stretch between junctions, and the stop line before a crossing. */
export function markStretch({ white, yellow }, { path, widthM, stops = [], oneway }, ground, paintLine) {
  const half = widthM / 2;
  if (oneway) {
    // 한 방향 차도: 왼쪽 끝은 노란 선, 오른쪽 끝은 흰 선이다.
    const lanes = Math.max(1, Math.floor((widthM - .4) / 3));
    paintLine(yellow, aside(path, .32 - half), ground, .14);
    for (let lane = 1; lane < lanes; lane++) paintLine(white, aside(path, (half - .32) * (2 * lane / lanes - 1)), ground, .13, [3, 8]);
    paintLine(white, aside(path, half - .32), ground, .14);
    return;
  }
  if (widthM < 5.4) {
    for (const side of [-1, 1]) paintLine(white, aside(path, side * (half - .32)), ground, .12);
    return;
  }
  const lanes = Math.max(1, Math.floor((half - .3) / 3));
  for (const shift of widthM > 12 ? [-.16, .16] : [0]) paintLine(yellow, aside(path, shift), ground, .14);
  for (const side of [-1, 1]) {
    for (let lane = 1; lane < lanes; lane++) paintLine(white, aside(path, side * (half - .4) * lane / lanes), ground, .13, [3, 8]);
    paintLine(white, aside(path, side * (half - .4)), ground, .14);
  }
  stops.forEach((stop, end) => {
    if (!stop) return;
    const [[x, z], [bx, bz]] = end ? [path.at(-1), path.at(-2)] : path, length = Math.hypot(x - bx, z - bz);
    const right = [-(z - bz) / length, (x - bx) / length];
    paintLine(white, [[x + right[0] * .3, z + right[1] * .3], [x + right[0] * (half - .5), z + right[1] * (half - .5)]], ground, .42);
  });
}

/** The paint of the lanes, which shows as far as the roads do. */
// Paint of a recorded line by its kind: colour, width and dash (paint and gap in metres). Gwangju-daero's survey names median and
// separator; Seoul's lane records the rest (tools/geography/collect_city.py LANES). Korean lane dashes are 3 m of paint and 5 m apart.
export const lines = {
  median: ['yellow', .13], separator: ['white', .13, [3.25, 8]], dashed: ['white', .15, [3, 8]], solid: ['white', .15], stop: ['white', .45],
  yellow: ['yellow', .15], 'yellow-dashed': ['yellow', .15, [3, 8]], bus: ['blue', .2],
};
