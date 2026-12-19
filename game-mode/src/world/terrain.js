import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { scene } from '../scene.js';


// --- TERRAIN HEIGHTFIELD & SEOUL TOPOGRAPHY (GAME MODE DRAFT PLACEHOLDER) ---
// NOTE(LocationQuest-Handoff): 게임 모드 초안용 절차적 서울 고저차(남산/사면/침하 분지)입니다.
// 본 통합 시 LocationQuest의 실제 DEM/GIS 타일 높이맵(elevation.py / terrain-shader.js)으로 대체합니다.
const TERRAIN_FEATURES = [
  // Namsan Summit (NW): broad drivable hillside crowned by N Seoul Tower
  { x: -74, z: -76, rx: 62, rz: 58, h: 20.5 },
  // East Gangnam/Hannam Slope (SE): terraced hillside for Kyobo Tower & office blocks
  { x: 68, z: 36, rx: 48, rz: 52, h: 10.5 },
  // North-East Urban Ridge (NE): elevated vantage near Jongno Tower
  { x: 58, z: -66, rx: 42, rz: 40, h: 8.6 },
  // South-West Rolling Knoll (SW): hull-down & suspension test ridge
  { x: -54, z: 62, rx: 38, rz: 36, h: 7.4 },
  // Mid-West Ramp Spur (connects plaza toward Namsan approach)
  { x: -40, z: -36, rx: 28, rz: 28, h: 4.8 },
  // Sunken Cheonggyecheon-style Underpass Basin (South)
  { x: 0, z: 56, rx: 28, rz: 15, h: -2.6 }
];

export function sampleTerrainHeight(x, z, y) {
  // 시험장: 실제 고도와 다리 상판. y 는 묻는 물체의 높이로, 상판보다 한참 낮으면 다리 밑이다.
  if (field.ready) return field.height(x, z, y);
  // Keep central spawn plaza (r < 22m) flat at y=0, smoothly blending outward
  const rCenter = Math.hypot(x, z);
  const plazaBlend = THREE.MathUtils.smoothstep(rCenter, 18, 34);
  let posH = 0;
  let negH = 0;
  for (let i = 0; i < TERRAIN_FEATURES.length; i++) {
    const ft = TERRAIN_FEATURES[i];
    const nx = (x - ft.x) / ft.rx;
    const nz = (z - ft.z) / ft.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 < 1.0) {
      const w = 0.5 * (1 + Math.cos(Math.PI * Math.sqrt(r2)));
      const contrib = ft.h * w * w;
      if (contrib >= 0) posH = Math.max(posH, contrib);
      else negH = Math.min(negH, contrib);
    }
  }
  // Subtle macro urban undulation outside central plaza
  const macro = (Math.sin(x * 0.022) * Math.cos(z * 0.021) * 0.75 + Math.sin((x + z) * 0.015) * 0.55) * plazaBlend;
  return (posH + negH) * plazaBlend + macro;
}

const groundGeo = new THREE.PlaneGeometry(480, 480, 144, 144);
groundGeo.rotateX(-Math.PI / 2);
const gPos = groundGeo.attributes.position;
const gCols = new Float32Array(gPos.count * 3);
for (let i = 0; i < gPos.count; i++) {
  const vx = gPos.getX(i), vz = gPos.getZ(i);
  const vy = sampleTerrainHeight(vx, vz);
  gPos.setY(i, vy);
  // Road avenue darkening along main N-S and E-W downtown axes
  const onMainAve = (Math.abs(vx) < 9.5 && Math.abs(vz) < 165) || (Math.abs(vz) < 9.5 && Math.abs(vx) < 165);
  let r, g, b;
  if (vy < -0.35) {
    // Sunken underpass concrete
    const d = Math.min(1, (-vy) / 2.6);
    r = 0.16 - d * 0.03; g = 0.17 - d * 0.03; b = 0.19 - d * 0.02;
  } else if (vy > 5.2) {
    // Namsan / Seoul hillside pine & rocky slope blend
    const t = Math.min(1, (vy - 5.2) / 14.0);
    r = THREE.MathUtils.lerp(0.24, 0.21, t);
    g = THREE.MathUtils.lerp(0.25, 0.28, t);
    b = THREE.MathUtils.lerp(0.24, 0.20, t);
  } else {
    // Downtown Seoul asphalt & granite sidewalk tone
    const t = Math.min(1, Math.max(0, vy / 5.2));
    r = 0.20 + t * 0.05;
    g = 0.21 + t * 0.04;
    b = 0.22 + t * 0.03;
  }
  if (onMainAve && vy < 6.5) {
    r *= 0.78; g *= 0.79; b *= 0.81;
  }
  gCols[i * 3] = r; gCols[i * 3 + 1] = g; gCols[i * 3 + 2] = b;
}
groundGeo.setAttribute('color', new THREE.BufferAttribute(gCols, 3));
groundGeo.computeVertexNormals();
export const ground = new THREE.Mesh(
  groundGeo,
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.04 })
);
ground.receiveShadow = true;
if (!field.id) scene.add(ground);

// Terrain-conforming tactical grid + Seoul avenue centerlines (replaces flat GridHelper)
const gridHelper = (function buildTerrainGrid() {
  const grp = new THREE.Group();
  const segPts = [];
  const half = 180, step = 12, sub = 4;
  for (let x = -half; x <= half; x += step) {
    for (let z = -half; z < half; z += sub) {
      segPts.push(x, sampleTerrainHeight(x, z) + 0.09, z);
      segPts.push(x, sampleTerrainHeight(x, z + sub) + 0.09, z + sub);
    }
  }
  for (let z = -half; z <= half; z += step) {
    for (let x = -half; x < half; x += sub) {
      segPts.push(x, sampleTerrainHeight(x, z) + 0.09, z);
      segPts.push(x + sub, sampleTerrainHeight(x + sub, z) + 0.09, z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(segPts, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x4a4f55, transparent: true, opacity: 0.34 }));
  grp.add(lines);

  // Dashed yellow Seoul avenue centerlines conforming to elevation
  const yellowPts = [];
  for (let z = -156; z <= 156; z += 8) {
    if (Math.abs(z) < 12) continue;
    yellowPts.push(0, sampleTerrainHeight(0, z) + 0.12, z);
    yellowPts.push(0, sampleTerrainHeight(0, z + 4.2) + 0.12, z + 4.2);
  }
  for (let x = -156; x <= 156; x += 8) {
    if (Math.abs(x) < 12) continue;
    yellowPts.push(x, sampleTerrainHeight(x, 0) + 0.12, 0);
    yellowPts.push(x + 4.2, sampleTerrainHeight(x + 4.2, 0) + 0.12, 0);
  }
  const yg = new THREE.BufferGeometry();
  yg.setAttribute('position', new THREE.Float32BufferAttribute(yellowPts, 3));
  grp.add(new THREE.LineSegments(yg, new THREE.LineBasicMaterial({ color: 0xdca432, transparent: true, opacity: 0.55 })));
  return grp;
})();
if (!field.id) scene.add(gridHelper);
