// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
// 게임의 전차 모형(game-mode/src/tank/hull.js)을 브라우저 없이 그린다. 면은 모형 그대로, 색은 재질의 값 그대로 쓰고 빛만 아이콘에 맞춘다.
import { registerHooks } from 'node:module';

const stub = source => 'data:text/javascript,' + encodeURIComponent(source);
registerHooks({ resolve(name, context, next) {
  if (/compat\/three\.js$/.test(name)) return next('three', { ...context, parentURL: new URL('../../game-mode/src/main.js', import.meta.url).href });
  if (/\/scene\.js$/.test(name) && context.parentURL?.includes('/tank/')) return { url: stub('export const scene = { add() {}, remove() {} };'), shortCircuit: true };
  return next(name, context);
} });
// 재질의 무늬를 그리는 캔버스는 쓰지 않는다. 같은 크기의 빈 그림을 준다.
const picture = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
globalThis.document ??= { getElementById: () => ({ appendChild() {} }), createElement() {
  const canvas = { width: 1, height: 1, style: {}, append() {}, appendChild() {} };
  const context = new Proxy({}, { get: (target, key) => target[key] ?? (key === 'getImageData' ? (_x, _y, w, h) => picture(w, h) : key === 'createImageData' ? picture : /Gradient$/.test(key) ? () => ({ addColorStop() {} }) : () => ({ width: 0 })), set: (target, key, value) => { target[key] = value; return true; } });
  canvas.getContext = () => context;
  return canvas;
} };

const THREE = await import('three');
await import('../../game-mode/src/field/player-state.js');
const { configurePlayerScene } = await import('../../game-mode/src/tank/scene-port.js');
configurePlayerScene({ attach() {}, detach() {} });
const hull = await import('../../game-mode/src/tank/hull.js');
const materials = await import('../../game-mode/src/tank/materials.js');
const { turnTracks } = await import('../../game-mode/src/tank/tracks.js');
turnTracks({ vL: 0, vR: 0 }, 0);

const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const srgb = value => value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055;
const hex = value => [value >> 16 & 255, value >> 8 & 255, value & 255].map(part => linear(part / 255));
// 무늬로 칠하는 재질의 바탕색. 무늬를 그리는 코드가 처음 까는 색이다(textures/armor-pbr.js, tank/materials.js).
const grounds = new Map([[materials.armorMat, 0x3b3f3c], [materials.appliqueMat, 0x4b514c], [materials.trackBandMatL, 0x34373b], [materials.trackBandMatR, 0x34373b]]);

/** 보이는 면을 모두 세계 좌표의 삼각형으로 편다. */
export function triangles({ yaw = 0, pitch = 0 } = {}) {
  hull.turretYaw.rotation.y = yaw; hull.gunPitch.rotation.x = -pitch;
  hull.tankRoot.updateMatrixWorld(true);
  const out = { position: [], normal: [], color: [], glow: [], shine: [] };
  const v = new THREE.Vector3(), n = new THREE.Vector3(), world = new THREE.Matrix4(), turn = new THREE.Matrix3(), one = new THREE.Matrix4();
  hull.tankRoot.traverseVisible(mesh => {
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.transparent || mesh.material.blending === THREE.AdditiveBlending) return;
    const { geometry, material } = mesh, at = geometry.attributes.position, up = geometry.attributes.normal, order = geometry.index;
    const c = grounds.has(material) ? hex(grounds.get(material)) : hex(material.color.getHex()), glow = material.isMeshBasicMaterial && material.color.getHex() > 0x101010 ? 1 : 0;
    for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      world.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, one); world.multiply(one); }
      turn.getNormalMatrix(world);
      for (let i = 0, count = order ? order.count : at.count; i < count; i++) {
        const k = order ? order.getX(i) : i;
        v.fromBufferAttribute(at, k).applyMatrix4(world); n.fromBufferAttribute(up, k).applyMatrix3(turn).normalize();
        out.position.push(v.x, v.y, v.z); out.normal.push(n.x, n.y, n.z);
        if (i % 3 === 0) { out.color.push(...c); out.glow.push(glow); out.shine.push(1 - (material.roughness ?? 1)); }
      }
    }
  });
  return out;
}

