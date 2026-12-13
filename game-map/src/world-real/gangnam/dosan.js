// 정본: [자료값과 표현값 · 강남](../../../../design/TERRAIN-DATA-CANON.md#도시)
// 도산공원의 도산 안창호 선생상과 안창호·이혜련 묘소. 치수는 TERRAIN-DATA-CANON의 강남 표(2003년 재건립 규격과 사진 비례)를 따른다.
// 좌대는 다듬은 돌(chiseled), 몸은 돌린 단면(turnedProfile)과 굽은 관(lofted)으로 짓고, 밑동 쪽을 어둡게 굽는다(bakeVerticalAO).
import * as THREE from 'three';
import { bakeVerticalAO, chiseled, lofted, turnedProfile } from '../mesh-utils.js';
import { bench } from '../pocket-parks.js';
import { addPlanter } from '../scenery.js';

const stone = { rough: .89 }, granite = '#d2cdc3', die = '#c9c4b9', paving = '#bdb8ae';
const cast = '#9d9883', patina = { rough: .4, metal: .18 }, hair = '#77735f';
const curve = points => new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));

/** 입상: 좌대 너비 3.0m·높이 1.6m(사진 비례) 위에 너비 1.3m·높이 4m의 본상. 양복 차림에 두 손을 등 뒤로 모은다. 앞은 +z. */
export function dosanStatue(parts) {
  // 사진의 둘레는 돌 포장 원형 광장(반지름 약 10m)이고, 앞쪽에 길게 낮은 단이 있다.
  parts.add(new THREE.CylinderGeometry(10, 10, .06, 48), [0, .02, 0], paving, stone);
  // 경계석: 원을 따라 이어지는 짧은 돌(둘레 방향으로 놓음).
  for (let at = 0; at < 96; at++) {
    const angle = at / 96 * Math.PI * 2;
    parts.add(chiseled(.66, .14, .3, 40 + at, { rough: .3 }).rotateY(angle), [Math.sin(angle) * 10, .07, Math.cos(angle) * 10], granite, stone);
  }
  parts.add(chiseled(7.6, .16, .7, 31, { rough: .3 }), [0, .08, 4.2], granite, stone);
  // 광장 가장자리의 벤치와 화단: 앞 단을 비우고 둘레에 번갈아 둔다.
  for (let at = 1; at < 12; at++) {
    if (at === 6) continue;
    const angle = at / 12 * Math.PI * 2 + Math.PI, x = Math.sin(angle) * 8.7, z = Math.cos(angle) * 8.7;
    if (at % 2) bench(parts, [x, .06, z], angle + Math.PI, 1.8);
    else addPlanter(parts, [x, .06, z], 2.0, at % 3);
  }
  // 좌대: 낮은 받침 위의 밝은 화강암 한 덩어리.
  // 사진 비례: 좌대 폭은 상 높이의 0.75(3.0m), 높이는 0.4(1.6m).
  parts.add(chiseled(3.2, .12, 2.7, 11, { rough: .4 }), [0, .06, 0], granite, stone);
  parts.add(chiseled(3.0, 1.48, 2.5, 12, { rough: .35 }), [0, .86, 0], die, stone);
  const b = 1.6, wide = 1.22;
  for (const side of [-1, 1]) {
    // 바지 다리와 구두: 발끝이 조금 벌어진다.
    parts.add(bakeVerticalAO(lofted(curve([[side * .25, b + .12, .02], [side * .24, b + .8, 0], [side * .22, b + 1.5, -.02]]), u => .17 + u * .06, 10, 10), .6, 1), undefined, cast, patina);
    parts.add(new THREE.SphereGeometry(.5, 10, 6).scale(.24, .13, .42), [side * .23, b + .07, .1], cast, patina);
    // 팔: 어깨에서 팔꿈치를 지나 등 뒤에서 손이 만난다.
    parts.add(lofted(curve([[side * .58, b + 2.95, 0], [side * .66, b + 2.45, -.1], [side * .46, b + 2.12, -.38], [side * .1, b + 2.05, -.46]]), u => .14 - u * .04, 16, 10), undefined, cast, patina);
  }
  parts.add(new THREE.SphereGeometry(.5, 10, 8).scale(.3, .2, .2), [0, b + 2.05, -.48], cast, patina);
  // 양복 상의: 엉덩이까지 내려오고 어깨에서 좁아진다. 다리는 그 아래로 드러난다.
  // 어깨 폭은 사진에서 좌대 폭의 0.52배(약 1.15m)다.
  const jacket = turnedProfile([[.4, 0], [.43, .3], [.45, .85], [.5, 1.3], [.47, 1.48], [.2, 1.62]], 28, [.7, 1]).scale(wide, 1, .66);
  parts.add(jacket, [0, b + 1.4, 0], cast, patina);
  // 상의 여밈과 깃, 주름: 앞면의 얕은 띠와 단추.
  for (const side of [-1, 1]) {
    parts.add(lofted(curve([[side * .05, b + 2.95, .3], [side * .16, b + 2.55, .31], [side * .07, b + 2.05, .31]]), () => .025, 8, 6), undefined, '#6f6c5c', patina);
    parts.add(lofted(curve([[side * .3, b + 1.55, .27], [side * .36, b + 2.1, .29], [side * .34, b + 2.6, .3]]), () => .018, 8, 6), undefined, '#6f6c5c', patina);
  }
  for (const rise of [1.75, 2.0]) parts.add(new THREE.SphereGeometry(.035, 8, 6), [0, b + rise, .315], '#5e5b4d', patina);
  // 깃과 목, 머리와 머리카락.
  parts.add(turnedProfile([[.24, 0], [.2, .12], [.12, .2]], 20, null), [0, b + 3.0, .02], cast, patina);
  parts.add(turnedProfile([[.01, 0], [.15, .04], [.19, .22], [.18, .42], [.12, .56], [.01, .6]], 20, [.8, 1]).scale(1, 1, .95), [0, b + 3.22, .03], cast, patina);
  parts.add(new THREE.SphereGeometry(.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(.4, .2, .4), [0, b + 3.66, .01], hair, patina);
}

/** 묘소: 봉분 약 5×3.45m·높이 1.52m, 앞의 상석 너비 2.4m, 옆의 묘비 높이 1.57m. 앞은 +z. */
export function dosanGrave(parts) {
  const mound = turnedProfile([[2.5, 0], [2.4, .35], [2.05, .8], [1.4, 1.2], [.6, 1.45], [.01, 1.52]], 32, [.55, 1]).scale(1, 1, .69);
  parts.add(mound, [0, .02, 0], '#586e39', { rough: 1 });
  parts.add(chiseled(2.4, .28, 1.08, 21), [0, .14, 2.45], '#b2aca0', stone);
  parts.add(chiseled(.82, .22, .57, 22), [-2.85, .11, .95], '#aaa497', stone);
  parts.add(chiseled(.46, 1.35, .24, 23, { rough: .4 }), [-2.85, .89, .95], '#a3a095', stone);
}

/** The paved plaza around the statue as a floor ring, so lawn grass does not grow through it. `plan` is the statue's Seoul plan. */
export function dosanPlaza({ point: [x, z] }) {
  const ring = Array.from({ length: 33 }, (_, at) => [x + Math.sin(at / 32 * Math.PI * 2) * 10.3, z + Math.cos(at / 32 * Math.PI * 2) * 10.3]);
  return { ring, holes: [] };
}
