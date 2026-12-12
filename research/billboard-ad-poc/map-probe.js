// 정본: [광고판 연동 기록](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md#실제-지도-측정)
// 실제 LocationQuest 지도(?measure=1)에 주입하는 시험 코드. 운영 코드는 고치지 않는다.
// 지도 번들의 장면 객체 생성자로 광고판을 만들고, 이 파일과 같은 곳에서 받은 three는 계산(레이캐스트·투영)에만 쓴다.
import * as M from './three.module.js';

const limits = { screenShare: .015, creativeShare: .5, angleDegrees: 55, imageMs: 1000 };
// 쉘터 광고 상자 앞뒤 면: bus-stops.js의 `both(1.97, .082, { at: [1.18, -1.58], size: [.98, 1.6] })`.
const faces = [{ x: 2.052 + .004, normal: 1 }, { x: 1.888 - .004, normal: -1 }];
const size = { width: .98, height: 1.6 }, centre = { y: 1.18, z: -1.58 };
const texel = { width: 512, height: 832 };

const scene = window.__scene;
let renderer, camera;
const seen = new Set(), pictures = new Map();
// 지도 화면 합성(film.js)은 장면을 깊이 텍스처가 달린 그림 대상에 먼저 그린다. 그 대상을 카메라별로 기억한다.
scene.onBeforeRender = (r, s, cam, rt) => { renderer = r; seen.add(cam); if (rt?.depthTexture) pictures.set(cam, rt); };

// 번들의 생성자를 장면에 이미 있는 객체에서 꺼낸다.
const sample = {};
scene.traverse(o => {
  if (o.isMesh && !o.isInstancedMesh && !sample.Mesh && o.material?.isMeshStandardMaterial && o.geometry.type === 'BufferGeometry') {
    sample.Mesh = o.constructor;
    sample.Geometry = o.geometry.constructor;
    sample.Attribute = o.geometry.attributes.position.constructor;
    sample.Material = o.material.constructor;
    sample.Group = o.parent.constructor;
  }
  if (o.material?.map?.isCanvasTexture && !sample.Texture) sample.Texture = o.material.map.constructor;
});

const ads = new sample.Group();
ads.name = 'Ad probe';
scene.add(ads);

/** 지금 장면에 있는 쉘터의 광고 면. 조각 그룹의 좌표를 따라 세계 좌표로 바꾼다.
 * 광고 상자 그림(쉘터 안쪽 그림 사각형 다섯 장)은 눈에서 62m 안(bus-stops.js nearRange)만 그려진다.
 * 그 밖의 쉘터는 단순한 모양(farShelter, 400m까지)으로 그려지므로, 두 무리의 쉘터 행렬을 모두 모은다. */
export function shelterFaces() {
  const list = [], instance = new M.Matrix4(), world = new M.Matrix4(), seenAt = new Set();
  const box = geometry => { geometry.computeBoundingBox?.(); return geometry.boundingBox; };
  scene.traverse(o => {
    if (!o.isInstancedMesh || o.material?.name !== 'Bus stops' || !o.count) return;
    // 지도는 가까워질 때 모양을 만든다(detail-range.js). 아직이면 만드는 함수로 크기만 본다.
    let bounds;
    if (typeof o.userData.make === 'function') {
      const probe = o.userData.make();
      bounds = box(probe)?.clone();
      probe.dispose();
    } else if (o.geometry.boundingBox || o.geometry.attributes.position?.array) bounds = box(o.geometry);
    // 쉘터 몸체는 길이 4.24m(x −2.12~2.12), 지붕 높이 2.5m 이상이다. 기둥·화분·사람은 여기에 맞지 않는다.
    if (!bounds || Math.abs(bounds.min.x + 2.12) > .06 || Math.abs(bounds.max.x - 2.12) > .06 || bounds.max.y < 2.4) return;
    o.updateWorldMatrix(true, false);
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, instance);
      world.copy(o.matrixWorld).multiply(instance);
      const key = world.elements.slice(12, 15).map(v => v.toFixed(1)).join();
      if (seenAt.has(key)) continue;
      seenAt.add(key);
      for (const face of faces) {
        const position = new M.Vector3(face.x, centre.y, centre.z).applyMatrix4(world);
        const normal = new M.Vector3(face.normal, 0, 0).transformDirection(world);
        list.push({ position, normal, matrix: world.clone(), face, range: o.userData.range ?? null });
      }
    }
  });
  return list;
}

