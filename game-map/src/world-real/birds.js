// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import * as THREE from 'three';
import { isBrook } from '../mapped/water-level.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, pixelScale, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';
import { ofMainEye } from './stage-pick.js';

const { bird } = drawRules({ touch });
const count = 16, big = 1.15, span = 2.3 * big;
const beak = [.72, .02, 0], tails = [[-.55, 0, .09], [-.55, 0, -.09]], keel = [[.5, .05, 0], [.1, -.12, 0], [-.5, .02, 0]];

/** 삼각형과 꼭짓점마다 날갯짓에 들리는 몫. 앞뒤 어느 쪽에서 보아도 빛이 같도록 두 차례로 한 번씩 넣는다. */
function shape(triangles) {
  const vertices = [], beat = [], normals = [], geometry = new THREE.BufferGeometry();
  for (const [points, lifts = [0, 0, 0]] of triangles) for (const order of [[0, 1, 2], [0, 2, 1]]) for (const index of order) {
    vertices.push(...points[index]);
    beat.push(lifts[index]);
    normals.push(0, 1, 0);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('beat', new THREE.Float32BufferAttribute(beat, 1));
  geometry.setAttribute('which', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  return geometry;
}
const wings = parts => [1, -1].flatMap(side => parts.map(([points, lifts]) => [points.map(([x, z]) => [x, 0, z * side]), lifts]));
/** 단계마다의 모습: 날개를 세 판으로 접는 몸, 날개가 두 판인 몸, 날개 끝과 몸을 이은 판 한 장. 펼친 넓이는 셋이 거의 같다. */
const looks = () => [
  shape([[[beak, ...tails]], [keel], ...wings([[[[.22, 0], [-.22, 0], [.16, .55]], [0, 0, .55]], [[[-.22, 0], [-.16, .6], [.16, .55]], [0, .6, .55]], [[[.16, .55], [-.16, .6], [-.12, 1.15]], [.55, .6, 1.5]]])]),
  shape([[[beak, ...tails]], [keel], ...wings([[[[.22, 0], [-.22, 0], [-.12, 1.15]], [0, 0, 1.5]], [[[.22, 0], [-.12, 1.15], [.16, .55]], [0, 1.5, .55]]])]),
  shape(wings([[[[.33, 0], [-.31, 0], [-.12, 1.15]], [0, 0, 1.5]]])),
];

/** White herons circling over the river. The wings beat in the vertex shader, so each bird is one instance.
 * 새마다 그림에서 차지하는 화소와 거리로 모습을 고르고, 같은 자리를 도는 무리를 하나로 묶어 화면 밖과 건물에 가림을 본다. */
export function makeBirds(group, { surface, elevation: { waterY } }) {
  const river = surface.water.filter(water => !isBrook(water));
  if (!river.length) return () => {};
  const spots = river.flatMap(shape => shape.ring).filter((_, index, all) => index % Math.ceil(all.length / 5) === 0);
  const material = new THREE.MeshLambertMaterial({ color: '#fbfaf4', emissive: '#6f7478' }), time = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.wingTime = time;
    shader.vertexShader = 'attribute float beat, which; uniform float wingTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wingPhase = wingTime * 7.5 + which * 2.1;
      transformed.y += beat * (.16 + .42 * sin(wingPhase)) * step(-.35, sin(wingTime * .5 + which));
    `);
  };
  const model = new THREE.Object3D(), away = new THREE.Vector3();
  const flocks = Array.from({ length: Math.min(count, spots.length) }, () => ({ room: new THREE.Box3(), ball: new THREE.Sphere(), hidden: false }));
  const birds = Array.from({ length: count }, (_, index) => ({ flock: flocks[index % spots.length], matrix: new THREE.Matrix4(), stage: undefined }));
  /** 한 그림에 드는 새만 이 모습의 줄에 적는다. */
  function chosen(mesh, stage, frustum) {
    const main = ofMainEye(frustum), { which } = mesh.geometry.attributes;
    mesh.count = 0;
    birds.forEach(({ flock, matrix, stage: own }, index) => {
      if (own !== stage || flock.hidden && main || !frustum.intersectsSphere(flock.ball)) return;
      mesh.setMatrixAt(mesh.count, matrix);
      which.array[mesh.count++] = index;
    });
    mesh.instanceMatrix.needsUpdate = which.needsUpdate = true;
    return mesh.count > 0;
  }
  looks().forEach((geometry, stage) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = stage === bird.picture ? 'Impostor bird' : 'Herons';
    mesh.boundingSphere = new THREE.Sphere();
    mesh.intersectsFrustum = frustum => chosen(mesh, stage, frustum);
    group.add(mesh);
  });
  /** `height` 는 그림의 세로 화소다. 새는 구역 하나를 연 지도에만 있고, 그 지도의 좌표는 세계 좌표다. */
  return (seconds, camera, height) => {
    time.value = seconds;
    for (const { room } of flocks) room.makeEmpty();
    birds.forEach((each, index) => {
      const [x, z] = spots[index % spots.length], radius = 26 + index * 7 % 34, turn = seconds * (3.6 / radius) + index * 1.9, way = index % 2 ? 1 : -1;
      model.position.set(x + Math.cos(turn) * radius * 1.5, waterY + 9 + index * 5 % 17 + Math.sin(turn * 2 + index) * 2, z + Math.sin(turn) * way * radius);
      model.rotation.set(way * .18, Math.atan2(-Math.cos(turn) * way * radius, -Math.sin(turn) * radius * 1.5), 0, 'YXZ');
      model.scale.setScalar(big);
      model.updateMatrix();
      each.matrix.copy(model.matrix);
      each.flock.room.expandByPoint(model.position);
      const metres = away.copy(model.position).distanceTo(camera.position);
      each.stage = stageOf(bird, each.stage, metres, pixelScale(camera, height), span);
    });
    for (const flock of flocks) {
      const { min, max } = flock.room.expandByScalar(span);
      flock.room.getBoundingSphere(flock.ball);
      flock.hidden = coveredByBuildings(camera, min.x, min.y, min.z, max.x, max.y, max.z, 3.6);
    }
  };
}
