// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) · [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 눈의 자리와 시야를 혼자 갖는다. 조각과 네모 칸이 눈에 가까운지, 보이는지 답한다.
import * as THREE from 'three';
import { drawRules, hold } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';

// Milliseconds the camera stays still before the near work of what it sees goes on.
const stillFor = 400;
// What shows only around a close camera (building trims, shop fronts, fixtures, stops, cars) is made only for tiles that
// come this near the eye: a close camera, or where an enlarged view from above looks. The farthest of their ends decides.
const [atRest, fought] = [false, true].map(battle => { const { trim, lamp, parkedCar, busStop } = drawRules({ battle, touch }); return Math.max(...[trim, lamp, parkedCar, busStop].map(({ end }) => end.m)) * (1 + hold); });
const nowhere = [Infinity, 0, Infinity];

const fromAbove = camera => !camera.isPerspectiveCamera || camera.userData.mapAerial === true;

/** `half` 는 조각 한 변의 절반, `fighting` 은 전투로 여는 지도인지다. */
export function tileSight(half, fighting) {
  let eye = new THREE.Vector3(...nowhere);
  // Once the first picture is up, the near work of a tile waits until the camera has stopped and the tile is in its view,
  // so the tiles behind a camera on the ground take no memory until it turns to them.
  let frustum, movedAt = 0, inBattle = fighting;
  const matrix = new THREE.Matrix4(), box = new THREE.Box3(), lastEye = new THREE.Vector3(Infinity), lastTurn = new THREE.Quaternion();
  const facing = (camera, into) => into.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const away = tile => Math.hypot(Math.max(0, Math.abs(tile.offset[0] - eye.x) - half), Math.max(0, Math.abs(tile.offset[1] - eye.z) - half));
  return {
    /** 눈을 그 자리에 둔다. 자리가 없으면 가까이 보는 눈이 없는 것이다. */
    stand(point) { if (point) eye.copy(point); else eye.set(...nowhere); },
    eye: () => eye,
    standing: () => eye.x !== Infinity,
    fight(on) { inBattle = on; },
    /** 보던 모드의 눈과 시야를 놓는다. 다음 `look` 이 새 카메라로 처음부터 정한다. */
    leave() {
      this.stand();
      frustum = undefined;
      inBattle = false;
      movedAt = 0;
      lastEye.set(Infinity, 0, 0);
    },
    /** 이 카메라의 눈과 시야로 답한다. 막 뒤의 카메라는 움직이지 않으므로 `still` 이면 멈추기를 기다리지 않는다. 위에서 보는 카메라인지 돌려준다. */
    look(camera, target, still = false) {
      this.stand(camera.isPerspectiveCamera ? camera.userData.mapHigh ? undefined : camera.position : camera.zoom > 2 ? target : undefined);
      this.watch(camera);
      if (still) movedAt = -Infinity;
      return fromAbove(camera);
    },
    fighting: () => inBattle,
    watch(camera) {
      camera.updateMatrixWorld();
      if (camera.position.distanceToSquared(lastEye) > .0025 || camera.quaternion.angleTo(lastTurn) > .002) movedAt = performance.now();
      lastEye.copy(camera.position);
      lastTurn.copy(camera.quaternion);
      facing(camera, frustum ??= new THREE.Frustum());
    },
    inView(tile, [x0, z0, x1, z1] = [-half, -half, half, half], immediate = false) {
      if (!frustum) return true;
      // 전투에서는 탱크를 따라 카메라가 늘 움직이므로 멈추기를 기다리지 않는다.
      if (!immediate && !inBattle && performance.now() - movedAt < stillFor) return false;
      const [ox, oz] = tile.offset;
      box.min.set(ox + x0 - 30, -100, oz + z0 - 30);
      box.max.set(ox + x1 + 30, 900, oz + z1 + 30);
      return frustum.intersectsBox(box);
    },
    /** 조각까지의 거리. */
    away,
    closeEnough: tile => away(tile) < (inBattle ? fought : atRest),
    pieceNear: (tile, [x0, z0, x1, z1]) => Math.hypot(Math.max(0, x0 - (eye.x - tile.offset[0]), (eye.x - tile.offset[0]) - x1), Math.max(0, z0 - (eye.z - tile.offset[1]), (eye.z - tile.offset[1]) - z1)) < (inBattle ? fought : atRest),
    /** 전투가 시작될 카메라로 보는 눈. 돌려준 함수에 건넨 일을 하는 동안만 그 눈으로 답하고 되돌린다. */
    through(camera) {
      camera.updateMatrixWorld();
      const ahead = facing(camera, new THREE.Frustum());
      return work => {
        const before = eye, seen = frustum, playing = inBattle;
        eye = camera.position;
        frustum = ahead;
        inBattle = true;
        try { return work(); } finally {
          eye = before;
          frustum = seen;
          inBattle = playing;
        }
      };
    },
  };
}
