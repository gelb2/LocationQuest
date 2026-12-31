import { join } from 'node:path';
import { iosVariant } from '../../scripts/app-name.mjs';
import { own, web } from './local.mjs';

export const variantMarker = ({ product, channel, mode }) => `LQ_VARIANT:${product}:${channel}:${mode}`;

export function edition(product, channel) {
  const identity = iosVariant(product, channel);
  const atlas = product === 'atlas', dev = channel === 'dev';
  const target = atlas ? 'SeoulAtlas' : 'SeoulBreach';
  const work = join(own, 'variants', product, channel);
  return {
    product, channel, ...identity, target,
    mode: atlas ? 'explore' : 'battle',
    scheme: dev ? target + 'Dev' : target,
    configuration: dev ? 'Development' : 'Release',
    work, derived: join(work, 'derived'), staged: web({ work }),
    validation: false, cheat: false,
  };
}
