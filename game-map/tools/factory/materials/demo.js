// 시연 장면: 건물 한 동을 실제 윤곽·층수로 만들어 근접·거리·모서리 구도로 그린다. render.mjs가 연다.
import * as THREE from 'three';
import { buildLibrary } from '/game-map/src/world-real/factory/material-library.js';
import { specFromRecord } from '/game-map/src/world-real/factory/spec-from-record.js';
import { assembleBuilding, buildChecked } from '/game-map/src/world-real/factory/assemble.js';
import { makeSignAtlas } from '/game-map/src/world-real/factory/signs.js';
import { partsMaterial } from '/game-map/src/world-real/parts.js';
import { detailTexture } from '/game-map/src/world-real/surface-texture.js';
import { faces } from '/game-map/src/world-real/jongno/facade-kit.js';

const query = new URLSearchParams(location.search), key = query.get('b') ?? 'B', view = query.get('view') ?? 'close', light = query.get('light') ?? 'day';
const W = +(query.get('w') ?? 960), H = +(query.get('h') ?? 600);
const five = await (await fetch('five.json')).json();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = light === 'dusk' ? .8 : 1.0;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();

// 하늘 돔: 위는 짙은 파랑, 지평선은 옅은 안개색.
const sky = { day: ['#4f86c6', '#cfdde8', '#e8e2d2'], dusk: ['#3a4f7a', '#e2a272', '#f0c690'] }[light] ?? [];
const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(sky[0]) }, mid: { value: new THREE.Color(sky[1]) }, low: { value: new THREE.Color(sky[2]) } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec3 p; uniform vec3 top, mid, low; void main(){ float h = normalize(p).y; vec3 c = h > 0. ? mix(mid, top, pow(h, .55)) : mix(mid, low, clamp(-h * 4., 0., 1.)); gl_FragColor = vec4(c, 1.); }',
}));
scene.add(dome);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
envScene.add(dome.clone());
const ground = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8b8a84' })); ground.position.y = -1; envScene.add(ground);
scene.environment = pmrem.fromScene(envScene, .02).texture;
scene.fog = new THREE.Fog(sky[1], 140, 560);

const lib = buildLibrary({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const t6 = view === 't6';
const subjectItem = structuredClone(t6 ? { id: 't6-brick', ring: [[-8, -4], [8, -4], [8, 4], [-8, 4], [-8, -4]], holes: [], heightM: 14, floors: 4, use: '공동주택', year: 1995, structure: '벽돌구조', roof: 'flat', settings: { facade: { preset: query.get('preset') ?? 'brick-red', window: 'none' } } } : five[key].item);
const cx = subjectItem.ring.reduce((s, p, i, a) => i < a.length - 1 ? s + p[0] : s, 0) / (subjectItem.ring.length - 1), cz = subjectItem.ring.reduce((s, p, i, a) => i < a.length - 1 ? s + p[1] : s, 0) / (subjectItem.ring.length - 1);
subjectItem.ring = subjectItem.ring.map(([x, z]) => [x - cx, z - cz]);
const names = (subjectItem.shops ?? []).map(([, n]) => n);
const atlas = makeSignAtlas([...names, ...(subjectItem.name ? [subjectItem.name] : [])]);
const props = partsMaterial('Factory props', detailTexture(renderer), [3, 7, 3]);
const spec0 = specFromRecord(subjectItem, lib), checked = buildChecked(spec0, lib, { atlas });
const spec = checked.spec;
const subject = assembleBuilding(spec, lib, { atlas, propsMaterial: props });
scene.add(subject);

// 정면: 가장 긴 변. 그 변의 좌표계에서 이웃 건물, 보도, 차도를 놓는다.
const edges = faces(spec.ring), front = edges.reduce((b, e) => e.length > b.length ? e : b, edges[0]);
const P = (u, d) => [front.a[0] + front.tx * u + front.nx * d, front.a[1] + front.tz * u + front.nz * d];
const neighbours = [];
for (const [index, [from, to, floors, use, year]] of [[-12.5, -2.8, 4, '제2종근린생활시설', 1996], [front.length + 2.8, front.length + 11.5, 3, '단독주택', 1989], [front.length + 11.5 + 2, front.length + 22, 5, '업무시설', 2001], [-24, -12.5 - 1.5, 6, '제1종근린생활시설', 1984]].entries()) {
  const ring = [P(from, 0), P(to, 0), P(to, -14), P(from, -14), P(from, 0)], shifted = ring;
  const item = { id: 'neighbour-' + index + '-' + key, ring: shifted, holes: [], heightM: floors * 3.2 + .6, floors, use, year, structure: '철근콘크리트구조', roof: 'flat', shops: use.startsWith('제') ? [[1, ['세탁소', '약국', '분식'][index % 3]]] : [] };
  const s = specFromRecord(item, lib);
  neighbours.push(assembleBuilding({ ...s, origin: s.origin }, lib, { propsMaterial: props }));
}
if (!t6) neighbours.forEach(g => scene.add(g));

const paving = (size, draw, repeat) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(...repeat); t.anisotropy = 8; return t; };
const sidewalkMap = paving(512, (g, s) => { g.fillStyle = '#9a968d'; g.fillRect(0, 0, s, s); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `hsl(${40 + (x * 7 + y * 13) % 12}, 6%, ${56 + (x * 31 + y * 17) % 9}%)`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122); } for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }, [1, 1]);
const asphaltMap = paving(512, (g, s) => { g.fillStyle = '#4a4b4c'; g.fillRect(0, 0, s, s); for (let i = 0; i < 16000; i++) { const v = 50 + Math.random() * 50 | 0; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }, [1, 1]);
const strip = (u0, u1, d0, d1, material, scaleM) => {
  const pts = [P(u0, d0), P(u1, d0), P(u1, d1), P(u0, d1)], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, 0, z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x / scaleM, z / scaleM]), 2));
  g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
  const normal = g.attributes.normal; if (normal.getY(0) < 0) { g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; scene.add(m);
};
strip(-90, front.length + 90, 0, 4.2, new THREE.MeshStandardMaterial({ map: sidewalkMap, roughness: .9 }), 4.8);
strip(-90, front.length + 90, 4.2, 4.5, new THREE.MeshStandardMaterial({ color: '#b3b1aa', roughness: .85 }), 1);
strip(-90, front.length + 90, 4.5, 18, new THREE.MeshStandardMaterial({ map: asphaltMap, roughness: .93 }), 5);
strip(-90, front.length + 90, 18, 26, new THREE.MeshStandardMaterial({ map: sidewalkMap, roughness: .9 }), 4.8);
strip(-400, front.length + 400, -400, 0, new THREE.MeshStandardMaterial({ color: '#8c8a83', roughness: .95 }), 1);
strip(-400, front.length + 400, 26, 500, new THREE.MeshStandardMaterial({ color: '#8c8a83', roughness: .95 }), 1);
strip(-90, front.length + 90, -60, 0, new THREE.MeshStandardMaterial({ color: '#8c8a83', roughness: .95 }), 1);
for (let u = -60; u < front.length + 60; u += 6) strip(u, u + 3, 11.1, 11.25, new THREE.MeshStandardMaterial({ color: '#d9d4a0', roughness: .8 }), 1);

