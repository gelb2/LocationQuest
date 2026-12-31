// 정본: [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md)
import * as THREE from 'three';
import { regionLight } from '../lighting.js';
import { areaIndex } from '../mapped/area-index.js';
import { drivingLines } from '../mapped/bridge-details.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { keepOnGpuOnly, sceneResources } from '../webgl-resources.js';
import { assembleBankJoin } from './bank-join.js';
import { assembleBridgeSupports } from './bridge-supports.js';
import { assembleBridges } from './bridges.js';
import { civicPlans, facedBy } from './civic.js';
import { ownRail } from './crossings.js';
import { makeDetailRange, skywardLayer } from './detail-range.js';
import { limitReach, reachAround } from './draw-reach.js';
import { makeFilm } from './film.js';
import { mappedLighting } from './lighting.js';
import { mappedMaterials } from './materials.js';
import { makeObjectReflections } from './object-reflections.js';
import { closePlanWorker } from './plan-textures.js';
import { assembleRoads } from './road-edges.js';
import { modelledBlocks } from './scene/blocks.js';
import { sceneGrowth } from './scene/growth.js';
import { sceneHomes } from './scene/homes.js';
import { sceneLand } from './scene/land.js';
import { sceneLife } from './scene/life.js';
import { nearRegion } from './scene/near-region.js';
import { sceneRing } from './scene/ring.js';
import { sceneSpans, spanSteps } from './scene/spans.js';
import { sceneStreet } from './scene/street.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { drain } from './steps.js';
import { terrainMesh } from './terrain-mesh.js';
import { crownIndex } from './vegetation.js';
import { makeMappedWater } from './water.js';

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
  const land = sceneLand(data, ground), { terrainAt, roadAt, travelAt, replaced } = land;
  world.add(terrainMesh(data.elevation, mats.terrain, land.approach, undefined, land.opens));
  assembleRoads(world, data, roadAt, mats);
  const fronts = civicPlans(data, roadAt), faced = facedBy(fronts);
  const homes = await sceneHomes({ scene, world, data, local, mats, fronts, faced, lifetime, signal, land }), { surroundingBuildings, shops, props } = homes;
  const blocks = modelledBlocks({ world, surroundingBuildings, mats, resources, land });
  assembleBridges(world, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads));
  assembleBridgeSupports(world, data, terrainAt, [
    ...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath),
  ], mats);
  const street = sceneStreet({ world, renderer, data, mats, time, fronts, lifetime, homes, land }), { planting } = street;
  // The region is built before the first picture. Its surroundings arrive after it and are built a few milliseconds of each frame at a time.
  const life = sceneLife({ data, local, pockets: street.pockets, land }), growth = sceneGrowth(function* (group) { yield* detailRange.addSteps(group); yield* spanSteps(group); }, joinWorld);
  growth.push(...life.tasks);
  // Nothing grows on a street that a bridge carries over the bank.
  assembleShoreDetails(world, shoreDetails(data).filter(({ x, z }) => terrainAt(x, z) - ground(x, z) < .3 && !street.atBridge([x, z])), terrainAt);
  assembleBankJoin(world, data, terrainAt, mats.wetBank, mats.brookWall);

  const detailRange = makeDetailRange(world);
  drain(spanSteps(world));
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
  const sky = riverSky(renderer);
  scene.add(sky.mesh);
  lifetime.defer(sky.dispose);
  const reach = limitReach(scene), spans = sceneSpans(renderer, reach.intersects, lifetime);
  spans.attach(world);
  blocks.reflect(renderer, sky.mesh, lifetime);
  const shines = makeObjectReflections(data, renderer.getPixelRatio(), replaced);
  scene.add(shines.mesh);
  const shown = data.manifest.focus ?? data.manifest.bounds;
  const lighting = mappedLighting(scene, renderer, shown, ground);
  lifetime.defer(() => lighting.dispose());

  const film = makeFilm(renderer, { sun: lighting.sun, detail: mats.detail, river: mats.controls.texture, riverArea: mats.controls.area });
  lifetime.defer(film.dispose);
  const around = sceneRing({ data, mats, renderer, lifetime, faced, growth, planting, homes, land });

  /** 나중에 지은 묶음을 장면에 붙인다. */
  function joinWorld(group) {
    faceSky(group);
    world.add(group);
    reach.add(group);
    spans.attach(group);
    keepOnGpuOnly(world);
    group.updateMatrixWorld(true);
    shops.again();
    renderer.shadowMap.needsUpdate = true;
  }
  function light(time, profile, floor) {
    const { glow } = profile;
    around.light(profile);
    lighting.apply(time, profile, mats, water, sky);
    film.light(profile, floor, data.elevation.waterY);
    blocks.lightShop(glow);
    street.light(glow, profile);
    shops.light(glow);
    life.light(glow);
    blocks.lightGlass(profile);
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
    leafAt: crownIndex(street.rows),
    posts: street.posts(),
    subjects: street.subjects(),
    /** Nothing that stands or drives in a street comes between an eye and what it looks at. */
    keepClear(eye, target) {
      const away = eye && eye.distanceTo(target);
      life.keepClear(eye, target);
      detailRange.keepClear(eye, target);
      planting.keepClear(away);
      around.keepClear(away);
    },
    wet: areaIndex(data.surface.water),
    walls: data.street.fences.filter(row => row.role === 'city_wall').map(row => row.path),
    tops: blocks.tops,
    streetViews: blocks.views,
    /** Prepares every shader before the first picture. The browser compiles them side by side where it can. */
    async compile(camera) {
      sky.follow(camera);
      lighting.follow(camera);
      shines.mesh.visible = true;
      try {
        await Promise.all([renderer.compileAsync(scene, camera), spans.compile(scene, camera)]);
      } finally {
        shines.mesh.visible = false;
      }
    },
    update(seconds, camera, reduced, target, casting) {
      const end = reachAround(data.manifest.bounds, target);
      reach.aim(target, end);
      film.reach(end);
      spans.stand(camera);
      const reflectionUpdated = blocks.update(camera);
      water.tick(reduced ? 0 : seconds, camera.zoom);
      around.update(seconds, camera, reduced);
      if (!reduced) shore.tick(seconds);
      life.update(reduced ? 0 : seconds, camera, film.picture.height);
      shines.tick(reduced ? 0 : seconds, camera);
      planting.update(camera, reduced ? 0 : seconds);
      life.grass(camera);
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
    addRing: around.add,
    grow: growth.grow,
    lower(step, on) {
      if (step === 'reflection') water.lower(on);
      else if (step === 'shadow') lighting.lower(on);
      else film.lower(step, on);
    },
  };
}
