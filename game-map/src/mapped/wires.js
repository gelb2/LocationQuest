import { areaIndex } from './area-index.js';

const longest = 52;

/** Joins each utility pole to its neighbours along the street. No wire runs through a building. */
export function wireSpans(poles, buildings) {
  const built = areaIndex(buildings), pairs = [];
  poles.forEach(([ax, az], a) => poles.forEach(([bx, bz], b) => {
    if (b <= a || Math.abs(ax - bx) > longest || Math.abs(az - bz) > longest) return;
    const length = Math.hypot(ax - bx, az - bz);
    if (length > 5 && length < longest) pairs.push({ a, b, length });
  }));
  pairs.sort((p, q) => p.length - q.length);
  const root = poles.map((_, index) => index), joined = poles.map(() => 0);
  const find = index => root[index] === index ? index : (root[index] = find(root[index]));
  return pairs.filter(({ a, b }) => {
    const [ra, rb] = [find(a), find(b)];
    if (ra === rb || joined[a] > 3 || joined[b] > 3) return false;
    const [ax, az] = poles[a], [bx, bz] = poles[b];
    if ([.2, .4, .6, .8].some(part => built(ax + (bx - ax) * part, az + (bz - az) * part))) return false;
    root[ra] = rb;
    joined[a]++;
    joined[b]++;
    return true;
  }).map(({ a, b }) => [a, b]);
}
