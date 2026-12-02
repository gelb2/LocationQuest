import * as THREE from 'three';
import { profiles } from '../lighting.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { songjeongApproaches } from './bridge-approach.js';
import { approachMesh } from './approach-mesh.js';
import { assembleBankJoin } from './bank-join.js';
import { assembleBridges } from './bridges.js';
import { assembleBuildings } from './buildings.js';
import { deckClearance } from './deck-clearance.js';
import { assembleRoads } from './roads.js';
import { terrainMesh } from './terrain-mesh.js';
import { mappedLighting } from './lighting.js';
import { mappedMaterials } from './materials.js';
import { makeObjectReflections } from './object-reflections.js';
import { sceneResources } from '../webgl-resources.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { assembleVegetation } from './vegetation.js';
import { makeMappedWater } from './water.js';

export async function buildScene(renderer, data, { compact, reflection, ground, lifetime, signal }) {
  const scene = new THREE.Scene();
  const resources = sceneResources(scene);
  lifetime.defer(() => resources.release());
  const mats = await mappedMaterials(renderer, data, compact);
  resources.useMaterials(Object.values(mats).filter(value => value.isMaterial || Array.isArray(value)));
  signal?.throwIfAborted();

  const world = new THREE.Group();
  scene.add(world);
  const approach = songjeongApproaches(data, ground);
  const roadAt = approach?.surface ?? ground;
  const deck = data.mobility.bridges.find(item => item.id === approach?.bridgeId);
  const clearance = deck ? deckClearance(deck, data.surface.water, roadAt) : undefined;
  const terrainAt = clearance?.surface ?? roadAt;
  world.add(terrainMesh(data.elevation, mats.terrain, approach, clearance));
  assembleRoads(world, data.mobility, roadAt, mats, approach, clearance);
  for (const link of approach?.links ?? []) world.add(approachMesh(link, mats.street));
  assembleBuildings(world, data.structures.buildings, mats);
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, approach);
  const leaves = assembleVegetation(world, data.vegetation.trees, compact);
  assembleShoreDetails(world, shoreDetails(data), terrainAt);
  assembleBankJoin(world, data, terrainAt, mats.wetBank);

  const water = makeMappedWater(data, {
    reflection, compact, resolution: compact ? 320 : 640, bedColor: mats.riverbed, materialLayers: mats.detail,
  });
  lifetime.defer(() => water.dispose());
  if (water.mesh.isReflector) resources.externalMaterial(water.mesh.material);
  scene.add(water.mesh);

  const shore = makeShoreHighlights(data.surface.water, data.manifest.bounds, data.elevation.waterY);
  scene.add(shore.mesh);
  const sky = riverSky();
  scene.add(sky.mesh);
  const shines = makeObjectReflections(data, compact, renderer.getPixelRatio());
  scene.add(shines.mesh);
  const lighting = mappedLighting(scene, renderer, data.manifest.bounds, compact);
  lifetime.defer(() => lighting.dispose());

  function light(dusk) {
    lighting.apply(dusk, mats, water, sky);
    shines.light(dusk ? profiles.dusk : profiles.day);
    shore.light(dusk);
  }
  light(false);

  return {
    scene,
    compile(camera) {
      sky.follow(camera);
      shines.mesh.visible = true;
      if (leaves) leaves.visible = true;
      try {
        renderer.compile(scene, camera);
      } finally {
        shines.mesh.visible = false;
        if (leaves) leaves.visible = false;
      }
    },
    update(seconds, camera, reduced) {
      water.tick(reduced ? 0 : seconds, camera.zoom);
      if (!reduced) shore.tick(seconds);
      shines.tick(reduced ? 0 : seconds, camera);
      if (leaves) leaves.visible = camera.isPerspectiveCamera;
      sky.follow(camera);
    },
    light,
  };
}
