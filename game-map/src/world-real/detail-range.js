// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 작은 부품을 눈 둘레에만 그린다. 합친 메시는 칸(squares)으로, 여럿 세운 모형은 묶음(crowds)으로 받아 거리가 바뀔 때 다시 채운다.
import * as THREE from 'three';
import { drawRules, hold } from '../shared/draw-rules.js';
import { cellSight, sightWatch } from './cell-sight.js';
import { standingBoards } from './detail-range/boards.js';
import { streetBoxes } from './detail-range/boxes.js';
import { standingCrowds } from './detail-range/crowds.js';
import { crowdFiller } from './detail-range/fill.js';
import { modelQueue } from './detail-range/models.js';
import { detailLayer, detailNames, detailReach as reach } from './detail-range/names.js';
import { clearSightline } from './detail-range/sightline.js';
import { boardSquares, squareSteps } from './detail-range/squares.js';
import { crowdWarming } from './detail-range/warm.js';
import { touch } from './picture-size.js';
import { drain } from './steps.js';
import { pixelStep } from './thin-parts.js';

export { detailHeight, detailLayer, detailNames, detailReach, highAbove, skywardLayer } from './detail-range/names.js';
export { cutIntoSquares, squareSteps } from './detail-range/squares.js';

/** 전투 카메라의 시야각(44도)에서 1m가 1m 앞에서 차지하는 몫. 위에서 본 지도는 같은 크기로 보이는 거리로 바꿔 단계를 고른다. */
const lens = 1 / Math.tan(22 * Math.PI / 180);
/** 상자 묶음의 이름. 여기 적은 종류가 먼 모습을 이 묶음에 적는다. 끝이 가장 먼 종류가 맨 앞이다. */
export const streetCards = 'Impostor parkedCar crushedCar busStop lamp fallenLamp fence streetPiece parkPiece sleeper sign';

/** Shows small parts only around a close camera. The whole-map view keeps them once it is zoomed in. */
/** 전투를 켠 지도는 `kept` 로 한 자리에 선 것(가로등·전신주·신호등·세운 차)의 모형을 받아 둔다: 쓰러뜨릴 때 같은 모형을 쓴다.
 * `boxes` 는 지도 전체가 함께 쓰는 상자 묶음이다. 없으면 이 장면의 것을 만들어 스스로 보낸다. */
