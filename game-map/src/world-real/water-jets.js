// 정본: [종로·광화문](../../../design/JONGNO-LANDMARKS-CANON.md)
// 광화문광장 12·23분수의 물줄기. 높이는 버텍스 셰이더가 시간 하나로 올리고 내린다(mapped/moving-routes.js 의 jetHeight 와 같은 식). 겨울에는 끈다.
import * as THREE from 'three';
import { jetHeight, jetWave } from '../mapped/moving-routes.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, edgeRows, hold, stageIn } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';
import { seasonUniform } from './season.js';
import { ofMainEye } from './stage-pick.js';

const { jet: rule } = drawRules({ touch });
const tallest = jetWave.base + jetWave.swell;
const number = value => value.toFixed(3);

/** 높이 1m, 밑이 0인 물줄기. 단계마다 6각, 3각, 엇갈린 판 두 장이다. */
const looks = () => [
  new THREE.CylinderGeometry(.05, .11, 1, 6).translate(0, .5, 0),
  new THREE.CylinderGeometry(.04, .11, 1, 3, 1, true).translate(0, .5, 0),
  new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-.1, 0, 0, .1, 0, 0, 0, 1, 0, 0, 0, -.1, 0, 0, .1, 0, 1, 0], 3)),
];

export function makeJets(group, { x, y, z, nozzles }, stands) {
  const time = { value: 0 }, middle = { value: new THREE.Vector2(x, z) }, material = new THREE.MeshLambertMaterial({ color: '#dcefff', emissive: '#42606e', side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.jetTime = time;
    shader.uniforms.jetMiddle = middle;
    shader.vertexShader = 'uniform float jetTime; uniform vec2 jetMiddle;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed.y *= ${number(jetWave.base)} + ${number(jetWave.swell)} * (.5 + .5 * sin(jetTime * ${number(jetWave.beat)} - length(instanceMatrix[3].xz - jetMiddle) * ${number(jetWave.ripple)}));
    `);
  };
  const reach = Math.max(...nozzles.map(([dx, dz]) => Math.hypot(dx, dz))), ball = new THREE.Sphere(new THREE.Vector3(x, y + tallest / 2, z), reach + tallest);
  const model = new THREE.Object3D(), room = Float64Array.of(x - reach, y, z - reach, x + reach, y + tallest, z + reach), end = rule.edges.at(-1).m, reachOf = new Float64Array(1), rows = edgeRows(rule, tallest);
  let stage, hidden = false, on = false;
  const meshes = looks().map((geometry, index) => {
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geometry, material, nozzles.length);
    mesh.name = index === rule.picture ? 'Impostor jet' : 'Water jets';
    nozzles.forEach(([dx, dz], nozzle) => {
      model.position.set(x + dx, y, z + dz);
      model.updateMatrix();
      mesh.setMatrixAt(nozzle, model.matrix);
    });
    mesh.frustumCulled = true;
    mesh.boundingSphere = ball;
    mesh.intersectsFrustum = frustum => on && stage === index && !(hidden && ofMainEye(frustum)) && frustum.intersectsSphere(ball);
    group.add(mesh);
    return mesh;
  });
  return {
    /** 2D와 같은 식인지 시험이 견준다. */
    heightAt: (dx, dz) => jetHeight(dx, dz, time.value),
    update(seconds, camera, height) {
      time.value = seconds;
      on = seasonUniform.value !== 3 && stands(x, z);
      if (!on) return;
      // 가장 가까운 노즐까지의 거리로 고른다. 끝 밖이면 단계도 가림도 셈하지 않는다.
      const eye = camera.position, middleOf = ball.center, dx = middleOf.x - eye.x, dy = middleOf.y - eye.y, dz = middleOf.z - eye.z;
      const metres = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - reach);
      if (metres >= end * (stage === undefined ? 1 : stage === rule.gone ? 1 - hold : 1 + hold)) { stage = rule.gone; return; }
      reachOf[0] = metres;
      stage = stageIn(rows, stage, reachOf, camera, height);
      if (stage !== rule.gone) hidden = coveredByBuildings(camera, room);
    },
    dispose() {
      for (const mesh of meshes) { mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose();
    },
  };
}
