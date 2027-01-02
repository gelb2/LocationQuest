import { join } from 'node:path';
import { iosVariant } from '../../scripts/app-name.mjs';
import { variantMarker, variantMode } from '../../tauri/scripts/variant.mjs';
import { own, web } from './local.mjs';

export { variantMarker };

export function edition(product, channel) {
  const identity = iosVariant(product, channel);
  const atlas = product === 'atlas', dev = channel === 'dev';
  const target = atlas ? 'SeoulAtlas' : 'SeoulBreach';
  const work = join(own, 'variants', product, channel);
  return {
    product, channel, ...identity, target,
    mode: variantMode(product),
    scheme: dev ? target + 'Dev' : target,
    configuration: dev ? 'Development' : 'Release',
    work, derived: join(work, 'derived'), staged: web({ work }),
    validation: false, cheat: false,
  };
}