export function makeDetailRange(world, { carRadius = 0, kept, packed, boxes } = {}) {
  const alone = !boxes, cards = boxes ?? streetBoxes(streetCards), own = cards.owner(), offset = [0, 0];
  const squares = [], crowds = standingCrowds(offset, () => { changed = true; }), queue = modelQueue(), sightline = clearSightline();
  const watch = sightWatch(), sight = cellSight(), eye = new THREE.Vector3(), corner = new THREE.Vector3(), looking = { eye };
  const boards = standingBoards({ put: own, sight, offset, moved: () => { changed = true; } }), signRule = battle => boards.rule(drawRules({ battle, touch }).sign);
  const fill = crowdFiller({ crowds, queue, sightline, carRadius, sight, boxes: own, offset });
  signRule(false);
  let wasAbove, wasBattle, wasLarge, shown = true, fading = false, changed = true, waiting = false;
  /** 다음 갱신에서 묶음을 다시 채운다. */
  const moved = () => { changed = true; };
  /** Takes in the small parts under `root`, a step at a time. Parts built after the first frame join the same way. */
  function* addSteps(root) {
    const found = [], joined = [];
    root.traverse(mesh => {
      // Bongeunsa's deferred models share their material with full-size civic meshes.
      if (mesh.isMesh && (detailNames.has(mesh.name) || (mesh.isInstancedMesh && mesh.name === 'Seoul civic buildings'))) found.push(mesh);
    });
    world.updateWorldMatrix(true, false);
    corner.setFromMatrixPosition(world.matrixWorld);
    offset[0] = corner.x; offset[1] = corner.z;
    if (alone && found.some(({ userData, geometry }) => userData.far || geometry.userData.boards)) world.add(cards.group);
    for (const mesh of found) {
      kept?.(mesh);
      if (mesh.isInstancedMesh) { crowds.join(mesh); joined.push(mesh); continue; }
      const cut = mesh.geometry.userData.boards ? yield* boardSquares(mesh, packed) : undefined, parts = cut?.parts ?? (yield* squareSteps(mesh, packed));
      mesh.parent.add(...parts);
      mesh.removeFromParent();
      if (cut) boards.join(mesh, cut); else squares.push(...parts.flatMap(part => part.squares ?? part));
      joined.push(...parts);
    }
    // The river mirror draws layer 0 only.
    for (const { layers, userData } of joined) if (!userData.mirrored) layers.set(detailLayer);
    moved();
  }
  const add = root => drain(addSteps(root));
  add(world);

  return {
    add,
    addSteps,
    ...crowdWarming(crowds.list, moved),
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다(전투). 모은 자리는 다시 채울 때 나오지 않는다. */
    take: (test, around = [0, 0, Infinity], buffer) => crowds.take(test, around, buffer, moved),
    keepClear(from, to) {
      sightline.between(from, to);
      moved();
      // What stands around the eye is built one by one while it is still on its way.
      queue.replace(from ? crowds.list.filter(({ mesh, matrices, total, first }) => mesh.userData.make
        && Array.from({ length: total }, (_, i) => Math.hypot(matrices[i * 16 + 12] - from.x, matrices[i * 16 + 14] - from.z)).some(away => away < Math.min(first.metres, reach))) : []);
    },
    /** 밤에 켜지는 정도. 지도 전체가 함께 쓰는 상자 묶음은 지도가 맡는다. */
    light(level, inside) { if (alone) cards.light(level, inside); },
    /** 이 조각의 상자를 묶음에서 뺀다. */
    leave() { cards.drop(own); if (alone) cards.dispose(); },
    /** 240m 칸 등 부분 묶음(`root`)을 세부 범위에서 떼어 낸다. */
    remove(root) {
      const meshes = new Set(), squaresSet = new Set();
      root.traverse(object => {
        if (!object.isMesh) return;
        meshes.add(object);
        object.userData.make = undefined;
        if (object.squares) for (const square of object.squares) squaresSet.add(square);
        else squaresSet.add(object);
      });
      if (!meshes.size) return;
      for (let i = squares.length - 1; i >= 0; i--) {
        if (squaresSet.has(squares[i])) squares.splice(i, 1);
      }
      crowds.leave(meshes);
      boards.leave(squaresSet);
      moved();
    },
    /** 이 카메라로 볼 것을 고른다. `camera` 의 자리는 이 조각의 좌표이고 `camera.view` 가 화면을 그리는 카메라다(tile-world.js). 거리는 카메라에서, 위에서 본 지도(직교 카메라)에서는 보는 곳 `target` 에서 잰다. */
    update(camera, target, tank, time) {
      if (shown !== world.visible) { shown = world.visible; moved(); }
      if (!shown) { if (changed) { own.begin(); boards.restart(); } changed = false; if (alone) cards.send(); return; }
      const fighting = Boolean(tank), above = !camera.isPerspectiveCamera, view = camera.view ?? camera, enlarged = !above || camera.zoom > 2.2;
      if (queue.next()) moved();
      eye.copy(above ? target : camera.position);
      const switched = above !== wasAbove || fighting !== wasBattle || enlarged !== wasLarge;
      if (!changed && !switched && !fading && !waiting && !watch.stale(view, eye) && !crowds.behind.stale(view, time ?? 0) && !boards.stale(view, time ?? 0)) return;
      // 자리를 옮기거나 전투를 여닫으면 점묘 없이 바로 정한다.
      if (watch.take(view, eye) || switched) { crowds.restart(); boards.restart(); }
      if (fighting !== wasBattle) { crowds.rule(fighting); signRule(fighting); }
      wasAbove = above; wasBattle = fighting; wasLarge = enlarged; changed = false;
      const { elements } = view.projectionMatrix, high = 1 / (pixelStep.value || 2 / 1080);
      const scale = high * (above ? lens : elements[5]);
      crowds.measure(scale);
      fading = !above && crowds.fade(eye, time);
      sight.aim(view);
      waiting = fill(Object.assign(looking, { above, enlarged, fighting, view, time, seen: above ? lens / elements[5] : 0 }));
      boards.show(looking, scale);
      fading ||= boards.fading;
      // From above, poles and boxes are smaller than a pixel until the map is enlarged.
      for (const part of squares) part.visible = above ? enlarged : (part.box ?? part.geometry.boundingBox).distanceToPoint(eye) < crowds.closeOf(part.name) * (part.visible ? 1 + hold : 1 - hold);
      if (alone) cards.send();
    },
  };
}
