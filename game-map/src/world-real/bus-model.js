// 정본: [시내버스](../../../SKY-ADS-CANON.md#시내버스)
// 서울의 저상 시내버스. 길이 11.6m, 폭 2.5m, 높이 3.2m이고 앞이 +x다. 옆면 광고는 ads/trucks.js 가 붙인다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bar, shell, solid } from './car-model.js';
import { box } from './detail-range/boxes.js';

/** 길이와 폭의 절반, 가운데에서 앞뒤 바퀴 축까지의 거리, 타이어 반지름(m). */
export const busSize = Object.freeze({ half: 5.8, wide: 1.25, axle: 2.95, radius: .47 });
/** 칠: 간선버스의 파랑과 지선버스의 초록. */
export const busPaints = ['#1d5fae', '#4b9a35'].map(value => new THREE.Color(value));

// 옆에서 본 단면은 승용차와 같은 차례다: x, 아랫변, 창턱, 지붕, 창턱의 반폭, 지붕의 반폭.
const rows = [[-5.8, .42, 1.42, 1.5, 1.14, 1.06], [-5.72, .32, 1.42, 3.02, 1.24, 1.16], [-5.4, .3, 1.4, 3.1, 1.25, 1.18], [5.3, .3, 1.3, 3.1, 1.25, 1.18], [5.7, .32, 1.16, 2.98, 1.22, 1.12], [5.8, .4, 1.1, 1.18, 1.1, 1.02]];
const { wide, axle, radius } = busSize;

const finish = { rough: .34, metal: .12, env: 1.5 }, painted = { ...finish, paint: true };
/** 먼 버스를 대신하는 상자들: 바퀴 그늘, 창턱까지의 차체, 창, 지붕, 냉방기. */
const lower = floor => box([11.6, 1.38 - floor, 2.5], [0, (1.38 + floor) / 2, 0], '#ffffff', painted), windows = box([11.5, 1.46, 2.44], [0, 2.1, 0], '#0d1418', { ...finish, taper: [.985, .95] });
const top = box([11.1, .3, 2.42], [-.05, 2.95, 0], '#ffffff', painted), cooler = box([3, .24, 1.7], [-1.6, 3.2, 0], '#1b1e20', finish);
export const busFar = { lod: [box([10.4, .4, 2.36], [0, .24, 0], '#131415', { rough: .9 }), lower(.34), windows, top, cooler], impostor: [lower(.18), windows, top] };

export function busModel() {
  const parts = shell(rows);
  // 창 위의 띠, 창 사이 기둥, 지붕의 냉방기.
  parts.push(bar(10.7, .3, 2.44, -.05, 2.94, 0, 'paint'), bar(3, .24, 1.7, -1.6, 3.2, 0, 'plastic'));
  for (const side of [-1, 1]) {
    for (const x of [-4.6, -3.1, 3.55, 4.45]) parts.push(bar(.1, 1.5, .03, x, 2.1, side * 1.215, 'plastic'));
    parts.push(bar(.08, .24, .4, 5.8, .82, side * .86, 'head'), bar(.06, .42, .2, -5.79, 1.12, side * .98, 'tail'));
    parts.push(bar(.1, .46, .2, 5.72, 2.42, side * 1.42, 'plastic'), bar(.5, .05, .05, 5.5, 2.72, side * 1.34, 'plastic'));
    for (const x of [-axle, axle]) {
      const turned = geometry => geometry.rotateY(side > 0 ? 0 : Math.PI).translate(x, radius, side * (wide + .02));
      parts.push(bar(1.24, .62, .02, x, .66, side * (wide + .005), 'tyre'), solid(new THREE.CylinderGeometry(radius, radius, .3, 14, 1, true).rotateX(Math.PI / 2).translate(x, radius, side * (wide - .13)), 'tyre'),
        solid(turned(new THREE.CircleGeometry(radius, 14)), 'tyre'), solid(turned(new THREE.CircleGeometry(.27, 9).translate(0, 0, .006)), 'rim'));
    }
  }
  // 오른쪽 앞문과 가운데 문, 앞유리 위의 행선지판. 노선 번호는 넣지 않는다.
  for (const [x, long] of [[4.86, .92], [.1, 1.3]]) parts.push(bar(long, 2.2, .02, x, 1.5, 1.262, 'glass'), bar(.05, 2.2, .02, x, 1.5, 1.266, 'plastic'));
  parts.push(bar(.05, .3, 1.7, 5.7, 2.84, 0, 'plastic'), bar(.02, .17, 1.3, 5.735, 2.84, 0, 'sign'), bar(.06, .34, 2.1, 5.78, .5, 0, 'plastic'), bar(.03, .16, .52, 5.82, .56, 0, 'plate'), bar(.03, .16, .52, -5.82, .7, 0, 'plate'));
  return mergeGeometries(parts);
}
