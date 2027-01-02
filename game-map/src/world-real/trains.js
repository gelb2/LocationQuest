// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 지상 선로를 달리는 전동차. 선로마다 한 편성이고, 선로 끝에서 점묘로 나타나고 사라진다.
import * as THREE from 'three';
import { carIn, poseIn, SHOWN, train } from '../mapped/moving-routes.js';
import { drawRules } from '../shared/draw-rules.js';
import { box, movingLooks, painted } from './moving-looks.js';
import { touch } from './picture-size.js';

const { train: rule } = drawRules({ touch });
const { length, width, cars } = train;
const silver = '#d6d9dc', glass = '#2a3846', stripe = '#2f8f5b', under = '#33373d', roof = '#9aa0a6';
const body = () => [[box(length, 2.5, width, 0, .5), silver], [box(length - .5, .8, width + .04, 0, 1.7), glass]];
const looks = () => [
  painted([...body(), [box(length - .5, .22, width + .06, 0, 1.15), stripe], [box(length - 2.5, .5, width - .7), under], [box(length - 1.6, .3, width - .8, 0, 3), roof]]),
  painted(body()),
  painted([[new THREE.BoxGeometry(length, 3, width).translate(0, 1.8, 0), silver]]),
];

export function makeTrains(group, routes, stands) {
  const made = movingLooks(group, { rule, geometries: looks(), capacity: routes.length * cars, name: 'Train cars', picture: 'Impostor train', size: train.height, radius: length / 2 + 1, speed: train.speed, dither: true });
  const { spot } = made;
  return {
    dispose: made.dispose,
    update(seconds, camera, height) {
      for (let line = 0; line < routes.length; line++) for (let car = 0, route = routes[line]; car < cars; car++) {
        const index = line * cars + car;
        carIn(route, line, seconds, car, spot);
        if (!(spot[SHOWN] > 0)) { made.hide(index); continue; }
        poseIn(route, spot);
        spot[1] += train.deck;
        // 끝 밖의 칸은 조각도 묻지 않는다. 조각을 아직 짓지 않은 곳에는 선로가 없다. 자리는 정수(m)로 물어 소수 인자가 객체가 되지 않는다.
        if (!made.far(index, camera) && !stands(spot[0] | 0, spot[2] | 0)) { made.hide(index); continue; }
        made.place(index, camera, height);
      }
    },
  };
}
