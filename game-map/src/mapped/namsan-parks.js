// 정본: [남산 공원](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-공원)
import { containsPoint } from './polygon-coverage.js';

// Match the inner ways of Baekbeom Park in seoul-261211.osm.pbf by a point
// inside each ring, in metres relative to the centre of tile -13_0.
const plots = [
  [779347582, 'wood', [-169.97, -49.4]], [779347583, 'sidewalk', [-72.49, -92.68]],
  [779347584, 'garden', [-123.57, -75.44]], [779347585, 'wood', [-143.01, -80.02]],
  [779347586, 'garden', [-163.44, -71.22]], [779347587, 'wood', [-35.47, -113.73]],
  [779347588, 'wood', [-219.85, -81.56]], [779347589, 'garden', [-189.81, -92.91]],
  [779347590, 'garden', [-198.07, -130.67]], [779347591, 'wood', [-254.47, -120.15]],
  [781316502, 'wood', [-29.19, -78.97]], [784510177, 'scrub', [-186.42, -41.92]],
];
// This paved way touches another boundary and has no ring of its own in the tile.
const stones = [[-35.39,-70.31],[-42.42,-66.5],[-20.53,-53.08],[-11.79,-45.75],[-5.14,-49.06],[-10.37,-52.99],[-10.52,-54.7],[-9.67,-56.96],[-3.24,-65.95],[-15.43,-75.08],[-20.98,-67.08],[-24.86,-64.67],[-27.37,-64.39],[-35.39,-70.31]];

export function withParkPlots(scene) {
  if (scene.manifest.id !== '-13_0') return scene;
  const park = scene.surface.green.find(item => item.sourceId === 'osm/relation/10804175' && item.sourceVersion === 5);
  if (!park) return scene;
  const green = [...scene.surface.green], roadSurfaces = [...scene.street.roadSurfaces];
  const seen = new Set([...green, ...roadSurfaces].map(item => item.sourceId));
  function add(number, role, point, ring) {
    const sourceId = 'osm/way/' + number;
    if (seen.has(sourceId)) return;
    seen.add(sourceId);
    const target = role === 'sidewalk' ? roadSurfaces : green;
    target.push({ sourceId, id: sourceId + ':0', source: 'osm', role, point, ring, holes: [] });
  }
  for (const ring of park.holes) {
    const plot = plots.find(([, , point]) => containsPoint({ ring, holes: [] }, point));
    if (plot) add(...plot, ring);
  }
  add(781316503, 'sidewalk', [-18, -61], stones);
  return { ...scene, surface: { ...scene.surface, green }, street: { ...scene.street, roadSurfaces } };
}

const parks = new Set(['osm/relation/10804175', 'osm/relation/5498014', 'osm/way/767063622']);
export const namsanPark = shape => parks.has(shape.sourceId);

// Namsan outdoor botanical garden, OSM ways in the 2026-12-11 Seoul extract.
// The names of the pine and ginkgo plots describe the planting, not a census.
export const summitForest = area => area.sourceId === 'osm/way/244397333';
const plotsById = new Map([
  [1581658171, 'moss'], [1581662514, 'pine'], [1581664379, 'bamboo'], [1581668392, 'pond'],
  [1581686177, 'ginkgo'], [1581686178, 'play'], [1581686179, 'hibiscus'],
  [1581686180, 'yeongji'], [1581686181, 'azalea'], [1581686182, 'plum'],
].map(([id, kind]) => ['osm/way/' + id, kind]));
export const gardenPlot = area => plotsById.get(area.sourceId);
