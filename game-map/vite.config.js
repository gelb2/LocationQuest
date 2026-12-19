// 정본: [구역](../design/RENDERING-STRATEGY-CANON.md#구역)
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packTileCoordinates } from './tools/pack-tile-coordinates.mjs';
import { packSeoulDistance } from './tools/pack-seoul-distance.mjs';
import { bakeLandmarks } from './tools/bake-landmarks.mjs';
import { gzipSync } from 'node:zlib';

/** Each scene layer also goes out gzip-compressed beside itself, so any server sends the small file. The loader checks the unpacked bytes. */
const packedLayers = () => {
  let out;
  return {
    name: 'packed-layers',
    apply: 'build',
    configResolved(config) { out = config.build.outDir; },
    async closeBundle() {
      const seoul = join(out, 'cities/seoul');
      if (existsSync(join(seoul, 'far/ground.json'))) await packSeoulDistance(seoul);
      // The photographed surfaces in a GPU's own format compress as well; the map asks for the packed copy first.
      for (const file of readdirSync(join(out, 'assets/surfaces')).filter(name => name.endsWith('.ktx'))) writeFileSync(join(out, 'assets/surfaces', file + '.gz'), gzipSync(readFileSync(join(out, 'assets/surfaces', file)), { level: 9 }));
      // Every city's files lie under its own path (geodata/cities.json): Gwangju's at the top, Seoul's under cities/seoul/.
      const cities = Object.values(JSON.parse(readFileSync(new URL('./geodata/cities.json', import.meta.url))).cities).map(city => join(out, city.path));
      for (const root of cities) for (const folder of ['data', 'rings', 'tiles'].map(name => join(root, name)).filter(existsSync)) for (const region of readdirSync(folder)) for (const file of statSync(join(folder, region)).isDirectory() ? readdirSync(join(folder, region)) : []) {
        const path = join(folder, region, file);
        if (!/^[a-z]+-[0-9a-f]{12}\.json$/.test(file)) continue;
        const plain = readFileSync(path), packed = gzipSync(plain, { level: 9 });
        writeFileSync(path + '.gz', packed);
        // A city past the first goes out packed only, so the deployment stays within its size: the map asks for the packed copy first.
        // The map takes a packed copy only up to the plain size, so a small layer that packs larger stays plain.
        if (root !== cities[0] && packed.length < plain.length) unlinkSync(path);
      }
      if (existsSync(join(seoul, 'tiles/index.json'))) {
        packTileCoordinates(seoul);
        await bakeLandmarks(seoul);
      }
    },
  };
};

// The chunk that holds the GPU resource helpers keeps their name whatever else Rollup puts in it; the bundle check looks for it.
const chunkFileNames = chunk => chunk.moduleIds.some(id => id.endsWith('/src/webgl-resources.js')) ? 'assets/webgl-resources-[hash].js' : 'assets/[name]-[hash].js';

export default { plugins: [packedLayers()], build: { rollupOptions: { output: { chunkFileNames } } } };
