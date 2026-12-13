// 정본: [강남 고층 부위 표](../../design/landmarks/GANGNAM-TOWERS-CANON.md)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex, epsg5186 } from './mapped/tile-index.js';
import { assembleGangnamBuildings, civicKind, civicPlan } from './world-real/gangnam-landmarks.js';
import { gangnamTowers } from './world-real/gangnam/towers.js';
import { partsMaterial } from './world-real/parts.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name];
  return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
})));
const tileOf = { '삼성전자 서초사옥': '-9_7', '삼성생명 서초타워': '-9_7', '삼성화재 서초타워': '-9_7', 교보타워: '-9_6' };

test('each named tower stands on its GIS outline, reaches its register height and leaves no broken vertex', () => {
  for (const [name, tile] of Object.entries(tileOf)) {
    const data = readTile(tile), ground = groundSampler(data.elevation), spec = gangnamTowers[name];
    const own = data.structures.buildings.find(item => item.sourceId === spec.sources[0]);
    assert.ok(own, name);
    const plan = civicPlan({ kind: civicKind, name, point: own.point, floor: ground(...own.point) }, data.structures.buildings);
    assert.ok(plan && plan.shells.length >= 1, name);
    const group = new THREE.Group();
    const [ox, oz] = data.manifest.anchor, local = (lon, lat) => { const [e, n] = epsg5186(lon, lat); return [e - 210240 - ox, 551040 - n - oz]; };
    assembleGangnamBuildings(group, [plan], ground, local, partsMaterial('test', undefined, [0, -1000, 0]));
    const { geometry } = group.children[0];
    assert.ok(geometry.attributes.position.array.every(Number.isFinite), name);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox, top = own.baseY + own.heightM;
    // The top of the model is the register height; a cornice may stand a metre above it.
    assert.ok(Math.abs(max.y - top) < 1.2, `${name} ${max.y} ${top}`);
    const [x0, x1] = [Math.min(...own.ring.map(p => p[0])), Math.max(...own.ring.map(p => p[0]))];
    assert.ok(min.x > x0 - 8 && max.x < x1 + 8, name);
    assert.ok(geometry.index.count / 3 < 120000, name + ' ' + geometry.index.count / 3);
  }
});
