// 정본: [노출 기준](../../../SKY-ADS-CANON.md#노출-기준)
// 노출 판정 그리기: 광고 판만 판마다 다른 색으로 작은 대상(화면의 절반)에 그리고, 지도가 그린 깊이보다 5cm 넘게 뒤인 조각은 버린다.
// 하늘 광고와 지상 광고판이 같은 판정 하나를 쓴다. 한 번에 판 12장까지(색 번호 20단계).
import * as THREE from 'three';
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
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  const corner = new THREE.Vector3(), color = new THREE.Color();
  let mask, maskKey;
  // 지도 위에 얹힌 화면 요소(버튼·패널)가 가린 픽셀. 화면 크기가 바뀔 때만 다시 본다.
  function uiMask(width, height) {
    const canvas = renderer.domElement, box = boxOf(canvas), key = [width, height, box.left, box.top, box.width, box.height, scrollY].join();
    if (key === maskKey) return mask;
    mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const top = elementAt(box.left + (x + .5) / width * box.width, box.top + (1 - (y + .5) / height) * box.height);
      if (!top || top === canvas || top.closest('.render-measure')) continue;
      for (let dy = 0; dy < 2 && y + dy < height; dy++) for (let dx = 0; dx < 2 && x + dx < width; dx++) mask[(y + dy) * width + x + dx] = 1;
    }
    maskKey = key;
    return mask;
  }
  /** 판 목록(world 행렬과 크기)의 보인 몫을 잰다. 결과는 판마다 { screenShare, creativeShare, angleDegrees }. */
  async function run(panels, camera, depthTexture) {
    // 판정은 앞 판정의 읽기가 끝난 뒤 아무 때나 돈다. 화면 크기가 바뀌면 지도의 깊이 그림이 지워지고 다음 프레임이 다시 만든다. 그 사이에 읽으면
    // 여기서 만든 빈 그림이 지도의 깊이 자리에 남아 장면이 사라지므로, 지도가 다시 그리기 전에는 보이지 않은 것으로 답한다.
    if (!renderer.properties.get(depthTexture).__webglTexture) return panels.map(() => ({ screenShare: 0, creativeShare: 0, angleDegrees: 90 }));
    const canvas = renderer.domElement, width = Math.max(1, Math.round(canvas.clientWidth / 2)), height = Math.max(1, Math.round(canvas.clientHeight / 2));
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const positions = [], ids = [], index = [];
    panels.forEach(({ matrix, size: [w, h] }, id) => {
      const start = positions.length / 3;
      for (const [x, y] of [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]) {
        corner.set(x, y, 0).applyMatrix4(matrix);
        positions.push(corner.x, corner.y, corner.z);
        ids.push(id);
      }
      index.push(start, start + 1, start + 2, start, start + 2, start + 3);
    });
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mesh.geometry.setAttribute('adId', new THREE.Float32BufferAttribute(ids, 1));
    mesh.geometry.setIndex(index);
    Object.assign(material.uniforms.depthMap, { value: depthTexture });
    material.uniforms.size.value.set(width, height);
    material.uniforms.near.value = camera.near;
    material.uniforms.far.value = camera.far;
    const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear, clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(color);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.autoClear = false;
    renderer.render(mesh, camera);
    renderer.autoClear = autoClear;
    renderer.setClearColor(color, clearAlpha);
    renderer.setRenderTarget(previous);
    const pixels = new Uint8Array(width * height * 4);
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    const covered = uiMask(width, height), counts = new Array(panels.length).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      const red = pixels[i];
      if (!red || covered[i / 4]) continue;
      const id = Math.round(red / 20) - 1;
      if (id >= 0 && id < counts.length) counts[id]++;
    }
    return panels.map(({ matrix, size: [w, h] }, id) => {
      const centre = new THREE.Vector3().setFromMatrixPosition(matrix), normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
      const angleDegrees = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(normal.dot(camera.position.clone().sub(centre).normalize()), -1, 1)));
      const p = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => corner.set(x, y, 0).applyMatrix4(matrix).project(camera).clone());
      const behind = angleDegrees >= 90 || p.some(q => q.z < -1 || q.z > 1);
      const area = behind ? 0 : Math.abs(p.reduce((sum, q, i) => sum + q.x * p[(i + 1) % 4].y - p[(i + 1) % 4].x * q.y, 0)) / 8;
      const screenShare = counts[id] / (width * height);
      return { screenShare, creativeShare: area ? Math.min(1, screenShare / area) : 0, angleDegrees };
    });
  }
  // 그림 대상 하나를 같이 쓰므로 판정은 한 번에 하나씩 차례로 돈다.
  let queue = Promise.resolve();
  const measure = (...args) => {
    const next = queue.then(() => run(...args));
    queue = next.catch(() => {});
    return next;
  };
  return { measure, mesh, dispose() { target.dispose(); material.dispose(); mesh.geometry.dispose(); } };
}

