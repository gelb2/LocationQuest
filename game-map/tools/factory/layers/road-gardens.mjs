// 정본: [남산 공원](../../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-공원)
import { readFileSync } from 'node:fs';
import { paintedTile, tileScene } from '../../../src/mapped/load-tiles.js';
import { gardenPlot } from '../../../src/mapped/namsan-parks.js';
import { containsPoint } from '../../../src/mapped/polygon-coverage.js';
import { woodland } from '../../../src/mapped/woodland.js';

// Use the game's planting positions before adding any NGII surfaces.
const { grid, key, tile, layers } = JSON.parse(readFileSync(0));
const scene = tileScene({ grid, tiles: { [key]: tile } }, key, layers);
const plots = scene.surface.green.filter(gardenPlot);
const trees = woodland(paintedTile(scene)).filter(({ x, z }) => plots.some(p => containsPoint(p, [x, z])));
process.stdout.write(JSON.stringify({ plots: plots.map(p => p.sourceId), trees: trees.map(t => [t.x, t.z]) }));
