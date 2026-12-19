// 명소 전용 모형 하나를 낮 장면에 세우고 window.shoot(구도)를 열어 둔다. shoot.mjs가 부른다. 하늘·바닥·햇빛은 materials/demo.js와 같은 값이다.
import * as THREE from 'three';
import { buildLibrary } from '/game-map/src/world-real/factory/material-library.js';
import { models } from '/game-map/src/world-real/factory/models/index.js';
import { partsModel } from '/game-map/src/world-real/factory/index.js';
import { Parts, partsMaterial } from '/game-map/src/world-real/parts.js';
import { plazaTree } from '/game-map/src/world-real/samseong-plazas.js';
import { detailTexture } from '/game-map/src/world-real/surface-texture.js';

const query = new URLSearchParams(location.search), name = query.get('model'), fine = query.get('far') !== '1';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), sky = ['#4f86c6', '#cfdde8', '#e8e2d2'];
const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color(sky[0]) }, mid: { value: new THREE.Color(sky[1]) }, low: { value: new THREE.Color(sky[2]) } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec3 p; uniform vec3 top, mid, low; void main(){ float h = normalize(p).y; vec3 c = h > 0. ? mix(mid, top, pow(h, .55)) : mix(mid, low, clamp(-h * 4., 0., 1.)); gl_FragColor = vec4(c, 1.); }',
}));
scene.add(dome);
const envScene = new THREE.Scene(), disc = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8b8a84' }));
disc.position.y = -1; envScene.add(dome.clone(), disc);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, .02).texture;
const lib = buildLibrary({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
// json이면 부품 모형(ops)을 대조표 윤곽 위에 짓는다. 윤곽과 준공, 용도는 shoot.mjs가 함께 준다: { model, outlines, year, use } 하나 또는 여럿의 목록.
const given = query.get('json') ? await (await fetch('/given.json')).json() : undefined;
const several = [given].flat().filter(Boolean).map(one => partsModel(one.model, { outlines: one.outlines ?? [], year: one.year, use: one.use, lib, fine }));
const made = given ? { triangles: several.reduce((sum, one) => sum + one.triangles, 0), trees: several.flatMap(one => one.trees ?? []) } : models[name](lib, { fine }), props = partsMaterial('Model parts', detailTexture(renderer), [0, -1000, 0]);
// 나무는 지도가 제 나무 모형으로 그린다. 여기서는 자리와 크기만 보이게 광장 나무를 대신 세운다.
if (made.trees?.length) { const group = new Parts(); for (const t of made.trees) plazaTree(group, [t.x, t.y - .5, t.z], t.height, t.turn); scene.add(new THREE.Mesh(group.build(), props)); }
const box = new THREE.Box3();
for (const [geometry, material] of (given ? several : [made]).flatMap(one => [[one.wall, lib.material], [one.parts, props]])) if (geometry) { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8f8d86', roughness: .95 }));
ground.receiveShadow = true; scene.add(ground);
let reach = box.getSize(new THREE.Vector3()).length() / 2 + 5;
const sun = new THREE.DirectionalLight('#fff1dc', 3.4), mid = box.getCenter(new THREE.Vector3());
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: reach * 4 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target, new THREE.HemisphereLight(sky[0], '#8b8578', .65));

/** shot = { eye, look, fov(세로), w, h, sun: [x, y, z], roll, shift } */
window.shoot = ({ eye, look, fov, w, h, sun: at = [.5, .9, .7], roll = 0, flat = false }) => {
  renderer.setSize(w, h);
  const camera = new THREE.PerspectiveCamera(fov, w / h, .5, 5000);
  camera.position.set(...eye); camera.lookAt(...look); camera.rotateZ(roll);
  sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(new THREE.Vector3(...at).normalize(), reach * 2);
  renderer.setClearColor('#fff'); dome.visible = !flat;
  renderer.render(scene, camera); renderer.render(scene, camera);
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, model: made.triangles };
};
/** 다른 부품 모형으로 바꿔 세운다(여러 명소를 한 번의 열기로 찍을 때). */
let held = [];
window.load = one => {
  for (const mesh of held) { scene.remove(mesh); mesh.geometry.dispose(); }
  scene.traverse(mesh => { if (mesh.isMesh && mesh !== dome && mesh !== ground) mesh.visible = false; });
  const next = partsModel(one.model, { ...one, lib, fine }); box.makeEmpty(); held = [];
  for (const [geometry, material] of [[next.wall, lib.material], [next.parts, props]]) if (geometry) { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); held.push(mesh); geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
  box.getCenter(mid); const r = reach = box.getSize(new THREE.Vector3()).length() / 2 + 5; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: r * 4 }); sun.shadow.camera.updateProjectionMatrix(); made.triangles = next.triangles; return next.triangles;
};
window.__ready = { model: made.triangles, size: box.getSize(new THREE.Vector3()).toArray() };
