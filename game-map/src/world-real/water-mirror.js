// 정본: [강의 거울](../../../design/RENDERING-STRATEGY-CANON.md)
// 그림을 그리기 전에 물의 거울을 그린다. 시야에 든 물이 없거나 모두 건물에 가렸으면 그리지 않는다.
import * as THREE from 'three';
import { mirrorChoice } from './mirror-choice.js';
import { riverSight } from './river-sight.js';

/** `tiles()` 는 선 조각들, `reach` 는 그 가운데가 보는 지점에서 이만큼(m) 안인 조각만 본다. `riverLevel(x, z)` 는 강의 높이다. */
export function waterMirror(gl, { mirror, tiles, reach, riverLevel }) {
  const river = riverSight(gl), stream = riverSight(gl), choice = mirrorChoice(), view = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const look = (sight, away, camera, fighting) => {
    if (away === Infinity) { sight.away(); return false; }
    return sight.seen(camera, fighting ? away : 0);
  };
  return {
    /** 거울을 읽는 물 메시를 맡는다. */
    watch(mesh) { (mesh.userData.stream ? stream : river).watch(mesh); },
    draw(renderer, scene, camera, { x, z }, fighting) {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      choice.begin();
      for (const tile of tiles()) {
        if (!tile.group.visible || !tile.river && !tile.streams || Math.hypot(tile.offset[0] - x, tile.offset[1] - z) >= reach) continue;
        if (tile.river) for (const { box, area } of tile.waterBoxes) if (view.intersectsBox(box)) choice.river(box.distanceToPoint(camera.position), area);
        if (tile.streams) for (const { box, area, level } of tile.streams) if (view.intersectsBox(box)) choice.stream(box.distanceToPoint(camera.position), area, level);
      }
      let riverDue = look(river, choice.riverAway, camera, fighting), streamDue = look(stream, choice.streamAway, camera, fighting);
      if (!choice.settle(performance.now() / 1000, choice.riverAway < Infinity && river.shown, choice.streamAway < Infinity && stream.shown)) return;
      mirror.strength = choice.strength;
      // 다른 물로 옮기면 쉬던 거울도 바로 그린다.
      if (choice.moved) riverDue = streamDue = true;
      if (!(choice.onStream ? streamDue : riverDue)) return;
      const level = choice.onStream ? choice.level : riverLevel(x, z);
      if (level === undefined) return;
      mirror.draw(renderer, scene, camera, x, level + .07, z, choice.onStream);
    },
    dispose() { river.dispose(); stream.dispose(); },
  };
}
