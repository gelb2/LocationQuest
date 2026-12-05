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
      for (const folder of ['data', 'rings', 'tiles']) for (const region of readdirSync(join(out, folder))) for (const file of statSync(join(out, folder, region)).isDirectory() ? readdirSync(join(out, folder, region)) : []) {
        const path = join(out, folder, region, file);
        if (/^[a-z]+-[0-9a-f]{12}\.json$/.test(file)) writeFileSync(path + '.gz', gzipSync(readFileSync(path), { level: 9 }));
      }
    },
  };
};

export default { plugins: [packedLayers()] };
