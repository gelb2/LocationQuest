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
import { terminalPlan } from './street-buildings/terminal-plan.js';
import { terminalGrade } from './street-buildings/terminal-grade.js';
import { terminalMaterials } from './street-buildings/terminal-materials.js';
import { terminalMeshes } from './street-buildings/terminal-mesh.js';
import { streetReflection } from './street-buildings/street-reflection.js';
import { hospitalPlan, hospitalMaterials, hospitalMeshes } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan, gaTowerMeshes } from './street-buildings/ga-tower.js';
import { gaTowerMaterials } from './street-buildings/ga-tower-materials.js';

export async function buildScene(renderer, data, { compact, reflection, ground, lifetime, signal }) {
  const scene = new THREE.Scene();
  const resources = sceneResources(scene);
  lifetime.defer(() => resources.release());
  const mats = await mappedMaterials(renderer, data, compact);
  resources.useMaterials(Object.values(mats).filter(value => value.isMaterial || Array.isArray(value)));
  signal?.throwIfAborted();

  const world = new THREE.Group();
  scene.add(world);
  const terminal = terminalPlan(data.structures.buildings);
  const hospital = hospitalPlan(data.structures.buildings);
  const gaTower = gaTowerPlan(data.structures.buildings);
  const replaced = new Set([terminal, hospital, gaTower].filter(Boolean).map(plan => plan.item.id));
  const frontage = terminal ? terminalGrade(terminal, ground) : undefined;
  const base = frontage?.surface ?? ground;
  const approach = songjeongApproaches(data, base);
  const roadAt = approach?.surface ?? base;
  const deck = data.mobility.bridges.find(item => item.id === approach?.bridgeId);
  const clearance = deck ? deckClearance(deck, data.surface.water, roadAt) : undefined;
  const terrainAt = clearance?.surface ?? roadAt;
  const boxes = [...(approach?.boxes ?? []), clearance?.box].filter(Boolean);
  const streetPatches = frontage ? [frontage.box] : [];
  world.add(terrainMesh(data.elevation, mats.terrain, { surface: terrainAt, boxes, streetPatches }));
  assembleRoads(world, data.mobility, roadAt, mats, { approach, clearance, frontage });
  for (const link of approach?.links ?? []) world.add(approachMesh(link, mats.street));
  const surroundingBuildings = new THREE.Group();
  world.add(surroundingBuildings);
  assembleBuildings(surroundingBuildings, data.structures.buildings, mats, replaced);
  if (hospital) {
    const exterior = hospitalMaterials(mats.street);
    resources.useMaterials(Object.values(exterior));
    hospitalMeshes(surroundingBuildings, hospital, exterior);
  }
  if (gaTower) {
    const exterior = gaTowerMaterials(mats.street);
    resources.useMaterials(Object.values(exterior));
    gaTowerMeshes(surroundingBuildings, gaTower, exterior);
  }
  const exterior = terminal ? terminalMaterials({ concrete: mats.street.map }) : undefined;
  if (terminal) {
    resources.useMaterials(Object.values(exterior));
    terminalMeshes(world, terminal, exterior);
  }
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, approach);
  const trees = frontage ? data.vegetation.trees.map(frontage.treeAt) : data.vegetation.trees;
  const leaves = assembleVegetation(world, trees, compact);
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
  const reflections = terminal ? streetReflection(renderer, surroundingBuildings, sky.mesh, terminal, exterior.glass, compact) : undefined;
  if (reflections) lifetime.defer(reflections.dispose);
  const shines = makeObjectReflections(data, compact, renderer.getPixelRatio(), replaced);
  scene.add(shines.mesh);
  const lighting = mappedLighting(scene, renderer, data.manifest.bounds, compact);
  lifetime.defer(() => lighting.dispose());

  function light(dusk) {
    const profile = profiles[dusk ? 'dusk' : 'day'];
    lighting.apply(dusk, mats, water, sky);
    if (exterior) exterior.shop.emissiveIntensity = dusk ? .4 : 0;
    reflections?.light(profile, dusk);
    shines.light(profile);
    shore.light(dusk);
  }
  light(false);

  return {
    scene,
    streetViews: { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views },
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
      reflections?.update(camera);
      water.tick(reduced ? 0 : seconds, camera.zoom);
      if (!reduced) shore.tick(seconds);
      shines.tick(reduced ? 0 : seconds, camera);
      if (leaves) leaves.visible = camera.isPerspectiveCamera;
      sky.follow(camera);
    },
    light,
  };
}
