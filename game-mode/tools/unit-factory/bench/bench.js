// 자동기계의 촬영대. 게임과 같은 코드로 유닛을 지어 정해진 카메라에서 그린다.
const page = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html');
for (const el of page.querySelectorAll('script, link')) el.remove();
document.querySelector('#game').append(...page.body.childNodes);
const THREE = await import('../../../src/compat/three.js');
await import('../../../src/field/enemy-factory.js');
await import('../../../src/field/player-start.js');
const { buildUnit, skinOf } = await import('../../../src/enemies/factory/unit.js');
const { studioSky } = await import('../../../src/studio-sky.js');
const { createEnemyMesh } = await import('../../../src/enemies/meshes.js');
const { tankRoot } = await import('../../../src/tank/hull.js');

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#out'), antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.outputColorSpace = THREE.SRGBColorSpace;
const sky = studioSky(renderer), kinds = { tank: 'heavy', carrier: 'light', heli: 'air', jet: 'jet' };

function stage(light = [6, 9, 7]) {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff2dc, 1.15), fill = new THREE.HemisphereLight(0xcfdcec, 0x6a6252, .42);
  sun.position.set(...light).multiplyScalar(2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x3d3b35, roughness: 1, metalness: 0 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(sun, fill); return { scene, floor };
}
const shine = root => root.traverse(o => { if (o.material && 'envMap' in o.material) { o.material.envMap = sky; } });
/** shots: [{ az, el, far, w, h, fov }] 각도는 라디안, far 는 물체 중심에서의 미터. 그림 주소 목록을 준다. */
window.shoot = ({ spec, old, tier = 0, shots, ground = true, player = false, turn = {}, hideRotor = false }) => {
  const { scene, floor } = stage(), unit = old ? createEnemyMesh(old) : buildUnit(kinds[spec.kind], spec, tier);
  if (unit.hpGroup) unit.hpGroup.visible = false;
  if (unit.turretGrp) { unit.turretGrp.rotation.y = turn.turret ?? 0; unit.barrelRecoilGrp.rotation.x = -(turn.gun ?? 0); }
  if (hideRotor) for (const rotor of [unit.mainRotor, unit.upperRotor, unit.tailRotor]) if (rotor) rotor.visible = false;
  shine(unit.root); scene.add(unit.root); if (ground) scene.add(floor);
  if (player) { shine(tankRoot); scene.add(tankRoot); tankRoot.position.set(-9.5, 0, 0); } else tankRoot.removeFromParent();
  const box = new THREE.Box3().setFromObject(unit.root), middle = box.getCenter(new THREE.Vector3()); floor.position.y = Math.min(0, box.min.y);
  return shots.map(({ az, el, roll = 0, far = 16, w = 1200, h = 800, fov = 30, look, focal, centre }) => {
    if (focal) fov = Math.atan(h / 2 / focal) * 360 / Math.PI;
    const camera = new THREE.PerspectiveCamera(fov, w / h, .1, 800), at = look ? new THREE.Vector3(...look) : middle;
    camera.position.set(at.x + Math.sin(az) * Math.cos(el) * far, at.y + Math.sin(el) * far, at.z + Math.cos(az) * Math.cos(el) * far); if (Math.abs(el) > 1.5) camera.up.set(-Math.sin(az), 0, -Math.cos(az)); camera.lookAt(at); camera.rotateZ(roll); if (centre) camera.setViewOffset(w, h, w / 2 - centre[0], h / 2 - centre[1], w, h);
    renderer.setPixelRatio(1); renderer.setSize(w, h); renderer.setClearColor(ground ? 0x9aa4ab : 0xffffff, ground ? 1 : 0); renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  });
};
window.sheets = (spec, size = 1024) => { const { art } = skinOf(spec); return Object.fromEntries(Object.entries(art).map(([k, c]) => { const t = document.createElement('canvas'); t.width = t.height = size; t.getContext('2d').drawImage(c, 0, 0, size, size); return [k, t.toDataURL('image/png')]; })); };
window.tally = (spec, old) => { const unit = old ? createEnemyMesh(old) : buildUnit(kinds[spec.kind], spec, 0), mats = new Set(), textures = new Set(); let triangles = 0, parts = 0, meshes = 0; unit.root.traverse(o => { if (!o.isMesh) return; meshes++; const n = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; triangles += n * (o.isInstancedMesh ? o.count : 1); mats.add(o.material); for (const v of Object.values(o.material)) if (v?.isTexture) textures.add(v.image.width + 'x' + v.image.height + ':' + v.uuid); }); if (!old) parts = skinOf(spec).yard.parts.length; return { meshes, parts: parts || meshes, triangles, materials: mats.size, textures: [...textures].map(t => t.split(':')[0]) }; };
window.ready = true;
