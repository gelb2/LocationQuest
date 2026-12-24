// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { makeBeacon } from '../beacon.js';
import { makeMarkers } from '../markers.js';
import { makeRouteLine } from '../route-line.js';

/** 지도 위의 표시: 걷는 길, 고른 장소의 표지, 장소의 핀. `heights`는 장소의 높이(place-heights.js)다. */
export function mapMarks({ stage, world, canvas, select, lifetime, heights, places, cameras, gate }, landmarks) {
  const route = makeRouteLine(world.scene, world.travelAt);
  lifetime.defer(route.dispose);
  const beacon = makeBeacon(world.scene, world.roadAt);
  lifetime.defer(beacon.dispose);
  let pins = makeMarkers(stage, landmarks, select, canvas);
  lifetime.defer(() => pins.dispose());
  /** 고른 장소의 조각이 늦게 섰다. 표지를 새 땅에 놓고, 아직 그 자리를 위에서 보고 있으면 화면 가운데로 다시 맞춘다. */
  function raised(place, rise) {
    gate.mark();
    if (place.id !== places.active || place.live) return;
    beacon.show(place.point);
    const { camera, target } = cameras;
    if (Math.abs(rise) > 3 && !camera.isPerspectiveCamera && target.x === place.point[0] && target.z === place.point[1]) cameras.focus(place);
  }
  return {
    route, beacon,
    /** 그사이 조각이 선 장소의 높이를 바로잡는다. */
    settle() { heights?.settle(raised); },
    /** 비행에서는 길과 표지를 땅에 그리지 않는다. */
    rest() { beacon.draw(true); route.draw(false); },
    get pins() { return pins; },
    clearPins() { pins.dispose(); },
    setPins(next) { heights?.set(next); pins = makeMarkers(stage, next, select, canvas); },
  };
}
