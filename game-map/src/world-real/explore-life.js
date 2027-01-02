// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 탐색 지도에서 움직이는 것: 12·23분수 물줄기, 지상 전동차, 한강 유람선. 지도를 여는 동안 한 번 만들고, 탐색 화면을 그리는 장에만 움직인다.
import * as THREE from 'three';
import { placeRoutes } from '../mapped/moving-routes.js';
import { detailLayer } from './detail-range.js';
import { makeFerries } from './ferries.js';
import { markMoving } from './static-cache.js';
import { makeTrains } from './trains.js';
import { makeJets } from './water-jets.js';

const still = Object.freeze({ update() {}, rest() {} });

export function exploreLife({ world, tiles, lifetime }) {
  // 길은 서울의 조각 지도에만 있다.
  if (!world.frame || !('namsan' in (tiles?.index.regions ?? {}))) return still;
  const routes = placeRoutes(world.frame), group = markMoving(new THREE.Group()), stands = world.stands ?? (() => true);
  group.name = 'Explore life';
  const parts = [makeJets(group, routes.fountain, stands), makeTrains(group, routes.trains, stands), makeFerries(group, routes.boat)];
  // 물의 거울 카메라는 이 층을 끈다(water.js). 거울에 넣으면 드로우콜이 두 배가 되고 거울의 끝 밖도 그린다.
  for (const mesh of group.children) mesh.layers.set(detailLayer);
  world.scene.add(group);
  lifetime.defer(() => {
    for (const part of parts) part.dispose();
    group.removeFromParent();
  });
  return {
    /** `seconds` 는 2D 지도와 같은 화면 시계(초), `height` 는 그림의 세로 화소다. 움직임을 줄인 화면은 0초에 멈춘다. */
    update(seconds, camera, height, reduced) {
      group.visible = true;
      for (let i = 0; i < parts.length; i++) parts[i].update(reduced ? 0 : seconds, camera, height);
    },
    rest() { group.visible = false; },
  };
}
