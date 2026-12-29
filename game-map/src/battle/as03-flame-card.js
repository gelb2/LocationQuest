// 정본: [정밀공습](../../../design/BATTLE-CANON.md#정밀공습) · [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 기체가 완전한 그림판 단계일 때 3D 배기 원뿔을 대신하는 정점색 2D 그림판. 원본 네 원뿔의 끝과 밑면 원주를 카메라를 마주 보는 한 평면에 투영한다.
import * as T from 'three';
import { flameBranches, flameLayers, flameOffsetY } from './as03-geometry.js';

const { PI, abs, asin, cos, hypot, max, min, sin } = Math, TAU = PI * 2;
const sides = 8, cones = flameBranches.length * flameLayers.length, vertices = cones * sides, triangles = cones * (sides - 2);
const inv = new T.Matrix4(), cam = new T.Vector3();

/** AS-03 배기 불꽃의 2D 그림판 한 메시. 기존 `glows.flame` 재질을 그대로 쓰고, 매 프레임 새 객체 없이 정점 위치와 경계만 갱신한다. */
export function makeAS03FlameCard(material, scale) {
  const positions = new Float32Array(vertices * 3), colors = new Float32Array(vertices * 3), indices = new Uint16Array(triangles * 3);
  let ci = 0, ii = 0;
  for (let bi = 0; bi < flameBranches.length; bi++) {
    for (let li = 0; li < flameLayers.length; li++) {
      const { hue, share } = flameLayers[li];
      const r = (hue >> 16 & 255) / 255 * share, g = (hue >> 8 & 255) / 255 * share, b = (hue & 255) / 255 * share;
      const base = (bi * flameLayers.length + li) * sides;
      for (let k = 0; k < sides; k++) { colors[ci++] = r; colors[ci++] = g; colors[ci++] = b; }
      for (let k = 0; k < sides - 2; k++) { indices[ii++] = base; indices[ii++] = base + k + 1; indices[ii++] = base + k + 2; }
    }
  }

  const posAttr = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.boundingBox = new T.Box3();
  geometry.boundingSphere = new T.Sphere();

  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Impostor as03 flame';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = true;
  mesh.visible = false;

  const y0 = flameOffsetY * scale;
  const xs = flameBranches.map(x => -x * scale);
  const specs = flameLayers.map(({ radius, long }) => ({ r: radius * scale, l: long * scale }));
  let currentStretch = 1, lastVx = NaN, lastVy = NaN, lastVz = NaN, lastStretch = NaN;

  function project(vx, vy, vz, stretch) {
    const len = hypot(vx, vy, vz);
    if (len < 1e-6) { vx = 0; vy = 0; vz = 1; } else { vx /= len; vy /= len; vz /= len; }
    // 기체 뒤쪽(−Z)을 시선에 수직인 면으로 옮긴다. 시선이 Z축과 겹치면 Y축을 쓴다.
    const px = vx * vz, py = vy * vz, pz = vz * vz - 1;
    const sinA = hypot(px, py, pz), cosA = abs(vz);
    let ax, ay, az, ux, uy, uz;
    if (sinA > 1e-5) {
      ax = px / sinA; ay = py / sinA; az = pz / sinA;
      ux = vy * az - vz * ay; uy = vz * ax - vx * az; uz = vx * ay - vy * ax;
    } else {
      const ry = 1 - vy * vy, rx = -vx * vy, rz = -vz * vy, rLen = hypot(rx, ry, rz) || 1;
      ax = rx / rLen; ay = ry / rLen; az = rz / rLen;
      ux = vy * az - vz * ay; uy = vz * ax - vx * az; uz = vx * ay - vy * ax;
    }
    let at = 0;
    for (let bi = 0; bi < xs.length; bi++) {
      const bx = xs[bi], dot = bx * vx;
      const cx = bx - dot * vx, cy = y0 - dot * vy, cz = -dot * vz;
      for (let li = 0; li < specs.length; li++) {
        const { r, l } = specs[li], h = l * stretch * sinA, b = r * cosA;
        // 옆에서 보면 끝점과 밑면의 접점을 잇는다. 끝이 밑면에 가리면 타원만 남는다.
        if (h > b + 1e-5) {
          positions[at++] = cx + h * ax; positions[at++] = cy + h * ay; positions[at++] = cz + h * az;
          const phiT = asin(min(1, b / h)), step = (PI + 2 * phiT) / (sides - 2);
          for (let k = 0; k < sides - 1; k++) {
            const phi = phiT - k * step, lx = r * cos(phi), ly = b * sin(phi);
            positions[at++] = cx + lx * ux + ly * ax;
            positions[at++] = cy + lx * uy + ly * ay;
            positions[at++] = cz + lx * uz + ly * az;
          }
        } else {
          const step = TAU / sides;
          for (let k = 0; k < sides; k++) {
            const phi = PI / 2 - k * step, lx = r * cos(phi), ly = b * sin(phi);
            positions[at++] = cx + lx * ux + ly * ax;
            positions[at++] = cy + lx * uy + ly * ay;
            positions[at++] = cz + lx * uz + ly * az;
          }
        }
      }
    }
    posAttr.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }

  function update(camera, stretch = currentStretch) {
    const pull = max(1e-4, stretch);
    currentStretch = pull;
    if (!camera) return;
    inv.copy(mesh.matrixWorld).invert();
    cam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
    const vx = cam.x, vy = cam.y - y0, vz = cam.z;
    if (vx === lastVx && vy === lastVy && vz === lastVz && pull === lastStretch) return;
    lastVx = vx; lastVy = vy; lastVz = vz; lastStretch = pull;
    project(vx, vy, vz, pull);
  }

  project(0, 1, 0, 1);
  mesh.onBeforeRender = (_renderer, _scene, camera) => update(camera, currentStretch);

  return {
    mesh, geometry,
    setStretch(value) { currentStretch = max(1e-4, value); },
    update,
    dispose() { geometry.dispose(); },
  };
}
