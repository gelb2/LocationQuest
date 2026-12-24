// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { makeBeacon } from '../beacon.js';
import { makeMarkers } from '../markers.js';
import { makeRouteLine } from '../route-line.js';

/** 지도 위의 표시: 걷는 길, 고른 장소의 표지, 장소의 핀. */
export function mapMarks({ stage, world, canvas, select, lifetime }, landmarks) {
  const route = makeRouteLine(world.scene, world.travelAt);
  lifetime.defer(route.dispose);
  const beacon = makeBeacon(world.scene, world.roadAt);
  lifetime.defer(beacon.dispose);
  let pins = makeMarkers(stage, landmarks, select, canvas);
  lifetime.defer(() => pins.dispose());
  return {
    route, beacon,
    get pins() { return pins; },
    clearPins() { pins.dispose(); },
    setPins(places) { pins = makeMarkers(stage, places, select, canvas); },
  };
}
