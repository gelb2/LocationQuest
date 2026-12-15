import { facade } from './facade.mjs';
import { createHash } from 'node:crypto';
import { Parts } from '../../game-map/src/world-real/parts.js';
import { namsanBuildings } from '../../game-map/src/world-real/namsan-buildings.js';

export function measure(models, ground, x, y, tile) {
  const result = {};
  for (const plan of models) {
    const spec = namsanBuildings[plan.name];
    if (!spec?.axis || plan.shells.length !== 1) continue;
    const b = plan.shells[0];
    if (b.source !== 'gis_buildings') continue;
    const parts = new Parts();
    spec.draw(parts, plan.shells, ground);
    if (!parts.index.length || !parts.position.length || !parts.position.every(Number.isFinite))
      throw Error(plan.name + ' 빈 모델 또는 잘못된 좌표');
    let top = -Infinity;
    for (let i = 1; i < parts.position.length; i += 3) top = Math.max(top, parts.position[i]);
    result[b.sourceId.split('/')[1]] = {
      facade: facade(plan, spec, parts), name: plan.name, tile, floors: b.floors, height: b.heightM,
      top: +(top - b.baseY).toFixed(3),
      ring: b.ring.map(([u,v]) => [+(x+u).toFixed(2), +(y-v).toFixed(2)]),
      mesh: createHash('sha256').update(JSON.stringify(parts)).digest('hex')
    };
  }
  return result;
}
