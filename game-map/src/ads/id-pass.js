// 정본: [노출 기준](../../../SKY-ADS-CANON.md#노출-기준)
// 노출 판정 그리기: 광고 판만 판마다 다른 색으로 작은 대상(화면의 절반)에 그리고, 지도가 그린 깊이보다 5cm 넘게 뒤인 조각은 버린다.
// 하늘 광고와 지상 광고판이 같은 판정 하나를 쓴다. 한 번에 판 12장까지(색 번호 20단계).
import * as THREE from 'three';
import { weaveFor } from './weave.js';
import { boxOf, elementAt } from '../../../game-mode/src/landscape.js';

export const maxPanels = 12;

const idVertex = 'attribute float adId; varying float vId; void main() { vId = adId; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const idFragment = `uniform sampler2D depthMap; uniform vec2 size; uniform float near, far; varying float vId;
float linear(float d) { return near * far / (far - d * (far - near)); }
void main() {
  if (linear(gl_FragCoord.z) > linear(texture2D(depthMap, gl_FragCoord.xy / size).r) + .05) discard;
  gl_FragColor = vec4((vId + 1.) * 20. / 255., 0., 0., 1.);
}`;

export function idPass(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const material = new THREE.ShaderMaterial({ vertexShader: idVertex, fragmentShader: idFragment, toneMapped: false,
    uniforms: { depthMap: { value: null }, size: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 2 } } });
  // 판 열두 장의 꼭짓점과 결과를 한 번 만들어 다시 쓴다. 판정이 전투 중에도 200ms마다 돈다.
  const geometry = new THREE.BufferGeometry(), positions = new Float32Array(maxPanels * 12), ids = new Float32Array(maxPanels * 4), index = new Uint16Array(maxPanels * 6);
  for (let k = 0; k < maxPanels; k++) { ids.fill(k, k * 4, k * 4 + 4); index.set([0, 1, 2, 0, 2, 3].map(v => v + k * 4), k * 6); }
  const place = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', place);
  geometry.setAttribute('adId', new THREE.BufferAttribute(ids, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(geometry, material);
  const room = new THREE.Box3();
  geometry.boundingSphere = new THREE.Sphere();
  const corner = new THREE.Vector3(), centre = new THREE.Vector3(), normal = new THREE.Vector3(), color = new THREE.Color();
  const angles = new Float32Array(maxPanels), areas = new Float32Array(maxPanels), counts = new Uint32Array(maxPanels), projected = new Float32Array(8);
  const results = Array.from({ length: maxPanels }, () => ({ screenShare: 0, creativeShare: 0, angleDegrees: 90 }));
  const nothing = () => { for (const result of results) { result.screenShare = result.creativeShare = 0; result.angleDegrees = 90; } return results; };
  let pixels = new Uint8Array(0), mask = new Uint8Array(0), maskKey;
  // 지도 위에 얹힌 화면 요소(버튼·패널)가 가린 픽셀. 광고가 그려진 칸(4×4픽셀)만 묻고, 한 번에 `askMost`칸까지 묻는다.
  // 아직 묻지 않은 칸은 가려진 것으로 센다. 연속 2초를 채우는 동안(열 번) 칸을 모두 묻게 된다. 화면 크기나 모드가 바뀌면 다시 묻는다.
  const askMost = 400, cell = 4;
  let asked = 0, box, columns = 0;
  function uiCovers(pixel, width, height) {
    const x = pixel % width, y = (pixel - x) / width, at = Math.floor(y / cell) * columns + Math.floor(x / cell);
    if (!mask[at]) {
      if (asked >= askMost) return true;
      asked++;
      const top = elementAt(box.left + (Math.floor(x / cell) + .5) * cell / width * box.width, box.top + (1 - (Math.floor(y / cell) + .5) * cell / height) * box.height);
      mask[at] = !top || top === renderer.domElement || top.closest('.render-measure') ? 1 : 2;
    }
    return mask[at] === 2;
  }
  /** 판 목록(world 행렬과 크기) 앞 `count`장의 보인 몫을 잰다. 결과는 판마다 { screenShare, creativeShare, angleDegrees }이고 다음 판정이 다시 쓴다. */
  async function run(panels, count, camera, depthTexture) {
    // 판정은 앞 판정의 읽기가 끝난 뒤 아무 때나 돈다. 화면 크기가 바뀌면 지도의 깊이 그림이 지워지고 다음 프레임이 다시 만든다. 그 사이에 읽으면
    // 여기서 만든 빈 그림이 지도의 깊이 자리에 남아 장면이 사라지므로, 지도가 다시 그리기 전에는 보이지 않은 것으로 답한다.
    if (!renderer.properties.get(depthTexture).__webglTexture) return nothing();
    const canvas = renderer.domElement, width = Math.max(1, Math.round(canvas.clientWidth / 2)), height = Math.max(1, Math.round(canvas.clientHeight / 2)), size = width * height;
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    if (pixels.length !== size * 4) pixels = new Uint8Array(size * 4);
    room.makeEmpty();
    for (let k = 0; k < count; k++) {
      const { matrix, size: [w, h] } = panels[k];
      let behind = false;
      for (let c = 0; c < 4; c++) {
        corner.set((c === 1 || c === 2 ? w : -w) / 2, (c > 1 ? h : -h) / 2, 0).applyMatrix4(matrix).toArray(positions, (k * 4 + c) * 3);
        room.expandByPoint(corner);
        corner.project(camera);
        projected[c * 2] = corner.x; projected[c * 2 + 1] = corner.y;
        behind ||= corner.z < -1 || corner.z > 1;
      }
      centre.setFromMatrixPosition(matrix);
      normal.set(0, 0, 1).transformDirection(matrix);
      angles[k] = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(normal.dot(corner.copy(camera.position).sub(centre).normalize()), -1, 1)));
      let area = 0;
      for (let c = 0; c < 8; c += 2) { const d = (c + 2) % 8; area += projected[c] * projected[d + 1] - projected[d] * projected[c + 1]; }
      areas[k] = behind || angles[k] >= 90 ? 0 : Math.abs(area) / 8;
      counts[k] = 0;
    }
    place.needsUpdate = true;
    room.getBoundingSphere(geometry.boundingSphere);
    geometry.setDrawRange(0, count * 6);
    material.uniforms.depthMap.value = depthTexture;
    material.uniforms.size.value.set(width, height);
    material.uniforms.near.value = camera.near;
    material.uniforms.far.value = camera.far;
    const previous = renderer.getRenderTarget(), { autoClear } = renderer, clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(color);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.autoClear = false;
    renderer.render(mesh, camera);
    renderer.autoClear = autoClear;
    renderer.setClearColor(color, clearAlpha);
    renderer.setRenderTarget(previous);
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    box = boxOf(canvas);
    const key = [width, height, box.left, box.top, box.width, box.height, scrollY].join();
    if (key !== maskKey) {
      maskKey = key;
      columns = Math.ceil(width / cell);
      const cells = columns * Math.ceil(height / cell);
      if (mask.length === cells) mask.fill(0); else mask = new Uint8Array(cells);
    }
    asked = 0;
    for (let i = 0, at = 0; i < size; i++, at += 4) {
      const red = pixels[at];
      if (!red) continue;
      const k = Math.round(red / 20) - 1;
      if (k >= 0 && k < count && !uiCovers(i, width, height)) counts[k]++;
    }
    for (let k = 0; k < count; k++) {
      const result = results[k];
      result.screenShare = counts[k] / size;
      result.creativeShare = areas[k] ? Math.min(1, result.screenShare / areas[k]) : 0;
      result.angleDegrees = angles[k];
    }
    return results;
  }
  // 그림 대상 하나를 같이 쓰므로 판정은 한 번에 하나씩 차례로 돈다.
  let queue = Promise.resolve();
  const measure = (...args) => {
    const next = queue.then(() => run(...args));
    queue = next.catch(() => {});
    return next;
  };
  /** 지도 위에 얹힌 화면 요소가 달라졌다(전투를 열거나 닫을 때). */
  const forget = () => { maskKey = undefined; };
  /** 로딩에서 셰이더를 판정이 그리는 대상에 맞춰 엮는다. */
  const weave = () => weaveFor(renderer, target, mesh);
  return { weave, measure, forget, dispose() { target.dispose(); material.dispose(); geometry.dispose(); } };
}
