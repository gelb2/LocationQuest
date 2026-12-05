import halls from './halls.json' with { type: 'json' };
import { scenePoint } from './live-places.js';
import { containsPoint } from './polygon-coverage.js';
import { shotsIn } from './shots.js';
import { groundSampler } from './spatial.js';

/** Photographed buildings that the building record does not have yet. Their outlines come from OpenStreetMap, that of the small gym is drawn. Their heights are drawn.
 * A pavilion of the fortress keeps its recorded outline and gets the roof it has. */
export function withHalls(scene) {
  const { manifest, structures, elevation } = scene, [west, north, east, south] = manifest.bounds, ground = groundSampler(elevation);
  const pavilions = shotsIn(manifest).filter(({ kind }) => kind === '누각'), added = halls.flatMap(({ id, name, heightM, ring }) => {
    const points = ring.map(([latitude, longitude]) => scenePoint(manifest, longitude, latitude));
    if (!points.every(([x, z]) => x > west && x < east && z > north && z < south)) return [];
    const area = points.reduce((sum, [x, z], index) => { const [px, pz] = points.at(index - 1); return sum + px * z - x * pz; }, 0);
    if (area < 0) points.reverse();
    const middle = [0, 1].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    return [{ id, source: 'osm', sourceId: id, name, ring: [...points, points[0]], holes: [], point: middle, role: 'public', heightM, heightQuality: 'display_estimate', baseY: Math.min(...points.map(point => ground(...point))), roof: 'flat' }];
  });
  const stale = item => added.some(hall => containsPoint(hall, item.point) || hall.ring.some(point => containsPoint(item, point)));
  const buildings = structures.buildings.filter(item => !stale(item)).map(item => pavilions.some(({ point }) => containsPoint(item, point)) ? { ...item, roof: 'hanok' } : item);
  return { ...scene, structures: { ...structures, buildings: [...buildings, ...added] } };
}
