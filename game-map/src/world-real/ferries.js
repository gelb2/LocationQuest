// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 한강 유람선. 여의도와 반포 사이의 고리를 두 척이 돈다.
import * as THREE from 'three';
import { boat, boatMetres, METRES, poseIn, SHOWN } from '../mapped/moving-routes.js';
import { drawRules } from '../shared/draw-rules.js';
import { box, movingLooks, painted } from './moving-looks.js';
import { touch } from './picture-size.js';

const { boat: rule } = drawRules({ touch });
const { length, width, count, speed } = boat;
const white = '#f2f3ee', keel = '#2f5d8a', glass = '#2a3846', red = '#c0443a', plank = '#b79b72';
/** 뱃머리(+x)가 뾰족한 선체. */
function hull(tall, y) {
  const half = width / 2, shape = new THREE.Shape([[-length / 2, -half], [length / 2 - 7, -half], [length / 2, 0], [length / 2 - 7, half], [-length / 2, half]].map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: tall, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);
}
const looks = () => [
  painted([[hull(.9, -.2), keel], [hull(.7, .7), white], [box(length - 9, .15, width - .8, -2, 1.4), plank], [box(18, 2.2, width - 2, -3, 1.4), white], [box(18.1, .9, width - 1.9, -3, 2.1), glass],
    [box(8, 1.6, width - 3.5, -1, 3.6), white], [box(8.1, .6, width - 3.4, -1, 4), glass], [box(1.6, 1.8, 1.6, -8, 3.6), red]]),
  painted([[hull(1.6, -.2), white], [box(18, 2.2, width - 2, -3, 1.4), white], [box(18.1, .9, width - 1.9, -3, 2.1), glass]]),
  painted([[box(length - 4, 3, width - 1, -2, 0), white]]),
];

export function makeFerries(group, route) {
  const made = movingLooks(group, { rule, geometries: looks(), capacity: count, name: 'River boats', picture: 'Impostor boat', size: width, radius: length / 2, speed });
  const { spot } = made;
  return {
    dispose: made.dispose,
    update(seconds, camera, height) {
      for (let index = 0; index < count; index++) {
        spot[METRES] = boatMetres(route, index, seconds);
        spot[SHOWN] = 1;
        poseIn(route, spot);
        made.place(index, camera, height);
      }
    },
  };
}
