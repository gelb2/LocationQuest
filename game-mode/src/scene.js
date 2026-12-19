import * as THREE from './compat/three.js';
import { late } from './late.js';


// ============================================================
// 3. THREE.JS SCENE & LIGHTING
// ============================================================
export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x282b2e);
scene.fog = new THREE.FogExp2(0x282b2e, 0.0032);

export const camera = new THREE.PerspectiveCamera(44, 1, 0.2, 900);

export const hemi = new THREE.HemisphereLight(0xa4aeb9, 0x35302a, 0.74);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffe6c4, 2.35);
sun.position.set(22, 32, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

const rimLight = new THREE.DirectionalLight(0x7a96b8, 0.9);
rimLight.position.set(-22, 14, -20);
scene.add(rimLight);

// Procedural IBL Environment Map (PMREM) for consistent metallic edge catchlights across all meshes
(function buildProceduralIBL() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2a3038);
  const skyBand = new THREE.Mesh(
    new THREE.SphereGeometry(24, 24, 14),
    new THREE.MeshBasicMaterial({ color: 0x3b444f, side: THREE.BackSide })
  );
  envScene.add(skyBand);
  // Soft overcast zenith panel + warm key strip + cool rim bounce + dark asphalt floor
  const panels = [
    { pos: [0, 14, 0],    rot: [Math.PI / 2, 0, 0],  size: [22, 22], col: 0xaab8c8 },
    { pos: [14, 10, 12],  rot: [0.5, -0.7, 0],       size: [14, 9],  col: 0xffe4c0 },
    { pos: [-15, 7, -13], rot: [0.3, 2.35, 0],       size: [14, 8],  col: 0x7ea2cc },
    { pos: [0, -10, 0],   rot: [-Math.PI / 2, 0, 0], size: [26, 26], col: 0x1a1c1e }
  ];
  panels.forEach(p => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide })
    );
    m.position.set(...p.pos); m.rotation.set(...p.rot);
    envScene.add(m);
  });
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  THREE.env.texture = scene.environment;
  pmrem.dispose();
})();
