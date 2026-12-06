// 정본: [구역](../design/RENDERING-STRATEGY-CANON.md#구역)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Each scene layer also goes out gzip-compressed beside itself, so any server sends the small file. The loader checks the unpacked bytes. */
const packedLayers = () => {
  let out;
  return {
    name: 'packed-layers',
    apply: 'build',
    configResolved(config) { out = config.build.outDir; },
    closeBundle() {
      // The photographed surfaces in a GPU's own format compress as well; the map asks for the packed copy first.
      for (const file of readdirSync(join(out, 'assets/surfaces')).filter(name => name.endsWith('.ktx'))) writeFileSync(join(out, 'assets/surfaces', file + '.gz'), gzipSync(readFileSync(join(out, 'assets/surfaces', file)), { level: 9 }));
      for (const folder of ['data', 'rings', 'tiles']) for (const region of readdirSync(join(out, folder))) for (const file of statSync(join(out, folder, region)).isDirectory() ? readdirSync(join(out, folder, region)) : []) {
        const path = join(out, folder, region, file);
        if (/^[a-z]+-[0-9a-f]{12}\.json$/.test(file)) writeFileSync(path + '.gz', gzipSync(readFileSync(path), { level: 9 }));
      }
    },
  };
};

// The chunk that holds the GPU resource helpers keeps their name whatever else Rollup puts in it; the bundle check looks for it.
const chunkFileNames = chunk => chunk.moduleIds.some(id => id.endsWith('/src/webgl-resources.js')) ? 'assets/webgl-resources-[hash].js' : 'assets/[name]-[hash].js';

export default { plugins: [packedLayers()], build: { rollupOptions: { output: { chunkFileNames } } } };
