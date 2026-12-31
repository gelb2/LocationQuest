// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 휴대폰 전투의 한 장을 흉내 낸 장면: 재질 90개, 메시 520개, 인스턴스 60묶음, 해 그림자 하나, 점광 둘, 환경 맵, 안개. 다른 그림을 안에서 한 번 더 그린다.
export function yard(THREE, gl, { twin } = {}) {
  let s = 7; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647 };
  const renderer = new THREE.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 2, .5, 3000);
  renderer.shadowMap.enabled = true; scene.fog = new THREE.Fog('#abc', 100, 2000);
  const sky = new THREE.DataTexture(new Uint8Array(4 * 768 * 1024), 768, 1024); sky.mapping = THREE.CubeUVReflectionMapping; sky.needsUpdate = true; scene.environment = sky;
  const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.position.set(100, 200, 50); sun.shadow.mapSize.set(16, 16); Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 1, far: 900 });
  scene.add(sun, new THREE.HemisphereLight('#cde', '#543', 1), new THREE.LightProbe()); for (let i = 0; i < 2; i++) { const p = new THREE.PointLight('#fa8', 50, 80, 2); p.position.set(i * 20, 5, 0); scene.add(p) };
  const pics = Array.from({ length: 12 }, () => { const t = new THREE.DataTexture(new Uint8Array(16).fill(200), 2, 2); t.repeat.set(1 + rnd(), 1); t.needsUpdate = true; return t });
  const mats = Array.from({ length: 90 }, (_, i) => {
    const m = i % 9 === 0 ? new THREE.MeshBasicMaterial({ color: rnd() * 0xffffff, transparent: i % 2 > 0, opacity: .5 }) : new THREE.MeshStandardMaterial({ color: rnd() * 0xffffff, roughness: rnd(), metalness: rnd(), map: i % 3 ? pics[i % 12] : null, normalMap: i % 4 === 0 ? pics[(i + 5) % 12] : null, vertexColors: i % 5 === 0, emissive: i % 7 ? '#000' : '#fa3', side: i % 11 ? THREE.FrontSide : THREE.DoubleSide });
    const k = i % 3; m.onBeforeCompile = shader => { shader.fragmentShader += '\n// ' + k }; m.customProgramCacheKey = () => 'k' + k; return m });
  const shape = i => { const g = new THREE.BoxGeometry(4 + i % 7, 6, 4), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(.8), 3)); return g };
  const meshes = [];
  for (let i = 0; i < 520; i++) { const m = new THREE.Mesh(shape(i), mats[i * 7 % 90]); m.position.set((rnd() - .5) * 260, 3, -rnd() * 300); m.castShadow = i % 3 === 0; m.receiveShadow = i % 4 > 0; if (i % 37 === 0) m.scale.x = -1; scene.add(m); meshes.push(m) }
  for (let i = 0; i < 60; i++) { const m = new THREE.InstancedMesh(shape(i), mats[(i * 5 + 1) % 90].clone(), 8); if (i % 2) m.setColorAt(0, new THREE.Color('#fff')); m.position.set((rnd() - .5) * 200, 3, -rnd() * 300); m.castShadow = i % 2 === 0; scene.add(m); meshes.push(m) }
  const target = new THREE.WebGLRenderTarget(8, 8), other = new THREE.PerspectiveCamera(30, 1, .5, 500);
  let turn = 0;
  return { renderer, scene, camera, meshes, mats, target, other, frame() {
    turn++; camera.position.set(Math.sin(turn * .1) * 10, 30, 60); camera.lookAt(0, 0, -100); other.position.copy(camera.position); other.lookAt(20, 0, -50);
    for (let i = 0; i < 40; i++) meshes[i * 13].rotation.y = turn * .05 + i;
    if (turn % 3 === 0) { meshes[5].geometry.attributes.position.needsUpdate = true; mats[4].color.setHex(turn * 1000); mats[8].emissiveIntensity = turn % 5 }
    if (turn % 4 === 0) { mats[7].map = pics[turn % 12]; mats[12].roughness = turn % 9 / 9; pics[2].offset.x = turn * .01 }
    if (turn % 5 === 0) meshes[20].geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(.3), 3));
    if (turn % 7 === 0) { meshes[31].receiveShadow = !meshes[31].receiveShadow; meshes[60].material = mats[turn % 90]; scene.children[3].intensity = 40 + turn }
    renderer.setRenderTarget(target); renderer.render(scene, other); renderer.setRenderTarget(null); renderer.render(scene, camera);
  } }
}
