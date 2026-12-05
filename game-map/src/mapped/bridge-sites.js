import { areaIndex } from './area-index.js';
import { bridgeRails } from './bridge-details.js';
import { edgeDistance } from './bridge-grade.js';
import { containsPoint } from './polygon-coverage.js';
import { shotsIn } from './shots.js';

// Height of the rail in metres and, where it is recorded, the number of spans. https://www.data.go.kr/data/15120675/fileData.do
const recorded = {
  8: [1.3], 9: [1.2], 118: [.85, 1], 121: [1.1, 1], 130: [1.2], 134: [.87], 138: [.85], 668001: [.6, 7], 679001: [1.1, 5], 1130001: [1.1, 4], 1710001: [1], 91048001: [1], 91060001: [.8, 2],
};
const sites = new WeakMap();

/** The bridges a course photographs. `run` is the rail beside the spot, from the end next to it. `front` ones are seen from the street that leads onto them. */
export function bridgeSites({ manifest, mobility, surface, street }) {
  if (sites.has(mobility)) return sites.get(mobility);
  const wet = areaIndex(surface.water);
  const found = shotsIn(manifest).filter(({ kind }) => kind === '다리').flatMap(({ name, point, thing }) => {
    // A bridge the course names but the records leave unnamed is the unnamed one at the spot.
    const deck = mobility.bridges.find(item => item.name === name && edgeDistance(item, ...point) < 12)
      ?? mobility.bridges.find(item => !item.name && item.crossesWater && edgeDistance(item, ...point) < 12);
    if (!deck) return [];
    const reach = ([x, z]) => Math.hypot(x - point[0], z - point[1]), size = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [longest] = bridgeRails(deck, surface.water).map(({ start, end }) => [start, end]).sort((p, q) => size(q) - size(p)), way = [0, 1].map(axis => (longest[1][axis] - longest[0][axis]) / size(longest));
    const runs = deck.ring.slice(1).map((end, index) => [deck.ring[index], end]).filter(([a, b]) => size([a, b]) > 6 && Math.abs((b[0] - a[0]) * way[0] + (b[1] - a[1]) * way[1]) > size([a, b]) * .7)
      .sort((p, q) => size(q) - size(p)).slice(0, 2).map(ends => {
        const [a, b] = ends.toSorted((p, q) => reach(p) - reach(q)), length = size(ends), along = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        const side = [along[1], -along[0]], middle = [0, 1].map(axis => (a[axis] + b[axis]) / 2 + side[axis]);
        return { a, b, length, along, out: containsPoint(deck, middle) ? side.map(value => -value) : side };
      });
    const off = ({ a, out }) => Math.abs((point[0] - a[0]) * out[0] + (point[1] - a[1]) * out[1]);
    // Of the two sides the spot lies on one. A side without water below it cannot show the stream, and a bus stop would hide the name.
    const flow = ({ a, along, out, length }) => Array.from({ length: Math.ceil(length) }, (_, far) => far).find(far => wet(...[0, 1].map(axis => a[axis] + along[axis] * far + out[axis] * 3)));
    const worth = run => off(run) + (flow(run) === undefined ? 100 : 0) + (street?.stops.some(({ point: [x, z] }) => Math.hypot(x - run.a[0], z - run.a[1]) < 5) ? 30 : 0);
    const run = runs.toSorted((p, q) => worth(p) - worth(q))[0], [rail = 1.1, spans] = recorded[deck.sourceId.split('/')[1]] ?? [];
    // The name stands at the end nearer to the water.
    if (flow(run) > Math.max(14, run.length / 2)) for (const item of runs) Object.assign(item, { a: item.b, b: item.a, along: item.along.map(value => -value) });
    return [{ name, deck, run, runs, rail, spans: spans ?? Math.max(1, Math.round((deck.lengthM ?? run.length) / 18)), front: thing === '앞' }];
  });
  sites.set(mobility, found);
  return found;
}
