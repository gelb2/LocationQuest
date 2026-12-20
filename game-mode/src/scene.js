import * as THREE from './compat/three.js';
import { late } from './late.js';
import { studioSky } from './studio-sky.js';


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

scene.environment = studioSky(renderer);
THREE.env.texture = scene.environment;
