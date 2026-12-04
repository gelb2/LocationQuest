import * as THREE from 'three';
import { regionLight } from '../lighting.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { songjeongApproaches } from '../mapped/bridge-approach.js';
import { approachMesh, assembleApproachEdges } from './approach-mesh.js';
import { assembleBankJoin } from './bank-join.js';
import { assembleBridgeSupports } from './bridge-supports.js';
import { assembleBridges } from './bridges.js';
import { assembleBuildingDetails } from './building-details.js';
import { assembleBuildings, assembleFoundations } from './buildings.js';
import { deckClearance } from './deck-clearance.js';
import { assembleRoads } from './roads.js';
import { roadEdgeTerrain, roadIsFootpath } from './road-edges.js';
import { makeGroundCover } from './ground-cover.js';
import { assembleParking } from './parked-cars.js';
import { terrainMesh } from './terrain-mesh.js';
import { mappedLighting } from './lighting.js';
import { mappedMaterials } from './materials.js';
import { makeObjectReflections } from './object-reflections.js';
import { sceneResources } from '../webgl-resources.js';
import { makeDetailRange } from './detail-range.js';
import { assembleStreetObjects } from './street-objects.js';
import { assembleWoodland } from './woodland.js';
import { makeBirds } from './birds.js';
import { roadHeight } from './road-height.js';
import { makeTraffic } from './traffic.js';
import { assembleSurroundings } from './surroundings.js';
import { groundAround } from '../mapped/surroundings.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { assembleVegetation } from './vegetation.js';
import { makeMappedWater } from './water.js';
import { terminalPlan } from './street-buildings/terminal-plan.js';
import { terminalGrade } from './street-buildings/terminal-grade.js';
import { terminalMaterials } from './street-buildings/terminal-materials.js';
import { terminalMeshes } from './street-buildings/terminal-mesh.js';
import { streetReflection, updateStreetReflections } from './street-buildings/street-reflection.js';
import { hospitalPlan, hospitalMaterials, hospitalMeshes } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan, gaTowerMeshes } from './street-buildings/ga-tower.js';
import { gaTowerMaterials } from './street-buildings/ga-tower-materials.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { sidewalkLift } from './street-details.js';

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
  const edgeTerrain = clearance ? roadEdgeTerrain(deck, data.surface.water, clearance, [
    ...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath),
  ]) : undefined;
  const terrainAt = clearance?.surface ?? roadAt;
  const streetPaving = data.mobility.roads.filter(road => road.source === 'road_edges' && road.role !== 'carriageway');
  const apron = streetPaving.find(road => road.role === 'terminal_paving');
  const apronZ = apron?.ring.map(([, z]) => z);
  const apronSpan = apronZ && [Math.min(...apronZ), Math.max(...apronZ)];
  const boxes = [...(approach?.boxes ?? []), clearance?.box].filter(Boolean);
  const streetPatches = frontage ? [frontage.box] : [];
  world.add(terrainMesh(data.elevation, mats.terrain, { surface: terrainAt, boxes, streetPatches }));
  assembleRoads(world, data.mobility, roadAt, mats, { approach, clearance, frontage, edgeTerrain, surfaces: data.street.roadSurfaces });
  for (const link of approach?.links ?? []) world.add(approachMesh(link, mats.street));
  if (approach) assembleApproachEdges(world, approach.links, mats.bridge);
  const surroundingBuildings = new THREE.Group();
  world.add(surroundingBuildings);
  assembleBuildings(surroundingBuildings, data.structures.buildings, mats, replaced);
  assembleFoundations(surroundingBuildings, data.structures.buildings, terrainAt, mats.bridge, replaced);
  const shops = assembleBuildingDetails(surroundingBuildings, data, terrainAt, replaced, compact);
  assembleParking(world, data, terrainAt, mats.laneWhite, compact);
  if (hospital) {
    const exterior = hospitalMaterials(mats.street);
    resources.useMaterials(Object.values(exterior));
    hospitalMeshes(surroundingBuildings, hospital, exterior);
  }
  const towerBlock = new THREE.Group();
  const towerExterior = gaTower ? gaTowerMaterials(mats.street) : undefined;
  if (gaTower) {
    resources.useMaterials(Object.values(towerExterior));
    gaTowerMeshes(towerBlock, gaTower, towerExterior);
    world.add(towerBlock);
  }
  const terminalBlock = new THREE.Group();
  const exterior = terminal ? terminalMaterials({ concrete: mats.street.map }) : undefined;
  if (terminal) {
    resources.useMaterials(Object.values(exterior));
    terminalMeshes(terminalBlock, terminal, exterior, apronSpan);
    world.add(terminalBlock);
  }
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, approach);
  assembleBridgeSupports(world, data, terrainAt, [
    ...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath),
  ], mats, approach);
  const trees = data.vegetation.trees.map(tree => {
    if (streetPaving.some(surface => containsPoint(surface, tree.point))) {
      return { ...tree, baseY: roadAt(...tree.point) + sidewalkLift };
    }
    return frontage?.treeAt(tree) ?? tree;
  });
  const leaves = assembleVegetation(world, trees, compact);
  const around = groundAround(data.elevation, terrainAt);
  assembleWoodland(world, data, around, compact);
  assembleSurroundings(scene, data, around, mats, { compact, anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const fixtures = assembleStreetObjects(world, data, roadAt, mats);
  const traffic = makeTraffic(world, data, roadHeight(data, roadAt), compact);
  const birds = makeBirds(world, data.surface.water, data.elevation.waterY, compact);
  const cover = makeGroundCover(data, terrainAt, compact);
  world.add(cover.mesh);
  assembleShoreDetails(world, shoreDetails(data), terrainAt);
  assembleBankJoin(world, data, terrainAt, mats.wetBank);

  const detailRange = makeDetailRange(world, compact);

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
  const reflections = [];
  if (terminal) {
    const { west } = terminal.sides;
    reflections.push(streetReflection(renderer, [surroundingBuildings, towerBlock], sky.mesh, {
      point: west.at(west.length * .62, terminal.floor + 10, .8),
      groundY: terminal.floor - .6,
      glazing: [exterior.glass],
    }, compact));
  }
  if (gaTower) {
    const { east } = gaTower.sides;
    reflections.push(streetReflection(renderer, [surroundingBuildings, terminalBlock], sky.mesh, {
      point: east.at(east.length * .52, gaTower.floor + 12, .8),
      groundY: gaTower.floor - .4,
      glazing: [towerExterior.glass, towerExterior.reflectiveGlass],
    }, compact));
  }
  lifetime.defer(() => reflections.forEach(probe => probe.dispose()));
  const shines = makeObjectReflections(data, compact, renderer.getPixelRatio(), replaced);
  scene.add(shines.mesh);
  const lighting = mappedLighting(scene, renderer, data.manifest.bounds, compact);
  lifetime.defer(() => lighting.dispose());

  function light(dusk) {
    const profile = regionLight(dusk);
    lighting.apply(dusk, mats, water, sky);
    if (exterior) exterior.shop.emissiveIntensity = dusk ? .4 : 0;
    fixtures.light(dusk);
    shops(dusk);
    traffic.light(dusk);
    for (const probe of reflections) probe.light(profile, dusk);
    shines.light(profile);
    shore.light(dusk);
  }
  light(false);

  return {
    scene,
    roadAt,
    // The three modelled buildings are taller than the height their record carries.
    tops: new Map([
      terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof],
    ].filter(Boolean)),
    streetViews: { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views },
    compile(camera) {
      sky.follow(camera);
      lighting.follow(camera);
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
      const reflectionUpdated = updateStreetReflections(reflections, camera);
      water.tick(reduced ? 0 : seconds, camera.zoom);
      if (!reduced) shore.tick(seconds);
      traffic.update(reduced ? 0 : seconds);
      birds(reduced ? 0 : seconds);
      shines.tick(reduced ? 0 : seconds, camera);
      if (leaves) leaves.visible = camera.isPerspectiveCamera;
      cover.update(camera);
      detailRange.update(camera);
      sky.follow(camera);
      lighting.follow(camera);
      return reflectionUpdated;
    },
    light,
  };
}
