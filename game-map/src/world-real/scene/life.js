// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 다니는 차와 사람, 새와 풀. 구역이 보인 뒤 첫 장면들에서 짓는다.
import { makeBirds } from '../birds.js';
import { makeGroundCover } from '../ground-cover.js';
import { pocketFloors } from '../pocket-parks.js';
import { roadHeight } from '../../mapped/road-height.js';
import { trafficSteps } from '../traffic.js';
import { makeWalkers } from '../walkers.js';

export function sceneLife({ data, local, pockets, land: { roadAt, terrainAt } }) {
  let sight = [], glow = 0;
  let traffic = { light() {}, keepClear() {}, update() {} }, walkers = () => {}, birds = () => {}, cover = { update() {} };
  const tasks = [function* (group) {
    traffic = yield* trafficSteps(group, local, roadHeight(local, roadAt));
    traffic.light(glow);
    traffic.keepClear(...sight);
  }, group => { walkers = makeWalkers(group, local, roadAt); }, group => {
    birds = makeBirds(group, data);
    cover = makeGroundCover(data, terrainAt, pocketFloors(pockets));
    group.add(cover.mesh);
  }];
  return {
    tasks,
    light(value) { glow = value; traffic.light(value); },
    keepClear(eye, target) {
      sight = [eye, target];
      traffic.keepClear(eye, target);
    },
    update(seconds, camera) {
      traffic.update(seconds);
      walkers(seconds, camera);
      birds(seconds);
    },
    grass(camera) { cover.update(camera); },
  };
}
