// 정본: [광고 천의 펄럭임](../../../SKY-ADS-CANON.md#광고-천의-펄럭임)
// 천의 꼭짓점은 셰이더(face-paint.js)에서 움직인다. 자바스크립트는 시각과 비행기가 지나온 길의 점만 넘기고 꼭짓점 배열은 처음 한 번만 만든다.
// 1) 비행기가 끄는 현수막과 줄: 지나온 길을 따라 휘고, 뒤로 갈수록 커지는 물결이 앞에서 뒤로 흐른다.
// 2) 건물 외벽·광장 바닥·애드벌룬의 천: 자리마다 적은 높이 아홉 개를 따라 휘고, 묶인 가장자리는 두고 가운데가 일렁인다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { ofMainEye } from '../world-real/stage-pick.js';
import { aloneFace, faceMaterial, forms, neverFaded, pathPoints } from './face-paint.js';
import { sagOf, tow } from './flight.js';

export { pathPoints };
/** 현수막의 가로·세로 칸. */
const across = 40, down = 4, ropeParts = 8;

/**
 * 끄는 현수막과 줄. `sheets`: 광고 그림 배열. `number.value`에 적은 번호의 그림을 건다. 돌려준 `group`을 장면에 넣고 매 프레임 `lay(flight, seconds)`를 부른다.
 * `size`: 현수막 가로·세로(m). 앞뒤 어느 쪽에서 보아도 글자가 바로 읽힌다. `cover`: 지도의 가림 처리.
 */
export function towedBanner({ sheets, size: [length, height], emissive = .25, cover }) {
  // towShape: 줄 길이, 현수막 가로, 세로, 처지는 기울기. towAir: 시각(초), 비행 속도(m/s), 길 점 사이 거리(m).
  const uniforms = { towPath: { value: new Float32Array(pathPoints * 3) }, towShape: { value: new THREE.Vector4(tow.line, length, height, 0) }, towAir: { value: new THREE.Vector3(0, 0, (tow.line + length + 2) / (pathPoints - 1)) } };
  const cloth = aloneFace(new THREE.PlaneGeometry(1, 1, across, down).translate(.5, 0, 0)), rope = aloneFace(new THREE.BufferGeometry());
  const paint = faceMaterial({ name: 'Sky ad banner', sheets, form: forms.towed, glow: [emissive, 0, 0, 0], values: uniforms, roughness: .7 });
  // 줄: 꼬리에서 현수막 앞대까지 여덟 도막, 앞대의 위아래로 갈라지는 두 도막, 앞대 하나. 꼭짓점은 (꼬리에서 거리, 현수막 가운데에서 높이의 몫).
  const spots = [], bridle = tow.line - 6;
  for (let i = 0; i < ropeParts; i++) spots.push([i / ropeParts * bridle, 0], [(i + 1) / ropeParts * bridle, 0]);
  spots.push([bridle, 0], [tow.line, -.5], [bridle, 0], [tow.line, .5], [tow.line, -.5], [tow.line, .5]);
  rope.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots.flatMap(([s, v]) => [s, v, 0])), 3));
  rope.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(spots.flatMap(() => [0, 0, 1])), 3));
  rope.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(spots.length * 2), 2));
  // 도막마다 두 끝을 잇는 납작한 삼각형 하나다. 테두리만 그리면 한 화소 굵기의 선이 된다.
  rope.setIndex(Array.from({ length: spots.length / 2 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 1]).flat());
  const cord = faceMaterial({ name: 'Sky ad tow line', sheets, form: forms.cord, glow: [1, 0, 0, 0], values: uniforms, emissive: '#30353b', wireframe: true });
  neverFaded(cover, [paint, cord]);
  const banner = new THREE.InstancedMesh(cloth, paint, 1), line = new THREE.InstancedMesh(rope, cord, 1), group = new THREE.Group();
  banner.name = 'Sky ad banner'; line.name = 'Sky ad tow line';
  for (const object of [banner, line]) { object.matrixAutoUpdate = false; group.add(object); }
  // 꼭짓점은 셰이더가 길의 점을 따라 놓는다. 두 메시가 그 길을 담은 구 하나를 함께 쓴다.
  const room = new THREE.Box3(), spot = new THREE.Vector3(), ball = banner.boundingSphere = line.boundingSphere = cloth.boundingSphere = rope.boundingSphere = new THREE.Sphere();
  group.visible = false;
  // 건물에 가린 현수막은 본 화면에서만 빼고, 물에 비친 그림에는 남긴다(sky-stages.js 의 기체와 같다).
  let hidden = false;
  for (const mesh of [banner, line]) {
    const inView = mesh.intersectsFrustum;
    mesh.intersectsFrustum = frustum => !(hidden && ofMainEye(frustum)) && inView.call(mesh, frustum);
  }
  return {
    group, uniforms, number: paint.userData.number,
    /** 지나온 길의 점을 적는다. `tail`: 기체 가운데에서 꼬리까지(m). */
    lay(flight, tail, seconds, hook) {
      const { value } = uniforms.towPath, step = uniforms.towAir.value.z;
      for (let i = 0; i < pathPoints; i++) flight.behind(tail + i * step, value, i * 3);
      hook?.toArray(value, 0);
      uniforms.towShape.value.w = sagOf(flight.spec);
      uniforms.towAir.value.x = seconds; uniforms.towAir.value.y = flight.spec.speed;
      room.makeEmpty();
      for (let i = 0; i < pathPoints; i++) room.expandByPoint(spot.fromArray(value, i * 3));
      // 줄은 끝에서 가장 많이 처지고, 물결은 옆으로 속도의 0.0207배(1.65 × 0.0125)까지 흔들린다.
      const wave = flight.spec.speed * .021;
      room.min.set(room.min.x - wave, room.min.y - tow.line * uniforms.towShape.value.w - height / 2, room.min.z - wave);
      room.max.set(room.max.x + wave, room.max.y + height / 2, room.max.z + wave);
      room.getBoundingSphere(ball);
    },
    /** 이 장의 카메라에서 현수막과 줄이 건물에 가렸는지 잰다. `lay` 다음에 부른다. `speed` 는 m/초다. */
    look(camera, speed) { const { min, max } = room; hidden = coveredByBuildings(camera, min.x, min.y, min.z, max.x, max.y, max.z, speed); },
    /** 물결을 뺀 현수막의 앞 끝과 뒤 끝 가운데 [x, y, z, x, y, z]. 노출 판정이 쓴다. */
    ends(flight, tail, out) {
      flight.behind(tail + tow.line, out, 0);
      flight.behind(tail + tow.line + length, out, 3);
      out[1] -= tow.line * sagOf(flight.spec); out[4] -= tow.line * sagOf(flight.spec);
      return out;
    },
    dispose() { for (const each of [banner, line, cloth, rope, paint, cord]) each.dispose(); },
  };
}

/** 자리에 거는 천의 판. 가로 16칸, 세로 12칸. */
export const clothGeometry = () => new THREE.PlaneGeometry(1, 1, 16, 12);
