import * as THREE from 'three';
import { regionLight } from '../lighting.js';
import { areaIndex } from '../mapped/area-index.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { bridgeGrade } from '../mapped/bridge-grade.js';
import { assembleBankJoin } from './bank-join.js';
import { assembleBridgeSupports } from './bridge-supports.js';
import { assembleBridges } from './bridges.js';
import { assembleBuildingDetails } from './building-details.js';
import { assembleGroundFloors } from './ground-floor.js';
import { assembleBuildings, assembleFoundations } from './buildings.js';
import { deckClearance } from './deck-clearance.js';
import { assembleRoads } from './roads.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { makeGroundCover } from './ground-cover.js';
import { assembleParking } from './parked-cars.js';
import { terrainMesh } from './terrain-mesh.js';
import { makeFilm } from './film.js';
import { mappedLighting } from './lighting.js';
import { mappedMaterials } from './materials.js';
import { makeObjectReflections } from './object-reflections.js';
import { sceneResources } from '../webgl-resources.js';
import { makeDetailRange } from './detail-range.js';
import { assembleBusStops, bandOf, stopSubjects } from './bus-stops.js';
import { assembleCivicFronts, civicPlans, civicPrints, civicSubjects, facedBy, inForecourt } from './civic.js';
import { assembleCrossings, crossingPrints, besideBridge, crossingSubjects, ownRail } from './crossings.js';
import { assembleGrounds, groundsPlans, groundsPrints, groundsSubjects, onGrounds } from './grounds.js';
import { assemblePocketParks, inPocket, pocketFloors, pocketPlans, pocketPrints, pocketSubjects, shadeTrees } from './pocket-parks.js';
import { partsMaterial } from './parts.js';
import { clearGlass } from './scenery.js';
import { PrintSheet, calm } from './print-sheet.js';
import { stopPrints, tactilePrints } from './stop-prints.js';
import { assembleFixtures } from './street-fixtures.js';
import { assembleStreetObjects } from './street-objects.js';
import { inStop, stopSites } from '../mapped/stop-sites.js';
import { woodland } from '../mapped/woodland.js';
import { makeBirds } from './birds.js';
import { assembleGreenhouses } from './greenhouses.js';
import { roadHeight } from './road-height.js';
import { makeTraffic } from './traffic.js';
import { makeWalkers } from './walkers.js';
import { assembleSurroundings } from './surroundings.js';
import { groundAround } from '../mapped/surroundings.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { crownIndex, makeTrees, treeRows } from './vegetation.js';
import { makeMappedWater } from './water.js';
import { terminalPlan } from './street-buildings/terminal-plan.js';
import { terminalGrade } from './street-buildings/terminal-grade.js';
import { terminalMaterials } from './street-buildings/terminal-materials.js';
import { terminalMeshes } from './street-buildings/terminal-mesh.js';
import { streetReflection, updateStreetReflections } from './street-buildings/street-reflection.js';
import { hospitalPlan, hospitalMaterials, hospitalMeshes } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan, gaTowerMeshes } from './street-buildings/ga-tower.js';
import { gaTowerMaterials } from './street-buildings/ga-tower-materials.js';

