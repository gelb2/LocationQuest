import * as THREE from 'three';
import { indoors, regionLight } from '../lighting.js';
import { areaIndex } from '../mapped/area-index.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { bridgeGrade } from '../mapped/bridge-grade.js';
import { assembleBankJoin, bankJoinSteps } from './bank-join.js';
import { assembleBridgeSupports, supportSteps } from './bridge-supports.js';
import { assembleBridges, bridgeSteps } from './bridges.js';
import { drivingLines } from '../mapped/bridge-details.js';
import { assembleBuildingDetails, buildingDetailSteps } from './building-details.js';
import { assembleGroundFloors, groundFloorSteps } from './ground-floor.js';
import { facadePropSteps, makeFacadeProps, streetIndex } from './facade-props.js';
import { drain } from './steps.js';
import { assembleBuildings, assembleFoundations, buildingSteps, foundationSteps } from './buildings.js';
import { deckClearance } from './deck-clearance.js';
import { assembleRoads } from './roads.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { makeGroundCover } from './ground-cover.js';
import { assembleParking, parkingSteps } from './parked-cars.js';
import { terrainMesh, terrainSteps } from './terrain-mesh.js';
import { makeFilm } from './film.js';
import { mappedLighting } from './lighting.js';
import { mappedMaterials } from './materials.js';
import { closePlanWorker } from './plan-textures.js';
import { makeObjectReflections } from './object-reflections.js';
import { keepOnGpuOnly, sceneResources } from '../webgl-resources.js';
import { makeDetailRange, skywardLayer } from './detail-range.js';
import { opensWithRegion } from '../mapped/region-box.js';
import { limitReach, reachAround } from './draw-reach.js';
import { assembleBusStops, bandOf, stopSubjects } from './bus-stops.js';
import { assembleCivicFronts, civicPlans, civicPrints, civicSubjects, facedBy, inForecourt } from './civic.js';
import { assembleCrossings, crossingPrints, besideBridge, crossingSubjects, ownRail } from './crossings.js';
import { assembleGrounds, groundsPlans, groundsPrints, groundsSubjects, onGrounds } from './grounds.js';
import { assemblePocketParks, inPocket, pocketFloors, pocketPlans, pocketPrints, pocketSubjects, shadeTrees } from './pocket-parks.js';
import { partsMaterial } from './parts.js';
import { clearGlass } from './scenery.js';
import { PrintSheet, calm } from './print-sheet.js';
import { stopPrints, tactilePrints } from './stop-prints.js';
import { assembleFixtures, fixtureSteps } from './street-fixtures.js';
import { assembleStreetObjects, streetObjectSteps } from './street-objects.js';
import { inStop, stopSites } from '../mapped/stop-sites.js';
import { woodland } from '../mapped/woodland.js';
import { makeBirds } from './birds.js';
import { assembleGreenhouses } from './greenhouses.js';
import { roadHeight } from './road-height.js';
import { trafficSteps } from './traffic.js';
import { makeWalkers } from './walkers.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { crownIndex, makeTrees, treeRows } from './vegetation.js';
import { makeMappedWater, mappedWaterSteps } from './water.js';
import { terminalPlan } from './street-buildings/terminal-plan.js';
import { terminalGrade } from './street-buildings/terminal-grade.js';
import { terminalMaterials } from './street-buildings/terminal-materials.js';
import { terminalMeshes } from './street-buildings/terminal-mesh.js';
import { streetReflection, updateStreetReflections } from './street-buildings/street-reflection.js';
import { hospitalPlan, hospitalMaterials, hospitalMeshes } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan, gaTowerMeshes } from './street-buildings/ga-tower.js';
import { gaTowerMaterials } from './street-buildings/ga-tower-materials.js';

