// 정본: [광고 그림과 텍스처](../../SKY-ADS-CANON.md#광고-그림과-텍스처)
// 광고의 면 넷과 견인줄이 셰이더 하나를, 기체와 지상 광고판의 몸체가 셰이더 하나를 함께 쓰는지 three.js 가 실제로 고른 수로 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { bannerPanel } from './ads/catalog.js';
import { towedBanner } from './ads/cloth.js';
import { neverFaded } from './ads/face-paint.js';
import { panelMaterial } from './ads/ground.js';
import { airshipSkin } from './ads/sky.js';
import { cameraOcclusion } from './world-real/occlusion.js';

const { standard } = THREE.ShaderLib;
function written(material) {
  const shader = { uniforms: {}, vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}
function painted(cover) {
  const banner = towedBanner({ sheets: null, size: bannerPanel, cover }), skin = airshipSkin(null, undefined, cover), body = values => new THREE.MeshStandardMaterial({ vertexColors: true, ...values });
  const flat = panelMaterial(null), cloth = panelMaterial(null, true), ground = body({ roughness: .55, metalness: .35 }), sky = body({ roughness: .62, metalness: .1 });
  cover?.prepare([flat, cloth, ground]);
  neverFaded(cover, [sky]);
  return { banner, skin, sky: [skin.paint, ...banner.group.children.map(({ material }) => material), sky], faces: [flat, cloth, skin.paint, ...banner.group.children.map(({ material }) => material)], bodies: [ground, sky] };
}

test('광고 재질 일곱이 셰이더 둘을 쓴다: 이름만 같은 것이 아니라 글이 같다', () => {
  for (const cover of [undefined, cameraOcclusion(new THREE.MeshStandardMaterial())]) {
    const { banner, skin, faces, bodies } = painted(cover);
    for (const list of [faces, bodies]) {
      const [first, ...rest] = list, { vertexShader, fragmentShader } = written(first);
      for (const material of rest) {
        const own = written(material);
        assert.equal(own.vertexShader, vertexShader, material.name); assert.equal(own.fragmentShader, fragmentShader, material.name);
        assert.equal(material.customProgramCacheKey(), first.customProgramCacheKey(), material.name);
      }
    }
    const gl = makeGl(), renderer = new THREE.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 2, .5, 500);
    const shape = new THREE.BoxGeometry(), tones = new Float32Array(shape.attributes.position.count * 3).fill(1);
    shape.setAttribute('color', new THREE.BufferAttribute(tones, 3));
    scene.add(new THREE.DirectionalLight());
    camera.position.z = 20;
    // 경계의 시험이 아니므로 도형은 모두 카메라 앞의 상자다.
    for (const material of [...faces, ...bodies]) scene.add(new THREE.InstancedMesh(material.vertexColors ? shape : skin.face, material, 1));
    renderer.render(scene, camera);
    assert.equal(renderer.info.programs.length, 2);
    banner.dispose();
  }
});

test('하늘의 광고는 전차의 시선에 걸려도 옅어지지 않고, 지상의 광고는 앞처럼 옅어진다', () => {
  const cover = cameraOcclusion(new THREE.MeshStandardMaterial()), { sky, faces: [flat, cloth], bodies: [ground] } = painted(cover);
  cover.frame(new THREE.PerspectiveCamera(), new THREE.Vector3(0, 0, -30), 1);
  for (const material of [flat, cloth, ground]) assert.equal(written(material).uniforms.coverOn.value, true);
  for (const material of sky) assert.equal(written(material).uniforms.coverOn.value, false, material.name);
});

test('면마다 유니폼은 따로다: 지상의 빛과 시각을 바꿔도 하늘의 면이 바뀌지 않는다', () => {
  const { faces: [flat, cloth, airship, banner, cord] } = painted(), glows = [airship, banner, cord].map(material => written(material).uniforms.adGlow.value.toArray());
  for (const { userData } of [flat, cloth]) userData.glow.set(.9, .9, .9, .9);
  cloth.userData.time.value = 9;
  assert.deepEqual([airship, banner, cord].map(material => written(material).uniforms.adGlow.value.toArray()), glows);
  assert.equal(written(cloth).uniforms.adTime.value, 9);
  assert.equal(new Set([flat, airship, banner].map(({ userData }) => userData.number)).size, 3);
});
