// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 표적과 거기에 딸린 탄·불꽃만 골라 조준 화면의 그림 창고에 올린다. 원래 모형은 건드리지 않는다.
import * as T from 'three';
import { projectiles } from '../../../../game-mode/src/effects/spawn.js';
import { freeFallBombs } from '../../../../game-mode/src/enemies/jets.js';
import { sightPool } from '../sight-pool.js';
import { gunDetail } from '../units.js';

export function gunSubjects({ camera, ground }, flame, sprite, apart) {
  const subjectsGroup = new T.Group();
  const pool = sightPool(subjectsGroup, ground, apart ? 8192 : 1024);
  function placeSubject(object, hp, subjects) {
    if (object === hp || object.userData.lodOutgoing) return;
    const detail = gunDetail(object);
    if (!object.visible && !detail) return;
    if (object.isMesh && camera.layers.test(object.layers)) {
      const picture = pool.select(object, detail);
      if (subjects) {
        subjects.push(picture);
        picture.visible = false;
      }
    }
    for (const child of object.children) placeSubject(child, hp, subjects);
  }

  function placeTarget({ target, phase }) {
    const { root } = target;
    root.updateWorldMatrix(true, true);
    placeSubject(root, target.hpGroup);
    const turret = target.turretGrp;
    if (phase === 'blast' && turret?.parent && turret.parent !== target.bodyPivot) {
      turret.updateWorldMatrix(true, true);
      placeSubject(turret, target.hpGroup);
    }
    placeSubject(flame);
    placeSubject(sprite);
    for (const shot of projectiles) if (shot.owner === target || shot.homingTarget === target) placeSubject(shot.grp);
    for (const bomb of freeFallBombs) if (bomb.owner === target) placeSubject(bomb.grp);
  }
  return { group: subjectsGroup, place: placeSubject, placeTarget, hide: pool.hide, counts: pool.counts };
}