/** 삼각형을 깊이순으로 찍는다. `project` 는 세계 좌표를 [x, y, 깊이, 1/w] 로 바꾼다. */
function raster(shape, size, project, each) {
  const depth = new Float32Array(size * size).fill(Infinity), { position: p } = shape, a = [0, 0, 0, 1], b = [0, 0, 0, 1], c = [0, 0, 0, 1];
  for (let t = 0; t * 9 < p.length; t++) {
    project(p[t * 9], p[t * 9 + 1], p[t * 9 + 2], a); project(p[t * 9 + 3], p[t * 9 + 4], p[t * 9 + 5], b); project(p[t * 9 + 6], p[t * 9 + 7], p[t * 9 + 8], c);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5;
      let u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, s = 1 - u - w;
      if (u < 0 || w < 0 || s < 0) continue;
      const z = u * a[2] + w * b[2] + s * c[2];
      if (z >= depth[y * size + x]) continue;
      depth[y * size + x] = z;
      if (each) { u *= a[3]; w *= b[3]; s *= c[3]; const sum = u + w + s; each(y * size + x, t, u / sum, w / sum, s / sum); }
    }
  }
  return depth;
}

const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** `size` 화소의 투명 바탕 그림(RGBA). `floor(x, z)` 는 바닥 한 점의 색(없으면 투명), `zoom` 과 `middle` 은 화면에서의 크기와 자리다. */
export function drawTank({ size, from, at, fov, ortho, up = [0, 1, 0], sun, sunColor, sky, earth, rim, rimColor, lift = 1, gain = 1, shadowSize = 3000, floor, turret, pitch, zoom = 1, middle = [.5, .5] }) {
  const shape = triangles({ yaw: turret, pitch }), aim = unit(at.map((v, i) => v - from[i])), right = unit(cross(aim, up)), top = cross(right, aim), scale = zoom * (ortho ? size / 2 / ortho : size / 2 / Math.tan(fov * Math.PI / 360)), cx = middle[0] * size, cy = middle[1] * size;
  const project = (x, y, z, out) => { const d = [x - from[0], y - from[1], z - from[2]], far = dot(d, aim), w = ortho ? 1 : 1 / far; out[0] = cx + dot(d, right) * scale * w; out[1] = cy - dot(d, top) * scale * w; out[2] = ortho ? far : -w; out[3] = w; };
  const hit = new Int32Array(size * size).fill(-1), place = new Float32Array(size * size * 3), facing = new Float32Array(size * size * 3), { position: p, normal: n } = shape;
  raster(shape, size, project, (i, t, u, v, w) => { hit[i] = t; for (let k = 0; k < 3; k++) { place[i * 3 + k] = u * p[t * 9 + k] + v * p[t * 9 + 3 + k] + w * p[t * 9 + 6 + k]; facing[i * 3 + k] = u * n[t * 9 + k] + v * n[t * 9 + 3 + k] + w * n[t * 9 + 6 + k]; } });
  const L = unit(sun), R = unit(rim), lr = unit(cross([0, 1, 0], L)), lt = cross(L, lr), reach = 14, fit = shadowSize / 2 / reach;
  const light = (x, y, z, out) => { out[0] = shadowSize / 2 + (x * lr[0] + y * lr[1] + z * lr[2]) * fit; out[1] = shadowSize / 2 - (x * lt[0] + y * lt[1] + z * lt[2]) * fit; out[2] = -(x * L[0] + y * L[1] + z * L[2]); out[3] = 1; };
  const shade = raster(shape, shadowSize, light), spot = [0, 0, 0, 1];
  const lit = (x, y, z, bias) => { light(x, y, z, spot); let sum = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const sx = Math.round(spot[0]) + dx * 2, sy = Math.round(spot[1]) + dy * 2; sum += sx < 0 || sy < 0 || sx >= shadowSize || sy >= shadowSize || shade[sy * shadowSize + sx] > spot[2] - bias ? 1 : 0; } return sum / 25; };
  const out = Buffer.alloc(size * size * 4), N = [0, 0, 0], step = Math.max(1, Math.round(size / 1500));
  const tone = v => { v *= gain; return Math.min(1, Math.max(0, (v * (2.51 * v + .03)) / (v * (2.43 * v + .59) + .14))); };
  for (let i = 0; i < hit.length; i++) {
    const t = hit[i], X = i % size, Y = i / size | 0;
    if (t < 0) {
      if (!floor) continue;
      const ray = [0, 1, 2].map(k => aim[k] * scale + right[k] * (X + .5 - cx) - top[k] * (Y + .5 - cy)), far = -from[1] / ray[1];
      if (far <= 0) continue;
      const wx = from[0] + ray[0] * far, wz = from[2] + ray[2] * far, paint = floor(wx, wz);
      if (!paint) continue;
      const shadow = lit(wx, .01, wz, .05);
      for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(255 * srgb(linear(paint[k] / 255) * (.3 + .7 * shadow)));
      out[i * 4 + 3] = 255;
      continue;
    }
    const x = place[i * 3], y = place[i * 3 + 1], z = place[i * 3 + 2], l = Math.hypot(facing[i * 3], facing[i * 3 + 1], facing[i * 3 + 2]) || 1;
    const V = unit(ortho ? aim.map(v => -v) : [from[0] - x, from[1] - y, from[2] - z]);
    for (let k = 0; k < 3; k++) N[k] = facing[i * 3 + k] / l;
    if (dot(N, V) < 0) for (let k = 0; k < 3; k++) N[k] = -N[k];
    const sunny = Math.max(0, dot(N, L)), seen = sunny > 0 ? lit(x, y, z, .06) : 0, high = N[1] * .5 + .5, edge = Math.max(0, dot(N, R)) * (1 - Math.max(0, dot(N, V))) ** 3;
    const H = unit([L[0] + V[0], L[1] + V[1], L[2] + V[2]]), shine = shape.shine[t], spec = Math.max(0, dot(N, H)) ** (12 + 70 * shine) * (.12 + shine) * seen;
    // 낮은 곳과 겹친 틈은 하늘빛을 덜 받는다.
    let open = 0, looks = 0;
    for (const [dx, dy] of [[9, 0], [-9, 0], [0, 9], [0, -9], [6, 6], [-6, 6], [6, -6], [-6, -6], [20, 0], [-20, 0], [0, 20], [0, -20]]) {
      const qx = X + dx * step, qy = Y + dy * step; if (qx < 0 || qy < 0 || qx >= size || qy >= size) continue;
      const q = qy * size + qx; looks++; if (hit[q] < 0) continue;
      const d = [place[q * 3] - x, place[q * 3 + 1] - y, place[q * 3 + 2] - z], far = Math.hypot(...d); if (far > .01 && far < 2.2) open += Math.max(0, dot(d, N) / far - .12) * (1 - far / 2.2);
    }
    const shut = 1 - Math.min(.85, looks ? open / looks * 4.2 : 0);
    for (let k = 0; k < 3; k++) {
      const base = shape.color[t * 3 + k] * lift;
      const value = shape.glow[t] ? shape.color[t * 3 + k] * 1.6 : base * (sunColor[k] * sunny * seen + (sky[k] * high + earth[k] * (1 - high)) * shut) + sunColor[k] * spec * .5 + rimColor[k] * edge * shut * (.25 + base * 6);
      out[i * 4 + k] = Math.round(255 * srgb(tone(value)));
    }
    out[i * 4 + 3] = 255;
  }
  return { data: out, size, hit };
}