function viewCamera() {
  const view = window.__view();
  const position = new M.Vector3(...view.position);
  for (const cam of seen) if (cam.position.distanceTo(position) < .01) camera = cam;
  seen.clear();
  return { camera, target: new M.Vector3(...view.target) };
}

function planeGeometry() {
  const geometry = new sample.Geometry(), w = size.width / 2, h = size.height / 2;
  geometry.setAttribute('position', new sample.Attribute(new Float32Array([-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0]), 3));
  geometry.setAttribute('normal', new sample.Attribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geometry.setAttribute('uv', new sample.Attribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeBoundingSphere();
  return geometry;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('소재를 읽지 못했습니다 ' + url));
    image.src = url;
  });
}

function clear() {
  dropIds();
  for (const mesh of [...ads.children]) {
    ads.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
  }
}

/** 카메라가 보는 곳에서 가까운 광고 면 `count`개에 소재를 하나씩 올린다. */
export async function place(count, creativeOrigin) {
  clear();
  const { target } = viewCamera();
  const chosen = shelterFaces().sort((a, b) => a.position.distanceTo(target) - b.position.distanceTo(target)).slice(0, count);
  const started = performance.now();
  for (const [index, face] of chosen.entries()) {
    const image = await loadImage(`${creativeOrigin}/creative.svg?slot=${index}&t=${Date.now()}`);
    const map = new sample.Texture(image);
    map.colorSpace = 'srgb';
    map.generateMipmaps = false;
    map.minFilter = 1006; // LinearFilter
    const material = new sample.Material({ name: 'Ad probe', map, roughness: .72 });
    const mesh = new sample.Mesh(planeGeometry(), material);
    mesh.name = 'Ad probe';
    const turn = new M.Matrix4().makeRotationY(face.face.normal > 0 ? Math.PI / 2 : -Math.PI / 2);
    const local = new M.Matrix4().makeTranslation(face.face.x, centre.y, centre.z).multiply(turn);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(face.matrix).multiply(local);
    mesh.matrixWorld.copy(mesh.matrix);
    mesh.matrixWorldAutoUpdate = false;
    mesh.userData.slot = { index, distance: face.position.distanceTo(target) };
    ads.add(mesh);
  }
  return { placed: chosen.length, loadMs: performance.now() - started,
    distances: chosen.map(face => +face.position.distanceTo(target).toFixed(1)),
    eyeDistances: chosen.map(face => +face.position.distanceTo(new M.Vector3(...window.__view().position)).toFixed(1)),
    textureBytes: chosen.length * texel.width * texel.height * 4 };
}

// 지도는 GPU에 올린 정점 배열을 CPU에서 지운다(webgl-resources.js keepOnGpuOnly). 그래서 레이캐스트 대신
// 작은 화면에 장면을 검게, 광고판을 각자 다른 색으로 그려 보이는 픽셀을 센다(ID 버퍼).
const idScale = .5;
let target, black;
const idMaterials = [];
function idTarget(width, height) {
  if (!target || target.width !== width || target.height !== height) {
    target?.dispose();
    target = new M.WebGLRenderTarget(width, height, { depthBuffer: true, generateMipmaps: false, minFilter: M.NearestFilter, magFilter: M.NearestFilter });
  }
  return target;
}
const idValue = index => (index + 1) * 20;

