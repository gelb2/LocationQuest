// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 설정이 부품 모형을 이름한 건물의 모형을 받아 짓는다.
import { partsHash } from '../mapped/building-settings.js';
import { signOf } from './factory/baked.js';
import { partsModel } from './factory/index.js';
import { smallParts } from './small-attributes.js';
import { openTileModels } from './tile-models.js';

// The files come together; the models are built one after another, giving the page a turn every few milliseconds.
// The build has made most of them already (tools/bake-landmarks.mjs): those are read as they are. One whose values differ here (an editor's draft, the summit survey) is made on the spot.
const contextOf = item => ({ outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors });

/** `wanted` 의 모형을 `tile.partModels` 에 넣고, 하나를 넣을 때마다 그 건물을 `stand(id)` 로 알린다. 읽지 못한 건물은 일반 건물로 남는다. */
export async function loadPartModels(tile, wanted, { settings, stand }) {
  const ready = openTileModels(tile, await settings.meshes(tile.id));
  if (tile.controller.signal.aborted) return;
  const files = wanted.map(item => {
    const hash = partsHash(item.settings), open = ready?.(item.id, signOf(hash, contextOf(item)));
    return open ? { open } : settings.model(hash).then(json => ({ json }), error => ({ error }));
  });
  let since = performance.now();
  for (const [index, item] of wanted.entries()) {
    const key = item.sourceId ?? item.id, { open, json, error } = await files[index];
    if (tile.state === 'gone') return;
    try {
      if (error) throw error;
      const made = open ? open() : partsModel(json, contextOf(item));
      if (!open) smallParts(made.parts);
      tile.partModels.push({ item, made });
      stand(item.id);
      tile.use.model(key, 'parts:' + partsHash(item.settings), { triangles: made.triangles });
    } catch (failure) {
      console.error(failure);
      item.modelMissing = true;
      tile.use.fallback(key, 'parts');
    }
    if (performance.now() - since > 8) { await new Promise(resolve => setTimeout(resolve, 0)); since = performance.now(); }
  }
  ready?.close();
}