const sun = new THREE.DirectionalLight(light === 'dusk' ? '#ffb27a' : '#fff1dc', light === 'dusk' ? 2.6 : 3.4);
const mid = P(front.length / 2, 0), fn = [front.nx, 0, front.nz], ft = [front.tx, 0, front.tz];
const side = query.get('side') === 'right' ? -1 : 1;
const dir = t6 ? new THREE.Vector3(fn[0] * .35 + ft[0] * .9 * side, .15, fn[2] * .35 + ft[2] * .9 * side).normalize() : new THREE.Vector3(fn[0] * .6 + ft[0] * .45, light === 'dusk' ? .45 : .95, fn[2] * .6 + ft[2] * .45).normalize();
sun.position.set(mid[0] + dir.x * 140, dir.y * 140, mid[1] + dir.z * 140);
sun.target.position.set(mid[0], 0, mid[1]);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 20, far: 340 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
scene.add(sun, sun.target, new THREE.HemisphereLight(sky[0], '#8b8578', light === 'dusk' ? .5 : .65));

const cam = new THREE.PerspectiveCamera(50, W / H, .2, 1500);
const eye = t6 ? [front.length * .5, 1.5, 1.3] : { close: [front.length * .5 - 2.5, 1.65, 12.5], far: [front.length * .5 + 22, 24, 78], corner: [front.length * .5 - 34, 3.2, 26], high: [front.length * .5 + 6, 16, 38] }[view];
const e = P(eye[0], eye[2]);
cam.position.set(e[0], eye[1], e[1]);
const look = t6 ? [front.length * .5, 1.5, 0] : { close: [front.length * .5, Math.min(4.2, spec.height * .5), 0], far: [front.length * .5, spec.height * .45, 0], corner: [front.length * .25, Math.min(8, spec.height * .5), 0], high: [front.length * .5, spec.height * .4, 0] }[view];
const l = P(look[0], look[2]);
cam.lookAt(l[0], look[1], l[1]);
cam.fov = t6 ? 46 : { close: 62, far: 38, corner: 58, high: 50 }[view]; cam.updateProjectionMatrix();
renderer.render(scene, cam); renderer.render(scene, cam);
const info = renderer.info.render;
window.__ready = { key, view, calls: info.calls, triangles: info.triangles, textures: renderer.info.memory.textures, libraryMiB: +(lib.gpuBytes() / 1048576).toFixed(1), rounds: checked.rounds,
  problems: checked.inspection.problems.map(p => p.message), layers: checked.inspection.metrics.layers, errors: [] };