/** The roads, footways, car parks and buildings within reach of fixtures around the region. Shop fronts and roof details stop there too. */
function nearRegion(data) {
  const { focus } = data.manifest;
  if (!focus) return data;
  const [west, north, east, south] = focus, within = more => ({ point: [x, z] }) => x > west - more && x < east + more && z > north - more && z < south + more;
  const inside = within(fixtureReach);
  return { ...data, mobility: { ...data.mobility, roads: data.mobility.roads.filter(inside) }, structures: { ...data.structures, buildings: data.structures.buildings.filter(within(fixtureReach + 60)) },
    street: { ...data.street, roadSurfaces: data.street.roadSurfaces.filter(inside), parkingLots: data.street.parkingLots.filter(inside) } };
}
// The street fixtures of a region reach this far beyond it. NEAR in tools/geography/collect_region.py
const fixtureReach = 330;

export async function buildScene(renderer, data, { reflection, ground, lifetime, signal, time }) {
  const scene = new THREE.Scene();
  const resources = sceneResources(scene);
  lifetime.defer(() => resources.release());
  const mats = await mappedMaterials(renderer, data);
  resources.useMaterials(Object.values(mats).filter(value => value.isMaterial || Array.isArray(value)));
  signal?.throwIfAborted();

  const world = new THREE.Group();
  scene.add(world);
  // Parked and moving cars and people only show near a camera, and the camera stays over the region.
  const local = nearRegion(data);
  const terminal = terminalPlan(data.structures.buildings);
  const hospital = hospitalPlan(data.structures.buildings);
  const gaTower = gaTowerPlan(data.structures.buildings);
  const replaced = new Set([terminal, hospital, gaTower].filter(Boolean).map(plan => plan.item.id));
  for (const { id, roof, role } of data.structures.buildings) if (roof === 'hanok' || role === 'greenhouse') replaced.add(id);
  const frontage = terminal ? terminalGrade(terminal, ground) : undefined;
  const base = frontage?.surface ?? ground;
  const grade = bridgeGrade(data), roadAt = grade.over(base);
  const travelAt = roadHeight(data, roadAt);
  // Paths pass under the main bridge.
  const deck = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  const clearance = deck ? deckClearance(deck, data.surface.water, base) : undefined;
  const terrainAt = grade.over(clearance?.surface ?? base);
  const apron = data.mobility.roads.find(road => road.role === 'terminal_paving');
  const apronZ = apron?.ring.map(([, z]) => z);
  const apronSpan = apronZ && [Math.min(...apronZ), Math.max(...apronZ)];
  const opens = opensWithRegion(data), approach = { surface: terrainAt, boxes: grade.boxes, streetPatches: frontage ? [frontage.box] : [] };
  world.add(terrainMesh(data.elevation, mats.terrain, approach, undefined, opens));
  assembleRoads(world, data, roadAt, mats);
  const fronts = civicPlans(data, roadAt), faced = facedBy(fronts);
  const surroundingBuildings = new THREE.Group();
  world.add(surroundingBuildings);
  // The region is built before the first picture. Its surroundings arrive after it and are built a few milliseconds of each frame at a time.
  const later = [], shopLights = [], ringParts = [];
  let building;
  let sight = [];
  assembleBuildings(surroundingBuildings, data.structures.buildings, mats, replaced);
  assembleFoundations(surroundingBuildings, data.structures.buildings, terrainAt, mats.bridge, replaced);
  assembleBuildingDetails(surroundingBuildings, local, replaced, faced, false);
  shopLights.push(assembleGroundFloors(surroundingBuildings, local, terrainAt, replaced, faced));
  // Condensers, hoods, guards and window surrounds, drawn around a close camera.
  const props = makeFacadeProps();
  scene.add(props.group);
  lifetime.defer(props.dispose);
  props.add('region', [0, 0], drain(facadePropSteps(local.structures.buildings, replaced, faced, { ground: terrainAt, built: areaIndex(data.structures.buildings), street: streetIndex(local) })));
  const shops = glow => shopLights.forEach(light => light(glow));
  // Only one region has an old town.
  const oldTown = data.structures.buildings.some(({ roof }) => roof === 'hanok') && await import('./hanok.js');
  // Only one has a split rock and a station.
  const gonjiam = fronts.some(({ kind }) => kind === '역') && await import('./gonjiam.js');
  signal?.throwIfAborted();
  const rocks = gonjiam ? gonjiam.rockPlans(data, terrainAt) : [], stations = fronts.filter(({ kind }) => kind === '역');
  const halls = oldTown ? oldTown.hanokPlans(data, terrainAt) : [];
  if (oldTown) oldTown.assembleOldTown(surroundingBuildings, data, terrainAt, mats, new Set(halls.map(plan => plan.id)), oldTown.inGate(halls));
  assembleGreenhouses(surroundingBuildings, data.structures.buildings);
  assembleParking(world, local, terrainAt, mats.laneWhite, inForecourt(fronts));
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
  const exterior = terminal ? terminalMaterials({ concrete: mats.street.map, detail: mats.detail }) : undefined;
  if (terminal) {
    resources.useMaterials(Object.values(exterior));
    terminalMeshes(terminalBlock, terminal, exterior, apronSpan);
    world.add(terminalBlock);
  }
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads));
  assembleBridgeSupports(world, data, terrainAt, [
    ...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath),
  ], mats);
  const trees = data.vegetation.trees.map(tree => frontage?.treeAt(tree) ?? tree);
  const around = terrainAt;
  const grounds = groundsPlans(data, terrainAt), overGrown = onGrounds(grounds), pockets = pocketPlans(data), inParks = inPocket(pockets), atRock = gonjiam ? gonjiam.aroundRock(rocks) : () => false;
  const rows = treeRows(trees, woodland(data), around).filter(row => !overGrown(row) && !inParks(row) && !atRock(row));
  for (const row of treeRows([], shadeTrees(data, pockets), around)) rows.push({ ...row, height: row.height * .62, spread: row.spread * .72 });
  const planting = makeTrees(world, renderer, rows);
  lifetime.defer(planting.dispose);
  const stops = stopSites(data), atStop = inStop(stops), atDoor = inForecourt(fronts), atBridge = besideBridge(data), taken = point => atStop(point) || atDoor(point) || atBridge(point) || inParks({ x: point[0], z: point[1] }) || atRock({ x: point[0], z: point[1] });
  const fixtures = assembleStreetObjects(world, data, roadAt, mats, stops, taken);
  const sheet = new PrintSheet(), shared = { tactile: tactilePrints(sheet), pictures: stopPrints(sheet, stops, bandOf), signs: civicPrints(sheet, fronts), boards: oldTown && oldTown.hanokPrints(sheet, halls), places: groundsPrints(sheet, grounds), bridges: crossingPrints(sheet, data), pockets: pocketPrints(sheet, pockets), gonjiam: gonjiam && gonjiam.gonjiamPrints(sheet) };
  const prints = sheet.material();
  // What carries no light of its own uses the same picture.
  const near = { ...shared, sheet, prints, unlit: calm(prints.clone()), cut: Object.assign(calm(prints.clone()), { name: 'Wall letters', alphaTest: .5 }), clear: clearGlass(), solid: partsMaterial('Bus stops', mats.detail, [1.8, 2.44, -1.28]) };
  assembleBusStops(world, stops, roadAt, near);
  assembleCivicFronts(world, fronts, roadAt, { ...near, time });
  if (oldTown) oldTown.assembleHanok(world, halls, terrainAt, near);
  assembleGrounds(world, grounds, terrainAt, near);
  if (gonjiam) gonjiam.assembleGonjiam(world, rocks, stations, terrainAt, near);
  assemblePocketParks(world, pockets, terrainAt, near);
  assembleCrossings(world, data, near);
  assembleFixtures(world, data, roadAt, taken);
  // Moving cars, people, birds and grass blades come in the first frames after the region shows.
  let traffic = { light() {}, keepClear() {}, update() {} }, walkers = () => {}, birds = () => {}, cover = { update() {} };
  later.push(function* (group) {
    traffic = yield* trafficSteps(group, local, roadHeight(local, roadAt));
    traffic.light(lastProfile?.glow ?? 0);
    traffic.keepClear(...sight);
  }, group => { walkers = makeWalkers(group, local, roadAt); }, group => {
    birds = makeBirds(group, data);
    cover = makeGroundCover(data, terrainAt, pocketFloors(pockets));
    group.add(cover.mesh);
  });
  // Nothing grows on a street that a bridge carries over the bank.
  assembleShoreDetails(world, shoreDetails(data).filter(({ x, z }) => terrainAt(x, z) - ground(x, z) < .3 && !atBridge([x, z])), terrainAt);
  assembleBankJoin(world, data, terrainAt, mats.wetBank, mats.gardenWall);

  const detailRange = makeDetailRange(world);
  // The river's mirror leaves out what faces only the sky.
  const skyward = new Set([...mats.roofs, ...mats.roofTiles, mats.laneWhite, mats.laneYellow, mats.deck]);
  const faceSky = root => root.traverse(mesh => { if (mesh.isMesh && skyward.has(mesh.material)) mesh.layers.set(skywardLayer); });
  faceSky(world);
  keepOnGpuOnly(world);
  // Cars, people and birds move inside their own instances. No object of the world moves as a whole.
  world.updateMatrixWorld(true);
  world.updateMatrixWorld = () => {};

  const water = makeMappedWater(data, {
    reflection, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail,
  });
  lifetime.defer(() => water.dispose());
  for (const mesh of water.meshes) {
    if (mesh.isReflector) resources.externalMaterial(mesh.material);
    resources.useTextures([mesh.material.uniforms.detailNormals.value]);
    scene.add(mesh);
  }

  const shore = makeShoreHighlights(data);
  scene.add(shore.mesh);
  const sky = riverSky();
  scene.add(sky.mesh);
  const reach = limitReach(scene);
  const reflections = [];
  if (terminal) {
    const { west } = terminal.sides;
    reflections.push(streetReflection(renderer, [surroundingBuildings, towerBlock], sky.mesh, {
      point: west.at(west.length * .62, terminal.floor + 10, .8),
      groundY: terminal.floor - .6,
      glazing: [exterior.glass],
    }));
  }
  if (gaTower) {
    const { east } = gaTower.sides;
    reflections.push(streetReflection(renderer, [surroundingBuildings, terminalBlock], sky.mesh, {
      point: east.at(east.length * .52, gaTower.floor + 12, .8),
      groundY: gaTower.floor - .4,
      glazing: [towerExterior.glass, towerExterior.reflectiveGlass],
    }));
  }
  lifetime.defer(() => reflections.forEach(probe => probe.dispose()));
  const shines = makeObjectReflections(data, renderer.getPixelRatio(), replaced);
  scene.add(shines.mesh);
  const shown = data.manifest.focus ?? data.manifest.bounds;
  const lighting = mappedLighting(scene, renderer, shown, ground);
  lifetime.defer(() => lighting.dispose());

  const film = makeFilm(renderer, { sun: lighting.sun, detail: mats.detail, river: mats.controls.texture, riverArea: mats.controls.area });
  lifetime.defer(film.dispose);

  let lastProfile, probed;
  const ringLight = [];
  function light(time, profile, floor) {
    const { glow } = profile;
    lastProfile = profile;
    for (const set of ringLight) set(profile);
    lighting.apply(time, profile, mats, water, sky);
    film.light(profile, floor, data.elevation.waterY);
    if (exterior) exterior.shop.emissiveIntensity = glow * .4;
    fixtures.light(glow);
    // A stop that no sun reaches keeps its light on.
    const lit = indoors(profile);
    near.prints.emissiveIntensity = lit * .75;
    near.solid.userData.dusk.value = lit;
    shops(glow);
    traffic.light(glow);
    // The pictures of the street in the glass are taken again for another sky, not for every minute of the clock.
    const skyKey = profile.key ?? profile;
    if (skyKey !== probed) for (const probe of reflections) probe.light(profile, profile.lamps);
    probed = skyKey;
    shines.light(profile);
    shore.light(glow);
  }
  light(time, regionLight(time, { above: true }), ground(0, 0));
  lifetime.defer(closePlanWorker);
  await mats.ready;
  signal?.throwIfAborted();

  return {
    scene,
    film,
    roadAt, travelAt,
    leafAt: crownIndex(rows),
    posts: [...data.street.lamps, ...data.street.signals.filter(row => !row.role || row.role === 'utility_pole' || !taken(row.point))].map(item => item.point).concat(stops.map(stop => stop.point)),
    subjects: [...stopSubjects(stops), ...civicSubjects(fronts), ...(oldTown ? oldTown.hanokSubjects(halls) : []), ...groundsSubjects(grounds), ...pocketSubjects(pockets), ...crossingSubjects(data), ...(gonjiam ? gonjiam.gonjiamSubjects(rocks, stations) : [])],
    /** Nothing that stands or drives in a street comes between an eye and what it looks at. */
    keepClear(eye, target) {
      sight = [eye, target];
      traffic.keepClear(eye, target);
      detailRange.keepClear(eye, target);
      planting.keepClear(eye && eye.distanceTo(target));
      for (const part of ringParts) part.keepClear?.(eye && eye.distanceTo(target));
    },
    wet: areaIndex(data.surface.water),
    walls: data.street.fences.filter(row => row.role === 'city_wall').map(row => row.path),
    // The three modelled buildings are taller than the height their record carries.
    tops: new Map([
      terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof],
    ].filter(Boolean)),
    streetViews: { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views },
    /** Prepares every shader before the first picture. The browser compiles them side by side where it can. */
    async compile(camera) {
      sky.follow(camera);
      lighting.follow(camera);
      shines.mesh.visible = true;
      try {
        await renderer.compileAsync(scene, camera);
      } finally {
        shines.mesh.visible = false;
      }
    },
    update(seconds, camera, reduced, target, casting) {
      const end = reachAround(data.manifest.bounds, target);
      reach.aim(target, end);
      film.reach(end);
      const reflectionUpdated = updateStreetReflections(reflections, camera);
      water.tick(reduced ? 0 : seconds, camera.zoom);
      for (const part of ringParts) part.update?.(seconds, camera, reduced);
      if (!reduced) shore.tick(seconds);
      traffic.update(reduced ? 0 : seconds);
      walkers(reduced ? 0 : seconds, camera);
      birds(reduced ? 0 : seconds);
      shines.tick(reduced ? 0 : seconds, camera);
      planting.update(camera, reduced ? 0 : seconds);
      cover.update(camera);
      detailRange.update(camera, target);
      props.update(camera);
      sky.follow(camera);
      lighting.follow(camera, casting);
      return reflectionUpdated;
    },
    light,
    /** Draws what has to be ready before the picture: the river mirror. */
    beforePicture(camera) { water.reflect(renderer, scene, camera); },
    /** Queues the surroundings fetched after the region opened. `merged` is the region with them. */
    addRing(ring, merged) {
      // The coarse ground plan and the woodland are worked out in the worker meanwhile.
      let woods = false;
      mats.widen(merged, ring).catch(console.error).finally(() => { woods = true; });
      const own = { ...merged, surface: { ...merged.surface, ...ring.surface }, mobility: { ...merged.mobility, ...ring.mobility }, structures: ring.structures, vegetation: ring.vegetation, street: { ...merged.street, ...ring.street } };
      const near = nearRegion(own), nearStreet = { ...near, street: ring.street };
      // What can be seen from far comes first; fixtures, shop fronts and roof details, which only show near a camera, come last.
      later.push(
        function* (group) { group.add(yield* terrainSteps(data.elevation, mats.terrain, approach, undefined, (x, z) => !opens(x, z))); },
        function* (group) {
          yield* buildingSteps(group, ring.structures.buildings, mats, replaced);
          yield* foundationSteps(group, ring.structures.buildings, terrainAt, mats.bridge, replaced);
          assembleGreenhouses(group, ring.structures.buildings);
        },
        function* (group) {
          yield* bridgeSteps(group, ring.mobility.bridges, merged.surface.water, mats, data.elevation.waterY, ownRail(own), drivingLines(ring.mobility.roads));
          yield* supportSteps(group, own, terrainAt, [...ring.mobility.bikePaths, ...ring.mobility.roads.filter(roadIsFootpath)], mats);
        },
        function* (group) {
          if (!ring.surface.water.length) return;
          // Water around the region follows its own land, so it mirrors only the sky.
          const more = yield* mappedWaterSteps(own, { reflection: false, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail });
          group.add(...more.meshes);
          ringParts.push({ update: (seconds, camera, reduced) => more.tick(reduced ? 0 : seconds, camera.zoom) });
          more.light(lastProfile);
          ringLight.push(more.light);
          yield;
          yield* bankJoinSteps(group, own, terrainAt, mats.wetBank, mats.gardenWall);
          const shore = shoreDetails(own);
          yield;
          assembleShoreDetails(group, shore, terrainAt);
        },
        function* (group) {
          while (!woods) yield;
          const rows = treeRows(ring.vegetation.trees, woodland(merged), terrainAt);
          yield;
          const more = makeTrees(group, renderer, rows, planting.kit);
          lifetime.defer(more.dispose);
          ringParts.push({ update: (seconds, camera, reduced) => more.update(camera, reduced ? 0 : seconds), keepClear: more.keepClear });
        },
        group => buildingDetailSteps(group, near, replaced, faced),
        function* (group) { shopLights.push(yield* groundFloorSteps(group, near, terrainAt, replaced, faced)); },
        function* () { props.add('ring', [0, 0], yield* facadePropSteps(near.structures.buildings, replaced, faced, { ground: terrainAt, built: areaIndex(own.structures.buildings), street: streetIndex(near) })); },
        function* (group) {
          const more = yield* streetObjectSteps(group, nearStreet, roadAt, mats, [], () => false);
          more.light(lastProfile.glow);
          ringLight.push(profile => more.light(profile.glow));
        },
        group => fixtureSteps(group, nearStreet, roadAt, () => false),
        group => parkingSteps(group, near, terrainAt, mats.laneWhite, () => false),
      );
    },
    /** Builds the surroundings a step at a time until `until` (a time of performance.now()); at least one step if `surely`.
     * Returns whether more are waiting. */
    grow(until = Infinity, surely = false) {
      if (!surely && performance.now() >= until) return later.length > 0 || Boolean(building);
      do {
        if (!building) {
          const task = later.shift();
          if (!task) return false;
          const group = new THREE.Group();
          // The part is built, then its small pieces are cut into squares, before it joins the world.
          building = { group, steps: (function* () {
            const steps = task(group);
            if (typeof steps?.next === 'function') yield* steps;
            yield* detailRange.addSteps(group);
          })() };
        }
        if (!building.steps.next().done) continue;
        const { group } = building;
        building = undefined;
        if (group.children.length) {
          faceSky(group);
          world.add(group);
          reach.add(group);
          keepOnGpuOnly(world);
          group.updateMatrixWorld(true);
          shops(lastProfile.glow);
          renderer.shadowMap.needsUpdate = true;
        }
      } while (performance.now() < until);
      return later.length > 0 || Boolean(building);
    },
    lower(step, on) {
      if (step === 'reflection') water.lower(on);
      else if (step === 'shadow') lighting.lower(on);
      else film.lower(step, on);
    },
  };
}