/** 광고판마다 화면에 투영한 넓이와 각도. */
// 광고 면 크기는 판마다 `userData.size`([가로, 세로] m)로 받는다. 없으면 쉘터 면 크기다.
const halfOf = mesh => (mesh.userData.size ?? [size.width, size.height]).map(v => v / 2);
function projected(mesh, cam) {
  const [w, h] = halfOf(mesh);
  const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new M.Vector3(x, y, 0).applyMatrix4(mesh.matrixWorld));
  const centrePoint = new M.Vector3(0, 0, 0).applyMatrix4(mesh.matrixWorld), normal = new M.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
  const angleDegrees = Math.acos(Math.min(1, Math.max(-1, normal.dot(cam.position.clone().sub(centrePoint).normalize())))) * 180 / Math.PI;
  const p = corners.map(c => c.project(cam));
  if (angleDegrees >= 90 || p.some(q => q.z < -1 || q.z > 1)) return { area: 0, angleDegrees };
  const area = Math.abs(p.reduce((sum, q, i) => sum + q.x * p[(i + 1) % 4].y - p[(i + 1) % 4].x * q.y, 0)) / 2;
  return { area: area / 4, angleDegrees };
}

// 광고판 모두를 한 메쉬(세계 좌표, 판마다 번호)로 합쳐 한 번에 그린다. 판이 바뀔 때만 다시 만든다.
const depthVertex = `attribute float adId; varying float vId;
void main() { vId = adId; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// 광고판 조각의 깊이를 지도 그림의 깊이와 견줘, 앞에 다른 물체가 5cm 넘게 있으면 버린다.
const depthFragment = `uniform sampler2D depthMap; uniform vec2 size; uniform float near, far, ortho; varying float vId;
float linear(float d) { return ortho > .5 ? near + d * (far - near) : near * far / (far - d * (far - near)); }
void main() {
  float scene = texture2D(depthMap, gl_FragCoord.xy / size).r;
  if (linear(gl_FragCoord.z) > linear(scene) + .05) discard;
  gl_FragColor = vec4((vId + 1.) * 20. / 255., 0., 0., 1.);
}`;
let idMesh;
function mergedIds() {
  // 판 목록이 바뀌었거나 움직이는 판(하늘 매체)이 있으면 판정마다 지금 위치로 다시 만든다.
  const key = ads.children.map(mesh => mesh.uuid).join();
  if (idMesh && idMesh.userData.key === key && !ads.children.some(mesh => mesh.userData.moving)) return idMesh;
  dropIds();
  const positions = [], ids = [], index = [], corner = new M.Vector3();
  ads.children.forEach((mesh, id) => {
    const [w, h] = halfOf(mesh);
    const start = positions.length / 3;
    for (const [x, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) {
      corner.set(x, y, 0).applyMatrix4(mesh.matrixWorld);
      positions.push(corner.x, corner.y, corner.z);
      ids.push(id);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  });
  const geometry = new M.BufferGeometry();
  geometry.setAttribute('position', new M.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('adId', new M.Float32BufferAttribute(ids, 1));
  geometry.setIndex(index);
  const material = new M.ShaderMaterial({ vertexShader: depthVertex, fragmentShader: depthFragment, depthTest: true, depthWrite: true, toneMapped: false,
    uniforms: { depthMap: { value: null }, size: { value: new M.Vector2() }, near: { value: 1 }, far: { value: 2 }, ortho: { value: 0 } } });
  idMesh = new M.Mesh(geometry, material);
  idMesh.userData.key = key;
  idMesh.frustumCulled = false;
  return idMesh;
}
function dropIds() {
  idMesh?.geometry.dispose();
  idMesh?.material.dispose();
  idMesh = undefined;
}

// 지도 위에 얹힌 화면 요소(구역 선택, 2D·3D 버튼, 아래 단추 줄)도 광고를 가린다(IAB·MRC 3.2.4 UI 가림).
// 판정 대상 픽셀마다 그 자리 맨 위 요소가 지도 캔버스인지 본다. 계측 표시(.render-measure)는 계측 때만 있어 뺀다.
let uiMask;
function maskFor(width, height) {
  const canvas = renderer.domElement, box = canvas.getBoundingClientRect();
  const key = [width, height, box.left, box.top, box.width, box.height, scrollY].join();
  if (uiMask?.key === key) return uiMask.covered;
  const covered = new Uint8Array(width * height), step = 2;
  for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) {
    const cssX = box.left + (x + .5) / width * box.width, cssY = box.top + (1 - (y + .5) / height) * box.height;
    const top = document.elementFromPoint(cssX, cssY);
    const hidden = top && top !== canvas && !top.closest('.render-measure') ? 1 : 0;
    for (let dy = 0; dy < step && y + dy < height; dy++) for (let dx = 0; dx < step && x + dx < width; dx++) covered[(y + dy) * width + x + dx] = hidden;
  }
  uiMask = { key, covered };
  return covered;
}

function tally(pixels, width, height, cam, started, mode) {
  const counts = new Array(ads.children.length).fill(0), covered = maskFor(width, height);
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i];
    if (!red || covered[i / 4]) continue;
    const index = Math.round(red / 20) - 1;
    if (index >= 0 && index < counts.length && Math.abs(red - idValue(index)) <= 2) counts[index]++;
  }
  const total = width * height;
  const results = ads.children.map((mesh, index) => {
    const { area, angleDegrees } = projected(mesh, cam), screenShare = counts[index] / total;
    const creativeShare = area ? Math.min(1, screenShare / area) : 0;
    return { slot: mesh.userData.slot, visiblePixels: counts[index], projectedShare: area, screenShare, creativeShare, angleDegrees,
      passes: screenShare >= limits.screenShare && creativeShare >= limits.creativeShare && angleDegrees <= limits.angleDegrees };
  });
  return { mode, idPass: [width, height], results };
}

/** 모든 광고판의 시야를 한 번 잰다.
 * `depth`: 지도가 이미 그린 깊이에 광고판만 견준다(장면을 다시 그리지 않는다). 픽셀은 비동기로 읽는다.
 * `scene`: 장면 전체를 검게 한 번 더 그리고 광고판을 색으로 그려 동기로 읽는다(비교용).
 * `ms`는 이 프레임에 쓴 CPU 시간이다. 결과는 `done` 약속으로 받는다. */
export function view({ mode = 'depth' } = {}) {
  const { camera: cam } = viewCamera();
  if (!cam || !renderer) return { error: '카메라를 아직 받지 못했습니다' };
  if (!ads.children.length) return { ms: 0, done: Promise.resolve({ mode, results: [] }) };
  const started = performance.now();
  const canvas = renderer.domElement, width = Math.max(1, Math.round(canvas.clientWidth * idScale)), height = Math.max(1, Math.round(canvas.clientHeight * idScale));
  const rt = idTarget(width, height), picture = pictures.get(cam);
  if (mode === 'depth' && !picture) return { error: '지도 그림의 깊이 텍스처를 받지 못했습니다' };
  const previousTarget = renderer.getRenderTarget(), autoClear = renderer.autoClear, override = scene.overrideMaterial, hook = scene.onBeforeRender, background = scene.background;
  const clearColor = renderer.getClearColor(new M.Color()), clearAlpha = renderer.getClearAlpha(), shadow = renderer.shadowMap.autoUpdate;
  const swapped = ads.children.map(mesh => mesh.material), hidden = [];
  try {
    scene.onBeforeRender = () => {};
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 1);
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    if (mode === 'scene') {
      black ??= new M.MeshBasicMaterial({ color: 0x000000, toneMapped: false, fog: false });
      ads.visible = false;
      // 덮어쓰는 머티리얼은 배경을 바꾸지 않는다. 하늘 배경을 지우지 않으면 그 색을 광고판 번호로 센다.
      scene.background = null;
      scene.overrideMaterial = black;
      renderer.render(scene, cam);
      scene.overrideMaterial = null;
      ads.visible = true;
      ads.children.forEach((mesh, index) => {
        mesh.material = idMaterials[index] ??= new M.MeshBasicMaterial({ color: new M.Color().setRGB(idValue(index) / 255, 0, 0, M.LinearSRGBColorSpace), toneMapped: false, fog: false });
      });
      scene.children.forEach(child => { if (child !== ads && child.visible) { child.visible = false; hidden.push(child); } });
      renderer.render(scene, cam);
    } else {
      const mesh = mergedIds(), { uniforms } = mesh.material;
      uniforms.depthMap.value = picture.depthTexture;
      uniforms.size.value.set(width, height);
      Object.assign(uniforms.near, { value: cam.near });
      Object.assign(uniforms.far, { value: cam.far });
      Object.assign(uniforms.ortho, { value: cam.isOrthographicCamera ? 1 : 0 });
      // 장면이 아니라 이 메쉬 하나만 그린다.
      renderer.render(mesh, cam);
    }
  } finally {
    hidden.forEach(child => { child.visible = true; });
    ads.children.forEach((mesh, index) => { mesh.material = swapped[index]; });
    scene.overrideMaterial = override;
    scene.background = background;
    scene.onBeforeRender = hook;
    renderer.shadowMap.autoUpdate = shadow;
    renderer.setRenderTarget(previousTarget);
    renderer.autoClear = autoClear;
    renderer.setClearColor(clearColor, clearAlpha);
  }
  const pixels = new Uint8Array(width * height * 4);
  if (mode === 'scene') {
    renderer.readRenderTargetPixels(rt, 0, 0, width, height, pixels);
    const ms = performance.now() - started;
    return { ms, done: Promise.resolve(tally(pixels, width, height, cam, started, mode)) };
  }
  const done = renderer.readRenderTargetPixelsAsync(rt, 0, 0, width, height, pixels).then(() => tally(pixels, width, height, cam, started, mode));
  return { ms: performance.now() - started, done };
}

/** 한 번 재고 결과까지 기다린다. */
export async function viewOnce(options) {
  const { ms, done, error } = view(options);
  if (error) return { error };
  return { ms, ...await done };
}

/** 프레임 `frames`개 동안 화면 간격을 모으고, 200ms마다 시야를 잰다(메타모아 SDK 주기). */
export async function frames(count, { viewEvery = 200, mode = 'depth' } = {}) {
  const gaps = [], checks = [];
  let previous, lastView = 0;
  await new Promise(resolve => {
    const step = now => {
      if (previous !== undefined) gaps.push(now - previous);
      previous = now;
      if (ads.children.length && now - lastView >= viewEvery) { lastView = now; checks.push(view({ mode }).ms); }
      if (gaps.length >= count) resolve(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const sorted = [...gaps].sort((a, b) => a - b), q = p => sorted[Math.ceil(sorted.length * p) - 1];
  const checkSorted = [...checks].sort((a, b) => a - b);
  return {
    frames: gaps.length, p50: q(.5), p95: q(.95), p99: q(.99), max: sorted.at(-1),
    viewChecks: checks.length, viewMsMedian: checkSorted[checkSorted.length >> 1] ?? 0, viewMsMax: checkSorted.at(-1) ?? 0,
    render: renderer ? { textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries } : null,
    caption: document.querySelector('.render-measure')?.textContent ?? '',
    heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1e6 : null,
  };
}

export const count = () => ads.children.length;
export { clear, ads, sample, M as math, idValue };

/** 200ms마다 시야를 재며 판마다 기준을 연속으로 채운 시간을 센다. 1초를 넘긴 판은 노출 1건으로 기록한다(정지 광고 기준). */
export async function gate(duration = 2000, every = 200) {
  const started = performance.now(), since = new Map(), fired = new Map(), samples = [];
  while (performance.now() - started < duration) {
    const now = performance.now(), { results = [], error } = await viewOnce();
    if (error) return { error };
    samples.push(results.map(r => r.passes));
    results.forEach((r, index) => {
      if (!r.passes) { since.delete(index); return; }
      if (!since.has(index)) since.set(index, now);
      if (!fired.has(index) && now - since.get(index) >= limits.imageMs) fired.set(index, +(now - started).toFixed(0));
    });
    await new Promise(resolve => setTimeout(resolve, Math.max(0, every - (performance.now() - now))));
  }
  return { checks: samples.length, impressions: [...fired].map(([index, atMs]) => ({ index, atMs })), passing: samples.at(-1) };
}
