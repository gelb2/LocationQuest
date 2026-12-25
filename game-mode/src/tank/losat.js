// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// LOSAT 대전차 미사일 발사기의 조립.
import * as THREE from '../compat/three.js';
import { losatCells } from './losat/cells.js';
import { losatFrame } from './losat/frame.js';
import { losatPlinth } from './losat/plinth.js';
import { losatSight } from './losat/sight.js';
import { makeMountBase } from './modules-shared.js';

export { makeLOSATRound } from './losat/round.js';

export function buildLOSATModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());

  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  losatPlinth(head);

  // Elevating 4-cell angular direct-fire launcher pack + coaxial optical designator
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, 0.84, -0.10);
  pitchGrp.rotation.x = -0.05;
  head.add(pitchGrp);
  losatFrame(pitchGrp);
  losatCells(pitchGrp);
  losatSight(pitchGrp);

  root.userData = {
    id: 'losat',
    label: 'LOSAT 대전차 미사일',
    head,
    pitchGrp,
    spinPart: null,
    slot: null
  };
  return root;
}
