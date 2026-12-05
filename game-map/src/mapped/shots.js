import rows from './shots.json' with { type: 'json' };
import { scenePoint } from './live-places.js';

/** Photographed places inside a map: where, what kind, the name, and the number on the sign of a bus stop or the thing to photograph. */
export function shotsIn(manifest) {
  const [west, north, east, south] = manifest.focus ?? manifest.bounds;
  return rows.map(([latitude, longitude, kind, name, number]) => ({ point: scenePoint(manifest, longitude, latitude), kind, name, ...(kind === '버스정류장' ? { number } : { thing: number }) }))
    .filter(({ point: [x, z] }) => x > west && x < east && z > north && z < south);
}
