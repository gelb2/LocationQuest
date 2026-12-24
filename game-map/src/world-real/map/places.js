// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import { modelPoint, shotsIn } from '../../mapped/shots.js';
import { areaIndex } from '../../mapped/area-index.js';
import { arrivalSubjects, frameShot, nearShot } from '../director.js';

/** 고른 장소와, 그 장소를 가까이서 볼 구도를 정한다. `now()`는 지금 비추는 시각이다. */
export function placeShots({ data, tiles, world, ground, narrow, now }) {
  const shots = shotsIn(data.manifest);
  // The registry pin and the model may lie on opposite sides of a tile edge.
  // Open and query the tile owning the named model, keeping the pin in place.
  const modelAt = place => tiles && modelPoint(world.frame, place);
  const buildingAt = tiles ? undefined : areaIndex(data.structures.buildings);
  let active, close;
  const space = {
    ground, surface: world.roadAt, wet: world.wet, leafAt: world.leafAt,
    // Tiles bring their posts and walls as they arrive.
    get posts() { return world.posts; }, get walls() { return world.walls; },
    topAt: tiles ? world.topAt : (x, z) => {
      const building = buildingAt(x, z);
      return building ? world.tops.get(building.id) ?? building.baseY + building.heightM : -Infinity;
    },
  };
  /** The stage seen from a tile, in its own metres. */
  const shifted = ([ox, oz]) => ({
    ground: (x, z) => ground(x + ox, z + oz), surface: (x, z) => world.roadAt(x + ox, z + oz), wet: (x, z) => world.wet(x + ox, z + oz),
    leafAt: (x, z) => world.leafAt(x + ox, z + oz), topAt: (x, z) => world.topAt(x + ox, z + oz),
    posts: world.posts.map(([x, z]) => [x - ox, z - oz]), walls: world.walls.map(path => path.map(([x, z]) => [x - ox, z - oz])),
  });
  return {
    space, modelAt,
    get active() { return active; },
    /** 지금 가까이서 보는 구도. */
    get close() { return close; },
    choose(id) { active = id; close = undefined; },
    /** 가까이 보려고 숨긴 나무·차·소품을 다시 보인다. 숨긴 것이 없으면 조각을 훑지 않는다. */
    leave(target) {
      if (!close) return;
      close = undefined;
      world.keepClear(undefined, target);
    },
    shot(place) {
      // On a map of tiles the subjects and their shots are worked out in the metres of the tile that holds the place.
      const focus = data.places.landmarks.find(item => item.id === active && item.point);
      const [px, pz] = modelAt(focus) ?? [place.x, place.z];
      const { subjects, offset: [ox, oz] } = tiles ? world.subjectsAt(px, pz) : { subjects: world.subjects, offset: [0, 0] };
      const stage = tiles ? shifted([ox, oz]) : space, x = px - ox, y = place.y, z = pz - oz;
      const here = shots.filter(({ point }) => Math.hypot(point[0] - place.x, point[1] - place.z) < 1);
      const near = arrivalSubjects(subjects, [x, z], here, focus);
      const found = near.map(item => nearShot(stage, item, { narrow, time: now() })).filter(Boolean).sort((a, b) => b.score - a.score)[0];
      const shot = found && { ...found, zoom: near[0].zoom, eye: [found.eye[0] + ox, found.eye[1], found.eye[2] + oz], target: [found.target[0] + ox, found.target[1], found.target[2] + oz], subject: { kind: near[0].kind, name: near[0].name, number: near[0].number } };
      close = shot;
      return shot ?? { eye: frameShot(space, [place.x, y, place.z], { narrow }), target: [place.x, y, place.z] };
    },
  };
}
