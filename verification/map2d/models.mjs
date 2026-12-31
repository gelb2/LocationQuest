// 정본: [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 3D가 건물 대신 세운 모형과 2D가 그림에 옮긴 모형을 비교한다. 큰 꼭짓점 배열은 한쪽씩 놓는다.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { partsHash } from '../../game-map/src/mapped/building-settings.js';
import { recordedWorks } from '../../game-map/src/mapped/record-cover.js';
import { shotsIn } from '../../game-map/src/mapped/shots.js';
import { partFiles } from '../../game-map/src/pixel-real/part-models.js';
import { modelRows } from '../../game-map/src/world-real/factory/baked.js';
import { jongnoInTile } from '../../game-map/src/world-real/jongno/here.js';
import { kinds, seoulPlans, standsIn } from '../../game-map/src/world-real/seoul-landmarks.js';
import { hospitalPlan } from '../../game-map/src/world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from '../../game-map/src/world-real/street-buildings/ga-tower.js';
import { namsanTowerPlan } from '../../game-map/src/world-real/street-buildings/namsan-tower.js';
import { terminalPlan } from '../../game-map/src/world-real/street-buildings/terminal-plan.js';
import { loadPartModels } from '../../game-map/src/world-real/tile-part-models.js';

function shape(item, made) {
  const hash = createHash('sha256');
  let base = Infinity, top = -Infinity, count = 0;
  for (const mesh of [made.parts, made.wall]) if (mesh) {
    const points = mesh.attributes.position;
    hash.update(points.array);
    if (mesh.index) hash.update(mesh.index.array);
    count += points.count;
    for (let i = 0; i < points.count; i++) {
      const y = points.getY(i);
      base = Math.min(base, y);
      top = Math.max(top, y);
    }
  }
  return { digest: hash.digest('hex'), count, base: base + item.baseY, top: top + item.baseY };
}

export function modelCheck(settings, out) {
  const drawn = new Map(), overrides = [];
  async function parts(id, items) {
    const files = await partFiles(settings, id, items);
    for (const item of items) {
      const make = files.models.get(item.id);
      if (make) files.models.set(item.id, () => {
        const made = make();
        drawn.set(item.id, shape(item, made));
        return made;
      });
    }
    return files;
  }
  async function compare(id, { data, grounds, expected }, grid, drawing) {
    const { structures: { buildings }, manifest } = data;
    const replaced = new Set(recordedWorks(data)), special = new Set(), owners = new Map();
    for (const plan of [terminalPlan(buildings), hospitalPlan(buildings), gaTowerPlan(buildings), namsanTowerPlan(data, grid)]) {
      if (plan?.item) special.add(plan.item.id);
      if (plan?.relay) special.add(plan.relay.id);
    }
    if (manifest.namsanTower || jongnoInTile(manifest) || shotsIn(manifest).some(row => kinds.includes(row.kind))) {
      const recorded = grounds.recorded();
      const plans = seoulPlans(recorded, grounds.terrainAt);
      // tile-world.js의 owned에 든 건물만 부품 모형에서 빠진다. 어떤 명소가 맡는지도 남긴다.
      for (const plan of plans) for (const key of standsIn([plan], recorded.structures.buildings)) {
        special.add(key);
        if (!owners.has(key)) owners.set(key, []);
        owners.get(key).push({ kind: plan.kind, name: plan.name, point: plan.point });
      }
    }
    for (const key of special) replaced.add(key);
    out.count('landmarkReplacements', special.size);
    for (const item of buildings) if (item.roof === 'hanok') replaced.add(item.id);
    const wanted = buildings.filter(b => partsHash(b.settings) && !owners.has(b.id));
    const seen = new Set(drawing.filter(b => b.solid).map(b => b.id));
    for (const item of buildings) if (partsHash(item.settings) && owners.has(item.id)) {
      const solid = seen.has(item.id), duplicate = drawn.has(item.id);
      overrides.push({ tile: id, id: item.id, owners: owners.get(item.id), baseY: item.baseY, outline: item.ring.length, solid, duplicate });
      out.count('partOverrides');
      if (!solid || duplicate || !item.ring.length) out.miss('partOverride', id, item.id);
    }
    if (wanted.length) {
      const tile = { id, controller: new AbortController(), lifetime: [], partModels: [], use: { model() {}, fallback(key) { out.miss('modelFallback', id, key); } } };
      try {
        await loadPartModels(tile, wanted, { settings: {
          model: key => settings.model(key),
          async meshes(key) {
            const bytes = await settings.meshes(key);
            return bytes && modelRows(bytes).rows;
          },
        }, stand: key => replaced.add(key) });
        for (const { item, made } of tile.partModels) {
          const ref = shape(item, made), got = drawn.get(item.id);
          if (!ref.count || !Number.isFinite(ref.base) || !isDeepStrictEqual(ref, got)) out.miss('partGeometry', id, item.id);
          out.count('partModels');
          out.count('partVertices', ref.count);
          if (ref.base !== item.baseY) out.count('partOriginAboveOrBelowBase');
          drawn.delete(item.id);
        }
      } finally {
        for (const { made } of tile.partModels) { made.parts?.dispose(); made.wall?.dispose(); }
        for (const release of tile.lifetime) release();
      }
    }
    for (const key of drawn.keys()) out.miss('extraPart', id, key);
    drawn.clear();
    for (const b of expected) {
      if (replaced.has(b.id) !== seen.has(b.id)) out.miss(seen.has(b.id) ? 'extraModel' : 'missingModel', id, b.id);
      if (special.has(b.id) && !b.ring?.length) out.miss('landmarkBase', id, b.id);
    }
  }
  return { parts, compare, overrides };
}