export async function buildScene(renderer, data, { compact, reflection, ground, lifetime, signal, time }) {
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
  for (const { id, roof, role } of data.structures.buildings) if (roof === 'hanok' || role === 'greenhouse') replaced.add(id);
  const frontage = terminal ? terminalGrade(terminal, ground) : undefined;
  const base = frontage?.surface ?? ground;
  const grade = bridgeGrade(data), roadAt = grade.over(base);
  // Paths pass under the main bridge.
  const deck = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  const clearance = deck ? deckClearance(deck, data.surface.water, base) : undefined;
  const terrainAt = grade.over(clearance?.surface ?? base);
  const apron = data.mobility.roads.find(road => road.role === 'terminal_paving');
  const apronZ = apron?.ring.map(([, z]) => z);
  const apronSpan = apronZ && [Math.min(...apronZ), Math.max(...apronZ)];
  world.add(terrainMesh(data.elevation, mats.terrain, { surface: terrainAt, boxes: grade.boxes, streetPatches: frontage ? [frontage.box] : [] }));
  assembleRoads(world, data, roadAt, mats);
  const fronts = civicPlans(data, roadAt), faced = facedBy(fronts);
  const surroundingBuildings = new THREE.Group();
  world.add(surroundingBuildings);
  assembleBuildings(surroundingBuildings, data.structures.buildings, mats, replaced);
  assembleFoundations(surroundingBuildings, data.structures.buildings, terrainAt, mats.bridge, replaced);
  assembleBuildingDetails(surroundingBuildings, data, replaced, faced, compact);
  const shops = assembleGroundFloors(surroundingBuildings, data, terrainAt, replaced, faced, compact);
  // Only one region has an old town.
  const oldTown = data.structures.buildings.some(({ roof }) => roof === 'hanok') && await import('./hanok.js');
  // Only one has a split rock and a station.
  const gonjiam = fronts.some(({ kind }) => kind === '역') && await import('./gonjiam.js');
  signal?.throwIfAborted();
  const rocks = gonjiam ? gonjiam.rockPlans(data, terrainAt) : [], stations = fronts.filter(({ kind }) => kind === '역');
  const halls = oldTown ? oldTown.hanokPlans(data, terrainAt) : [];
  if (oldTown) oldTown.assembleOldTown(surroundingBuildings, data, terrainAt, mats, new Set(halls.map(plan => plan.id)), oldTown.inGate(halls));
  assembleGreenhouses(surroundingBuildings, data.structures.buildings);
  assembleParking(world, data, terrainAt, mats.laneWhite, compact, inForecourt(fronts));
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
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data));
  assembleBridgeSupports(world, data, terrainAt, [
    ...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath),
  ], mats);
  const trees = data.vegetation.trees.map(tree => frontage?.treeAt(tree) ?? tree);
  const around = groundAround(data.elevation, terrainAt);
  const grounds = groundsPlans(data, terrainAt), overGrown = onGrounds(grounds), pockets = pocketPlans(data), inParks = inPocket(pockets), atRock = gonjiam ? gonjiam.aroundRock(rocks) : () => false;
  const rows = treeRows(trees, woodland(data), around).filter(row => !overGrown(row) && !inParks(row) && !atRock(row));
  for (const row of treeRows([], shadeTrees(data, pockets), around)) rows.push({ ...row, height: row.height * .62, spread: row.spread * .72 });
  const planting = makeTrees(world, renderer, rows, compact);
  lifetime.defer(planting.dispose);
  assembleSurroundings(scene, data, around, mats, { compact, anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const stops = stopSites(data), atStop = inStop(stops), atDoor = inForecourt(fronts), atBridge = besideBridge(data), taken = point => atStop(point) || atDoor(point) || atBridge(point) || inParks({ x: point[0], z: point[1] }) || atRock({ x: point[0], z: point[1] });
  const fixtures = assembleStreetObjects(world, data, roadAt, mats, stops, taken);
  const sheet = new PrintSheet(), shared = { tactile: tactilePrints(sheet), pictures: stopPrints(sheet, stops, bandOf), signs: civicPrints(sheet, fronts), boards: oldTown && oldTown.hanokPrints(sheet, halls), places: groundsPrints(sheet, grounds), bridges: crossingPrints(sheet, data), pockets: pocketPrints(sheet, pockets), gonjiam: gonjiam && gonjiam.gonjiamPrints(sheet) };
  const prints = sheet.material(compact);
  // What carries no light of its own uses the same picture.
  const near = { ...shared, sheet, prints, unlit: calm(prints.clone()), cut: Object.assign(calm(prints.clone()), { name: 'Wall letters', alphaTest: .5 }), clear: clearGlass(), solid: partsMaterial('Bus stops', mats.detail, [1.8, 2.44, -1.28]) };
  assembleBusStops(world, stops, roadAt, near);
  assembleCivicFronts(world, fronts, roadAt, { ...near, time });
  if (oldTown) oldTown.assembleHanok(world, halls, terrainAt, near);
  assembleGrounds(world, grounds, terrainAt, near);
  if (gonjiam) gonjiam.assembleGonjiam(world, rocks, stations, terrainAt, near);
  assemblePocketParks(world, pockets, terrainAt, near);
  assembleCrossings(world, data, near);
  assembleFixtures(world, data, roadAt, compact, taken);
  const traffic = makeTraffic(world, data, roadHeight(data, roadAt), compact);
  const walkers = makeWalkers(world, data, roadAt, compact);
  const birds = makeBirds(world, data, compact);
  const cover = makeGroundCover(data, terrainAt, compact, pocketFloors(pockets));
  world.add(cover.mesh);
  // Nothing grows on a street that a bridge carries over the bank.
  assembleShoreDetails(world, shoreDetails(data).filter(({ x, z }) => terrainAt(x, z) - ground(x, z) < .3 && !atBridge([x, z])), terrainAt);
  assembleBankJoin(world, data, terrainAt, mats.wetBank, mats.gardenWall);

  const detailRange = makeDetailRange(world, compact);
  // Cars, people and birds move inside their own instances. No object of the world moves as a whole.
  world.updateMatrixWorld(true);
  world.updateMatrixWorld = () => {};

  const water = makeMappedWater(data, {
    reflection, compact, resolution: compact ? 320 : 640, bedColor: mats.riverbed, materialLayers: mats.detail,
  });
  lifetime.defer(() => water.dispose());
  for (const mesh of water.meshes) {
    if (mesh.isReflector) resources.externalMaterial(mesh.material);
    scene.add(mesh);
  }

  const shore = makeShoreHighlights(data);
  scene.add(shore.mesh);
  const sky = riverSky(compact);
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
  const lighting = mappedLighting(scene, renderer, data.manifest.bounds, compact, ground);
  lifetime.defer(() => lighting.dispose());

  const film = makeFilm(renderer, { compact, sun: lighting.sun, detail: mats.detail, river: mats.terrain.userData.extraTextures[0], bounds: data.manifest.bounds });
  lifetime.defer(film.dispose);

  function light(time, profile, floor) {
    const dusk = profile.lamps;
    lighting.apply(time, profile, mats, water, sky);
    film.light(profile, floor, data.elevation.waterY);
    if (exterior) exterior.shop.emissiveIntensity = dusk ? .4 : 0;
    fixtures.light(dusk);
    // A stop that no sun reaches keeps its light on.
    const lit = dusk ? 1 : profile.lit < .5 ? .55 : 0;
    near.prints.emissiveIntensity = lit * .75;
    near.solid.userData.dusk.value = lit;
    shops(dusk);
    traffic.light(dusk);
    for (const probe of reflections) probe.light(profile, dusk);
    shines.light(profile);
    shore.light(dusk);
  }
  light(time, regionLight(time, { above: true }), ground(0, 0));

  return {
    scene,
    film,
    roadAt,
    leafAt: crownIndex(rows),
    posts: [...data.street.lamps, ...data.street.signals.filter(row => !row.role || row.role === 'utility_pole' || !taken(row.point))].map(item => item.point).concat(stops.map(stop => stop.point)),
    subjects: [...stopSubjects(stops), ...civicSubjects(fronts), ...(oldTown ? oldTown.hanokSubjects(halls) : []), ...groundsSubjects(grounds), ...pocketSubjects(pockets), ...crossingSubjects(data), ...(gonjiam ? gonjiam.gonjiamSubjects(rocks, stations) : [])],
    /** Nothing that stands or drives in a street comes between an eye and what it looks at. */
    keepClear(eye, target) {
      traffic.keepClear(eye, target);
      detailRange.keepClear(eye, target);
      planting.keepClear(eye && eye.distanceTo(target));
    },
    wet: areaIndex(data.surface.water),
    walls: data.street.fences.filter(row => row.role === 'city_wall').map(row => row.path),
    // The three modelled buildings are taller than the height their record carries.
    tops: new Map([
      terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof],
    ].filter(Boolean)),
    streetViews: { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views },
    compile(camera) {
      sky.follow(camera);
      lighting.follow(camera);
      shines.mesh.visible = true;
      try {
        renderer.compile(scene, camera);
      } finally {
        shines.mesh.visible = false;
      }
    },
    update(seconds, camera, reduced) {
      const reflectionUpdated = updateStreetReflections(reflections, camera);
      water.tick(reduced ? 0 : seconds, camera.zoom);
      if (!reduced) shore.tick(seconds);
      traffic.update(reduced ? 0 : seconds);
      walkers(reduced ? 0 : seconds, camera);
      birds(reduced ? 0 : seconds);
      shines.tick(reduced ? 0 : seconds, camera);
      planting.update(camera, reduced ? 0 : seconds);
      cover.update(camera);
      detailRange.update(camera);
      sky.follow(camera);
      lighting.follow(camera);
      return reflectionUpdated;
    },
    light,
  };
}
