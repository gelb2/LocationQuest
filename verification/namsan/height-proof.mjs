import assert from 'node:assert/strict';
import { Group, MeshBasicMaterial } from 'three';
import { assembleBuildings } from '../../game-map/src/world-real/buildings.js';
import { oldTownSteps } from '../../game-map/src/world-real/old-town.js';
import { districtPalette } from '../../game-map/src/mapped/spatial.js';
import targets from '../../game-map/src/world-real/namsan-vworld.json' with {type:'json'};

export function heightSample(item, data, ground) {
  const key = item.sourceId.split('/')[1];
  if (!Object.hasOwn(targets, key)) return;
  const group = new Group(), roof = new MeshBasicMaterial(), wall = new MeshBasicMaterial();
  try {
    if (item.roof === 'hanok') {
      const scene = {structures:{buildings:[item]}, street:{fences:[]}, manifest:data.manifest};
      for (const _ of oldTownSteps(group, scene, ground, {hallRoof:roof}, new Set())) { /* drain */ }
    } else {
      assembleBuildings(group, [item], {roof, roofTile:roof, facades:districtPalette.map(() => wall)});
    }
    let top = -Infinity, wallTop = -Infinity;
    for (const {geometry, material} of group.children) {
      const pos = geometry.getAttribute('position');
      assert.ok(pos.count && pos.array.every(Number.isFinite), key);
      geometry.computeBoundingBox();
      const y = geometry.boundingBox.max.y - item.baseY;
      top = Math.max(top, y);
      if (material !== roof) wallTop = Math.max(wallTop, y);
    }
    assert.ok(Number.isFinite(wallTop) && Number.isFinite(top), key);
    return {top:+top.toFixed(3), wallTop:+wallTop.toFixed(3), roof:item.roof};
  } finally {
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      if (mesh.material !== roof && mesh.material !== wall) mesh.material.dispose();
    }
    wall.dispose();
    roof.dispose();
  }
}
