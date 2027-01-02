import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { ReusePool } from '../reuse-pool.js';
import { flyingDebris } from '../effects/debris.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { ground, sampleTerrainHeight } from './terrain.js';
import { tankRoot } from '../tank/hull.js';


// --- F. SEOUL LANDMARKS, ARCHITECTURAL BUILDINGS & 4-MODE STRUCTURAL DESTRUCTION ---
// NOTE(LocationQuest-Handoff): 아래 랜드마크/빌딩 메쉬는 전투·파괴 물리 검증용 초안(Draft)입니다.
// 실제 도시 정밀 모델링은 LocationQuest 본체(world-real/) 자산으로 교체하되,
// 아래의 4종 구조 붕괴 인터페이스(cake / shatter / scatter / topple)를 연결하는 기준안으로 사용하세요.
export const refBuildings = new THREE.Group();
export const rubbleGroup = new THREE.Group();
scene.add(rubbleGroup);

// Procedural Seoul architectural facade textures (generated once at startup, zero runtime stutter)
function makeSeoulFacadeTex(style) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (style === 'curtain') {
    // Seoul glass curtain wall (Jongno / Gangnam office style)
    ctx.fillStyle = '#536570';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8, cols = 8;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const seed = ((r * 37 + col * 17) % 19) / 19;
        const lit = seed > 0.68;
        ctx.fillStyle = lit ? '#7b93a0' : (seed < 0.25 ? '#3b4c57' : '#4d606c');
        ctx.fillRect(col * cw + 2, r * rh + 4, cw - 4, rh - 9);
        // subtle sky gradient reflection band
        ctx.fillStyle = 'rgba(195,215,228,0.14)';
        ctx.fillRect(col * cw + 2, r * rh + 4, cw - 4, (rh - 9) * 0.35);
      }
      // Aluminum spandrel band
      ctx.fillStyle = '#9aa5ab';
      ctx.fillRect(0, r * rh, 256, 4);
      ctx.fillStyle = '#3b444a';
      ctx.fillRect(0, r * rh + rh - 5, 256, 2);
    }
    // Vertical mullions
    ctx.fillStyle = '#8b969c';
    for (let col = 0; col < cols; col++) ctx.fillRect(col * cw, 0, 2, 256);
  } else if (style === 'silver') {
    // Samsung Seocho style silver-glass + fine horizontal louvres
    ctx.fillStyle = '#b9c2c8';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8, cols = 8;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const seed = ((r * 29 + col * 13) % 17) / 17;
        ctx.fillStyle = seed > 0.6 ? '#cad3d8' : '#96a5ae';
        ctx.fillRect(col * cw + 1, r * rh + 5, cw - 2, rh - 7);
      }
      ctx.fillStyle = '#e4e9ec';
      ctx.fillRect(0, r * rh, 256, 5);
      ctx.fillStyle = '#cfd6da';
      ctx.fillRect(0, r * rh + rh * 0.45, 256, 1.5);
    }
  } else if (style === 'brick') {
    // Kyobo Tower / Korean dark red-brick coursed facade
    ctx.fillStyle = '#53332d';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = (y % 16 === 0) ? '#3f2520' : '#4a2c27';
      ctx.fillRect(0, y, 256, 2);
    }
    const rows = 6, cols = 6;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        ctx.fillStyle = '#252f35';
        ctx.fillRect(col * cw + 8, r * rh + 8, cw - 16, rh - 16);
        ctx.fillStyle = '#6c7c85';
        ctx.fillRect(col * cw + 10, r * rh + 10, cw - 20, 4);
        ctx.fillStyle = '#3b2420';
        ctx.fillRect(col * cw + 6, r * rh + rh - 8, cw - 12, 3);
      }
    }
  } else if (style === 'limestone') {
    // Seoul downtown limestone/granite commercial tower
    ctx.fillStyle = '#a8a298';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 6, cols = 6;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#8b857b';
      ctx.fillRect(0, r * rh, 256, 4);
      for (let col = 0; col < cols; col++) {
        const seed = ((r * 19 + col * 23) % 13) / 13;
        ctx.fillStyle = seed > 0.65 ? '#5c707b' : '#2d3942';
        ctx.fillRect(col * cw + 6, r * rh + 9, cw - 12, rh - 15);
        ctx.fillStyle = '#c4beb3';
        ctx.fillRect(col * cw + 5, r * rh + 7, cw - 10, 2);
      }
    }
  } else {
    // Korean commercial / officetel precast concrete
    ctx.fillStyle = '#8d9092';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 6, cols = 5;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#707477';
      ctx.fillRect(0, r * rh, 256, 4);
      for (let col = 0; col < cols; col++) {
        const seed = ((r * 31 + col * 11) % 15) / 15;
        ctx.fillStyle = seed > 0.55 ? '#51636e' : '#2e3840';
        ctx.fillRect(col * cw + 6, r * rh + 8, cw - 12, rh - 14);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const texCurtain = makeSeoulFacadeTex('curtain');
const texSilver = makeSeoulFacadeTex('silver');
const texBrick = makeSeoulFacadeTex('brick');
const texLimestone = makeSeoulFacadeTex('limestone');
const texOfficetel = makeSeoulFacadeTex('officetel');

export const bldMat = new THREE.MeshStandardMaterial({ map: texLimestone, roughness: 0.78, metalness: 0.12 });
export const bldCurtainMat = new THREE.MeshStandardMaterial({ map: texCurtain, roughness: 0.28, metalness: 0.45 });
export const bldSilverMat = new THREE.MeshStandardMaterial({ map: texSilver, roughness: 0.24, metalness: 0.52 });
export const bldBrickMat = new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.88, metalness: 0.05 });
export const bldOfficetelMat = new THREE.MeshStandardMaterial({ map: texOfficetel, roughness: 0.80, metalness: 0.12 });
export const bldDmgMat = new THREE.MeshStandardMaterial({ color: 0x3f3c38, roughness: 0.96, metalness: 0.08 });
export const exposedCoreMat = new THREE.MeshStandardMaterial({ color: 0x35322e, roughness: 0.98, metalness: 0.06 });
export const winMat = new THREE.MeshStandardMaterial({ color: 0x222c34, roughness: 0.22, metalness: 0.55 });
const lobbyGlassMat = new THREE.MeshStandardMaterial({ color: 0x2f4450, roughness: 0.18, metalness: 0.48 });
const steelTrimMat = new THREE.MeshStandardMaterial({ color: 0x9aa4aa, roughness: 0.38, metalness: 0.72 });
const charcoalMetalMat = new THREE.MeshStandardMaterial({ color: 0x455058, roughness: 0.46, metalness: 0.65 });
const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6f6c66, roughness: 0.92, metalness: 0.05 });
const greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x3f6b56, roughness: 0.88, metalness: 0.04 });
const concreteRoofMat = new THREE.MeshStandardMaterial({ color: 0x6d6c68, roughness: 0.92, metalness: 0.05 });
export const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x56524d, roughness: 0.96, metalness: 0.05 });
export const rebarMat = new THREE.MeshStandardMaterial({ color: 0x2d2622, roughness: 0.72, metalness: 0.68 });

// N Seoul Tower specific materials (matching LocationQuest namsan-tower.js palette)
const nTowerConcreteMat = new THREE.MeshStandardMaterial({ color: 0xdcd9d2, roughness: 0.74, metalness: 0.04 });
const nTowerRimMat = new THREE.MeshStandardMaterial({ color: 0xf0efea, roughness: 0.50, metalness: 0.12 });
const nTowerUnderMat = new THREE.MeshStandardMaterial({ color: 0x3e4246, roughness: 0.62, metalness: 0.25 });
const nTowerGlassMat = new THREE.MeshStandardMaterial({ color: 0x5f6f78, roughness: 0.16, metalness: 0.42 });
const nTowerRedMat = new THREE.MeshStandardMaterial({ color: 0xc8262e, roughness: 0.46, metalness: 0.25 });
const nTowerWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.48, metalness: 0.15 });
const nTowerBeaconMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1e1e, emissiveIntensity: 2.2, roughness: 0.25 });

// Kyobo Tower specific materials (matching LocationQuest gangnam/towers.js)
const kyoboBrickMat = new THREE.MeshStandardMaterial({ color: 0x4f302b, map: texBrick, roughness: 0.88, metalness: 0.04 });
const kyoboLanternMat = new THREE.MeshStandardMaterial({ color: 0x3c5560, emissive: 0x1b2f38, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.48 });

export const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
export const rebarGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 5);
export const destructibleBuildings = [];
export const concreteDebris = [];
export const fracturedChunks = [];
export const fallingTiers = [];
export const aimableObjects = [ground];

/** 맞을 수 있는 건물. 원본은 전부, 지도는 그 자리 둘레(reach m)의 건물·다리 칸만 준다. */
export const buildingsNear = (x, z, reach) => field.ready ? field.near(x, z, reach) : destructibleBuildings;
/** 점이 건물 둘레 pad 안인지. 원본 건물은 축에 나란한 상자, 지도 건물은 실제 윤곽이다. */
export const overBuilding = (b, x, z, pad) => b.ring ? field.gap(b, x, z) <= pad : Math.abs(x - b.x) <= b.w * 0.5 + pad && Math.abs(z - b.z) <= b.d * 0.5 + pad;
/** 건물 윤곽까지의 수평 거리(안이면 0). */
export const buildingGap = (b, x, z) => b.ring ? field.gap(b, x, z) : Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w * 0.5), Math.max(0, Math.abs(z - b.z) - b.d * 0.5));
export function isWorldVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }


/** 외벽 재질을 쓰는 조각의 모양. 지도의 건물은 조각 크기에 맞춰 창과 층 높이가 실물 크기로 남는 상자를 준다. */
const pieceGeo = (b, mat, width) => b.pieceGeo && mat === b.facadeMat ? b.pieceGeo(width) : debrisGeo;

export const debris = flyingDebris(scene, concreteDebris, { debrisGeo, rebarGeo, rebarMat, rubbleMat });
export const spawnBuildingDebris = debris.building;

// 독립 전투장 18채는 처음 세울 때만 부품을 등록한다. 한 채는 초기화 전 한 번만 무너진다.
function stockBuilding(b) {
  const prepared = new THREE.Group();
  rubbleGroup.add(prepared);
  function mount(mesh) {
    mesh.visible = false;
    prepared.add(mesh);
    return mesh;
  }
  b.mounds = new ReusePool(1, () => {
    const grp = new THREE.Group();
    const stumpH = b.isLandmark ? 3.2 : (b.isTall ? 2.4 : 1.1);
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(b.w * .62, stumpH, b.d * .62), exposedCoreMat));
    for (let i = 0; i < (b.isTall ? 11 : 7); i++) grp.add(new THREE.Mesh(debrisGeo, i % 3 === 0 ? exposedCoreMat : rubbleMat));
    for (let i = 0; i < (b.isTall ? 10 : 5); i++) grp.add(new THREE.Mesh(rebarGeo, rebarMat));
    return mount(grp);
  });
  b.scars = new ReusePool(14, () => {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(debrisGeo, exposedCoreMat), new THREE.Mesh(rebarGeo, rebarMat), new THREE.Mesh(rebarGeo, rebarMat));
    return mount(grp);
  });
  // 외벽 격자 한 칸에서 최대 한 조각만 나간다.
  const nx = b.w >= 16 ? 3 : 2, nz = b.d >= 16 ? 3 : 2;
  const ny = Math.max(2, Math.min(5, Math.round(b.h / 5.5)));
  b.chunks = new ReusePool(nx * ny * nz, () => ({
    mesh: mount(new THREE.Mesh(debrisGeo, b.facadeMat)), building: b,
    vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
    recycle() { this.mesh.visible = false; this.building.chunks.release(this); },
  }));
  for (const tier of b.tiers) {
    // 형상과 재질을 공유한다. 원본이 기울면 출발 자세만 복사하고 표적 인덱스를 넘긴다.
    tier.flight = new ReusePool(1, () => {
      const grp = mount(tier.grp.clone(true)), original = [], pieces = [];
      tier.grp.traverse(mesh => { if (mesh.isMesh) original.push(mesh); });
      grp.traverse(mesh => {
        if (!mesh.isMesh) return;
        const source = original[pieces.length];
        pieces.push({ source, mesh, at: aimableObjects.indexOf(source) });
      });
      return {
        building: b, tier, grp, pieces, vel: new THREE.Vector3(), toppleAxis: new THREE.Vector3(),
        recycle() {
          grp.visible = false;
          for (const piece of pieces) if (piece.at >= 0) aimableObjects[piece.at] = piece.source;
          tier.flight.release(this);
        },
      };
    });
  }
}
function looseTier(tier) {
  const ft = tier.flight.dequeue();
  tier.grp.getWorldPosition(ft.grp.position);
  tier.grp.getWorldQuaternion(ft.grp.quaternion);
  ft.grp.scale.set(1, 1, 1);
  ft.grp.visible = true;
  for (const { mesh, source, at } of ft.pieces) {
    mesh.material = source.material;
    if (at >= 0) aimableObjects[at] = mesh;
  }
  return ft;
}
function clearScars(b) {
  for (const crater of b.craters) { crater.visible = false; b.scars.release(crater); }
  b.craters.length = 0;
}
// 원래 도형·메쉬의 UUID에서 소비한 난수 순서를 유지한다.
function skipId() { for (let i = 0; i < 4; i++) Math.random(); }
const fractureDir = new THREE.Vector3(), side = new THREE.Vector3(), impactAt = new THREE.Vector3(), delta = new THREE.Vector3();
const spriteAt = new THREE.Vector3(), spriteVelocity = new THREE.Vector3(), burstAt = new THREE.Vector3(), outward = new THREE.Vector3();
const collapseDir = new THREE.Vector3(), topple = new THREE.Vector3(), noPush = new THREE.Vector3();
const travel = new THREE.Vector3(), contact = new THREE.Vector3();

function createRubbleMound(b) {
  if (b.ring) return field.rubble(b);
  const grp = b.mounds.dequeue();
  grp.visible = true;
  skipId();
  grp.position.set(b.x, b.baseY, b.z);
  // Broken lower concrete stump / sheared core
  const stumpH = b.isLandmark ? 3.2 : (b.isTall ? 2.4 : 1.1);
  const stump = grp.children[0];
  skipId(); skipId();
  stump.position.y = stumpH * 0.35;
  stump.rotation.set((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08);
  stump.receiveShadow = true; stump.castShadow = true;

  // Tilted pancake concrete floor slabs + rubble blocks
  const count = b.isTall ? 11 : 7;
  for (let i = 0; i < count; i++) {
    const isSlab = i < 4;
    const cw = isSlab ? b.w * (0.45 + Math.random() * 0.32) : b.w * (0.24 + Math.random() * 0.28);
    const ch = isSlab ? (0.45 + Math.random() * 0.4) : ((b.isTall ? 0.9 : 0.55) + Math.random() * 1.1);
    const cd = isSlab ? b.d * (0.45 + Math.random() * 0.32) : b.d * (0.24 + Math.random() * 0.28);
    const chunk = grp.children[1 + i];
    skipId();
    chunk.scale.set(cw, ch, cd);
    chunk.position.set(
      (Math.random() - 0.5) * b.w * 0.72,
      0.35 + (isSlab ? 0.55 + Math.random() * 0.9 : Math.random() * 0.7),
      (Math.random() - 0.5) * b.d * 0.72
    );
    chunk.rotation.set((Math.random() - 0.5) * 0.42, Math.random() * Math.PI, (Math.random() - 0.5) * 0.42);
    chunk.receiveShadow = true; chunk.castShadow = i < 5;
  }
  // Protruding jagged steel rebar rods
  const rebarCount = b.isTall ? 10 : 5;
  for (let i = 0; i < rebarCount; i++) {
    const rod = grp.children[1 + count + i];
    skipId();
    const len = 1.6 + Math.random() * (b.isTall ? 2.6 : 1.4);
    rod.scale.set(1.1, len, 1.1);
    rod.position.set(
      (Math.random() - 0.5) * b.w * 0.55,
      stumpH * 0.55 + len * 0.3,
      (Math.random() - 0.5) * b.d * 0.55
    );
    rod.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * Math.PI, (Math.random() - 0.5) * 0.7);
  }
  return grp;
}

// Helper: create a deep foundation plinth so hillside buildings never float on slopes
function addFoundationPlinth(parent, w, d, depth = 4.2) {
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, depth + 0.45, d + 1.2), plinthMat);
  plinth.position.y = -(depth * 0.5) + 0.22;
  plinth.receiveShadow = true; plinth.castShadow = true;
  parent.add(plinth);
  return plinth;
}

// Helper: build internal exposed reinforced-concrete core + floor slabs (shown when damaged)
export function buildInternalCore(w, h, d, coreGrp) {
  const slabs = Math.max(2, Math.min(7, Math.floor(h / 4.8)));
  if (!coreGrp) {
    coreGrp = new THREE.Group();
    coreGrp.add(new THREE.Mesh(debrisGeo, exposedCoreMat));
    for (let s = 1; s <= slabs; s++) coreGrp.add(new THREE.Mesh(debrisGeo, rubbleMat));
  }
  const [shaft] = coreGrp.children;
  shaft.scale.set(Math.max(2.4, w * 0.62), h * 0.88, Math.max(2.4, d * 0.62));
  shaft.position.y = h * 0.44;
  for (let s = 1; s < coreGrp.children.length; s++) {
    const slab = coreGrp.children[s];
    slab.visible = s <= slabs;
    if (!slab.visible) continue;
    slab.scale.set(w * 0.86, 0.34, d * 0.86);
    slab.position.y = (s / (slabs + 1)) * h * 0.9;
  }
  coreGrp.visible = false;
  return coreGrp;
}

// Register a structured multi-tier destructible building / landmark
function registerDestructibleBuilding(cfg) {
  const { name, group, pivot, coreMesh, hitMeshes, tiers, x, z, baseY, w, h, d, isLandmark, facadeMat } = cfg;
  const isTall = h > 16.0 || isLandmark;
  const maxHp = isLandmark ? Math.round(420 + h * 4.2) : (isTall ? Math.round(280 + h * 3.5) : Math.round(125 + h * 2.5));
  hitMeshes.forEach(m => aimableObjects.push(m));
  refBuildings.add(group);
  const rec = {
    name: name || '서울 빌딩',
    group, pivot, coreMesh, hitMeshes,
    tiers, // array of { grp, localY, h, origMats: [{mesh, mat}] }
    x, z, baseY, w, h, d,
    isTall, isLandmark: !!isLandmark,
    collapseMode: isLandmark
      ? 'topple'
      : (cfg.collapseMode || (['cake', 'shatter', 'scatter'][Math.abs(Math.round(x * 5 + z * 3)) % 3])),
    facadeMat: facadeMat || bldMat,
    hp: maxHp, maxHp,
    damageStage: 0, // 0=intact, 1=breached, 2=compromised
    state: 'intact', // 'intact' | 'collapsing' | 'ruined'
    leanAngle: 0, targetLean: 0,
    leanAxis: new THREE.Vector3(1, 0, 0),
    shake: 0, hitCooldown: 0,
    smokeAcc: 0,
    rubbleMesh: null,
    craters: []
  };
  stockBuilding(rec);
  destructibleBuildings.push(rec);
  return rec;
}

// --- 1. STANDARD SEOUL ARCHITECTURAL BUILDING (MULTI-TIER + PODIUM + ROOFTOP) ---
export function addRefBuilding(x, z, w, h, d, style = 'auto') {
  const baseY = sampleTerrainHeight(x, z);
  const styles = ['curtain', 'limestone', 'brick', 'officetel'];
  const picked = style === 'auto' ? styles[Math.abs(Math.round(x * 3 + z * 7)) % styles.length] : style;
  const mainMat = picked === 'curtain' ? bldCurtainMat
    : (picked === 'silver' ? bldSilverMat
    : (picked === 'brick' ? bldBrickMat
    : (picked === 'officetel' ? bldOfficetelMat : bldMat)));

  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  addFoundationPlinth(g, w, d, 4.5);

  const pivot = new THREE.Group();
  g.add(pivot);

  const coreMesh = buildInternalCore(w, h, d);
  pivot.add(coreMesh);

  const hitMeshes = [];
  const tiers = [];
  const tierCount = h >= 26 ? 4 : (h >= 15 ? 3 : 2);
  const podiumH = Math.min(4.2, h * 0.28);
  const upperTotal = Math.max(3.0, h - podiumH);
  const tierH = upperTotal / (tierCount - 1);

  // Tier 0: 1F Podium / Storefront Lobby + Entrance Canopy
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 0;
    const origMats = [];
    const pod = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, podiumH, d + 0.35), picked === 'curtain' ? charcoalMetalMat : plinthMat);
    pod.position.y = podiumH * 0.5;
    pod.castShadow = true; pod.receiveShadow = true;
    tGrp.add(pod); hitMeshes.push(pod); origMats.push({ mesh: pod, mat: pod.material });

    const lobbyWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, podiumH * 0.62, d + 0.45), lobbyGlassMat);
    lobbyWin.position.y = podiumH * 0.42;
    tGrp.add(lobbyWin); origMats.push({ mesh: lobbyWin, mat: lobbyGlassMat });

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.32, 2.2), steelTrimMat);
    canopy.position.set(0, podiumH * 0.82, d * 0.5 + 1.0);
    canopy.castShadow = true;
    tGrp.add(canopy); origMats.push({ mesh: canopy, mat: steelTrimMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 0, h: podiumH, origMats });
  }

  // Upper structural tiers (1 .. tierCount-1)
  let curY = podiumH;
  for (let ti = 1; ti < tierCount; ti++) {
    const isTop = ti === tierCount - 1;
    const shrink = (ti === tierCount - 1 && h >= 22) ? 0.92 : 1.0;
    const tw = w * shrink, td = d * shrink;
    const tGrp = new THREE.Group();
    tGrp.position.y = curY;
    const origMats = [];

    const body = new THREE.Mesh(new THREE.BoxGeometry(tw, tierH, td), mainMat);
    body.position.y = tierH * 0.5;
    body.castShadow = true; body.receiveShadow = true;
    tGrp.add(body); hitMeshes.push(body); origMats.push({ mesh: body, mat: mainMat });

    // Horizontal slab cornice / ledge between tiers
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.42, 0.38, td + 0.42), picked === 'curtain' ? steelTrimMat : concreteRoofMat);
    cornice.position.y = tierH - 0.12;
    tGrp.add(cornice); origMats.push({ mesh: cornice, mat: cornice.material });

    // Corner architectural piers on stone/brick/officetel buildings
    if (picked !== 'curtain') {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, tierH, 0.65), picked === 'brick' ? kyoboBrickMat : plinthMat);
          pier.position.set(sx * (tw * 0.5 - 0.18), tierH * 0.5, sz * (td * 0.5 - 0.18));
          tGrp.add(pier); origMats.push({ mesh: pier, mat: pier.material });
        }
      }
    }

    // Rooftop features on top tier (Seoul green urethane roof or concrete parapet + HVAC + penthouse)
    if (isTop) {
      const useGreenRoof = picked === 'officetel' || picked === 'brick' || h < 18;
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.7, 0.25, td - 0.7), useGreenRoof ? greenRoofMat : concreteRoofMat);
      roofDeck.position.y = tierH + 0.05;
      roofDeck.receiveShadow = true;
      tGrp.add(roofDeck); origMats.push({ mesh: roofDeck, mat: roofDeck.material });

      // Parapet walls
      const pH = 0.85;
      const pN = new THREE.Mesh(new THREE.BoxGeometry(tw, pH, 0.45), concreteRoofMat);
      pN.position.set(0, tierH + pH * 0.5, td * 0.5 - 0.22);
      const pS = pN.clone(); pS.position.z = -(td * 0.5 - 0.22);
      const pE = new THREE.Mesh(new THREE.BoxGeometry(0.45, pH, td - 0.9), concreteRoofMat);
      pE.position.set(tw * 0.5 - 0.22, tierH + pH * 0.5, 0);
      const pW = pE.clone(); pW.position.x = -(tw * 0.5 - 0.22);
      [pN, pS, pE, pW].forEach(pm => { tGrp.add(pm); origMats.push({ mesh: pm, mat: concreteRoofMat }); });

      // Stair penthouse & HVAC chiller units
      const phW = Math.min(4.8, tw * 0.36), phD = Math.min(4.2, td * 0.36), phH = h > 18 ? 3.0 : 2.1;
      const pent = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, phD), concreteRoofMat);
      pent.position.set(-tw * 0.16, tierH + phH * 0.5, -td * 0.14);
      pent.castShadow = true;
      tGrp.add(pent); origMats.push({ mesh: pent, mat: concreteRoofMat });

      const hvac = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3.2, tw * 0.24), 1.3, Math.min(2.2, td * 0.2)), steelTrimMat);
      hvac.position.set(tw * 0.2, tierH + 0.65, td * 0.16);
      tGrp.add(hvac); origMats.push({ mesh: hvac, mat: steelTrimMat });
    }

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: curY, h: tierH, origMats });
    curY += tierH;
  }

  return registerDestructibleBuilding({
    name: '서울 도심 빌딩',
    group: g, pivot, coreMesh, hitMeshes, tiers,
    x, z, baseY, w, h, d, isLandmark: false, facadeMat: mainMat
  });
}

// --- 2. SEOUL LANDMARK: N서울타워 (Modeled after LocationQuest namsan-tower.js) ---
export function addNamsanTower(x, z) {
  const baseY = sampleTerrainHeight(x, z);
  const totalH = 78.0; // scaled for visceral tank combat on top of 20.5m Namsan hill (~98.5m peak)
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  addFoundationPlinth(g, 19, 19, 6.5);

  const pivot = new THREE.Group();
  g.add(pivot);
  const coreMesh = buildInternalCore(8.5, 42, 8.5);
  pivot.add(coreMesh);

  const hitMeshes = [];
  const tiers = [];

  // Tier 0: Octagonal Namsan Tower Plaza Base (y: 0..6.5)
  {
    const tGrp = new THREE.Group();
    const origMats = [];
    const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 12.2, 5.2, 8), plinthMat);
    plazaBase.position.y = 2.6; plazaBase.castShadow = true; plazaBase.receiveShadow = true;
    tGrp.add(plazaBase); hitMeshes.push(plazaBase); origMats.push({ mesh: plazaBase, mat: plinthMat });

    const plazaRim = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.4, 0.7, 8), nTowerRimMat);
    plazaRim.position.y = 5.4;
    tGrp.add(plazaRim); origMats.push({ mesh: plazaRim, mat: nTowerRimMat });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 2.2, 24), nTowerConcreteMat);
    collar.position.y = 6.2;
    tGrp.add(collar); origMats.push({ mesh: collar, mat: nTowerConcreteMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 0, h: 6.5, origMats });
  }

  // Tier 1: Tapered Concrete Shaft (y: 6.5..35.0)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 6.5;
    const origMats = [];
    const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 3.05, 28.5, 28), nTowerConcreteMat);
    shaftMesh.position.y = 14.25; shaftMesh.castShadow = true; shaftMesh.receiveShadow = true;
    tGrp.add(shaftMesh); hitMeshes.push(shaftMesh); origMats.push({ mesh: shaftMesh, mat: nTowerConcreteMat });
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 6.5, h: 28.5, origMats });
  }

  // Tier 2: 2-Tier Glazed Circular Observatory Drum (y: 35.0..49.0)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 35.0;
    const origMats = [];
    // Dark stepped underside cone + metallic ribs
    const under = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 2.7, 2.6, 28), nTowerUnderMat);
    under.position.y = 1.3; under.castShadow = true;
    tGrp.add(under); hitMeshes.push(under); origMats.push({ mesh: under, mat: nTowerUnderMat });

    // Lower wide glazed observatory drum (2 glazed bands + rim rings)
    const lowRim1 = new THREE.Mesh(new THREE.CylinderGeometry(7.55, 7.55, 0.65, 32), nTowerRimMat);
    lowRim1.position.y = 2.85;
    tGrp.add(lowRim1); origMats.push({ mesh: lowRim1, mat: nTowerRimMat });

    const lowGlass = new THREE.Mesh(new THREE.CylinderGeometry(7.25, 7.25, 4.4, 32), nTowerGlassMat);
    lowGlass.position.y = 5.3; lowGlass.castShadow = true;
    tGrp.add(lowGlass); hitMeshes.push(lowGlass); origMats.push({ mesh: lowGlass, mat: nTowerGlassMat });

    const midRim = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 0.6, 32), nTowerRimMat);
    midRim.position.y = 5.3;
    tGrp.add(midRim); origMats.push({ mesh: midRim, mat: nTowerRimMat });

    const lowRimTop = new THREE.Mesh(new THREE.CylinderGeometry(7.55, 7.55, 0.65, 32), nTowerRimMat);
    lowRimTop.position.y = 7.75;
    tGrp.add(lowRimTop); origMats.push({ mesh: lowRimTop, mat: nTowerRimMat });

    // Upper narrower observatory drum
    const upGlass = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.15, 3.6, 28), nTowerGlassMat);
    upGlass.position.y = 9.85; upGlass.castShadow = true;
    tGrp.add(upGlass); hitMeshes.push(upGlass); origMats.push({ mesh: upGlass, mat: nTowerGlassMat });

    const upRim = new THREE.Mesh(new THREE.CylinderGeometry(6.45, 6.45, 0.65, 28), nTowerRimMat);
    upRim.position.y = 11.95;
    tGrp.add(upRim); origMats.push({ mesh: upRim, mat: nTowerRimMat });

    // Rooftop louver equipment drum
    const louver = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 2.0, 24), nTowerRimMat);
    louver.position.y = 13.15;
    tGrp.add(louver); origMats.push({ mesh: louver, mat: nTowerRimMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 35.0, h: 14.0, origMats });
  }

  // Tier 3: Red & White Banded Broadcast Lattice Mast + Beacon (y: 49.0..78.0)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 49.0;
    const origMats = [];
    // Banded mast core + 4-corner tapered struts matching LocationQuest's red/white rhythm
    const bands = [
      [0.0, 5.5, 2.9, 2.2, nTowerRedMat],
      [5.5, 11.0, 2.2, 2.0, nTowerWhiteMat],
      [11.0, 16.5, 2.0, 1.6, nTowerRedMat],
      [16.5, 21.5, 1.6, 1.15, nTowerWhiteMat],
      [21.5, 25.0, 1.15, 0.72, nTowerRedMat]
    ];
    bands.forEach(([y0, y1, r0, r1, mat]) => {
      const bh = y1 - y0;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(r1 * 0.58, r0 * 0.58, bh, 12), mat);
      core.position.y = (y0 + y1) * 0.5;
      core.castShadow = true;
      tGrp.add(core); hitMeshes.push(core); origMats.push({ mesh: core, mat });
      // 4 corner lattice posts
      for (let s = 0; s < 4; s++) {
        const ang = s * Math.PI * 0.5 + Math.PI * 0.25;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, bh, 6), mat);
        const rMid = (r0 + r1) * 0.5;
        post.position.set(Math.cos(ang) * rMid, (y0 + y1) * 0.5, Math.sin(ang) * rMid);
        tGrp.add(post); origMats.push({ mesh: post, mat });
      }
    });
    // 3 Circular broadcast maintenance platforms
    [[4.5, 3.2, nTowerRedMat], [11.0, 2.75, nTowerRedMat], [17.0, 2.25, nTowerWhiteMat]].forEach(([py, pr, pmat]) => {
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 0.85, 0.45, 20), pmat);
      plat.position.y = py;
      tGrp.add(plat); origMats.push({ mesh: plat, mat: pmat });
    });
    // Top white antenna cylinder + steel needle + glowing red aviation beacon
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.8, 12), nTowerWhiteMat);
    antBase.position.y = 26.4;
    tGrp.add(antBase); origMats.push({ mesh: antBase, mat: nTowerWhiteMat });
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 2.8, 8), steelTrimMat);
    needle.position.y = 28.8;
    tGrp.add(needle); origMats.push({ mesh: needle, mat: steelTrimMat });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), nTowerBeaconMat);
    beacon.position.y = 30.3;
    tGrp.add(beacon); origMats.push({ mesh: beacon, mat: nTowerBeaconMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 49.0, h: 29.0, origMats });
  }

  return registerDestructibleBuilding({
    name: 'N서울타워',
    group: g, pivot, coreMesh, hitMeshes, tiers,
    x, z, baseY, w: 18, h: totalH, d: 18, isLandmark: true, facadeMat: nTowerConcreteMat
  });
}

// --- 3. SEOUL LANDMARK: 종로타워 (Modeled after LocationQuest jongno-tower.js) ---
export function addJongnoTower(x, z) {
  const baseY = sampleTerrainHeight(x, z);
  const w = 18.0, d = 14.0, totalH = 44.0;
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  addFoundationPlinth(g, w, d, 5.0);

  const pivot = new THREE.Group();
  g.add(pivot);
  const coreMesh = buildInternalCore(w * 0.8, 30, d * 0.8);
  pivot.add(coreMesh);

  const hitMeshes = [];
  const tiers = [];
  const coreOffsets = [[-w * 0.36, -d * 0.34], [w * 0.36, d * 0.34], [w * 0.32, -d * 0.26]];

  // Tier 0: Recessed Dark Glass Lobby + Steel Entry Canopy (y: 0..5.2)
  {
    const tGrp = new THREE.Group();
    const origMats = [];
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 5.2, d * 0.88), lobbyGlassMat);
    lobby.position.y = 2.6; lobby.castShadow = true;
    tGrp.add(lobby); hitMeshes.push(lobby); origMats.push({ mesh: lobby, mat: lobbyGlassMat });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.38, 4.0), steelTrimMat);
    canopy.position.set(0, 3.8, d * 0.48 + 1.4);
    tGrp.add(canopy); origMats.push({ mesh: canopy, mat: steelTrimMat });
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.65, d + 0.4), charcoalMetalMat);
    band.position.y = 5.0;
    tGrp.add(band); origMats.push({ mesh: band, mat: charcoalMetalMat });
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 0, h: 5.2, origMats });
  }

  // Tier 1: Main Curtain-Wall Body + 3 Cylindrical Silver Cores (y: 5.2..27.5)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 5.2;
    const origMats = [];
    const bodyH = 22.3;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), bldCurtainMat);
    body.position.y = bodyH * 0.5; body.castShadow = true; body.receiveShadow = true;
    tGrp.add(body); hitMeshes.push(body); origMats.push({ mesh: body, mat: bldCurtainMat });

    coreOffsets.forEach(([cx, cz]) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, bodyH + 0.6, 18), steelTrimMat);
      cyl.position.set(cx, bodyH * 0.5, cz); cyl.castShadow = true;
      tGrp.add(cyl); origMats.push({ mesh: cyl, mat: steelTrimMat });
    });
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 5.2, h: bodyH, origMats });
  }

  // Tier 2: Iconic Open Sky Gap — 3 Exposed Silver Cores + Collar Rings + Diagonal Truss (y: 27.5..35.5)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 27.5;
    const origMats = [];
    const gapH = 8.0;
    coreOffsets.forEach(([cx, cz]) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, gapH, 18), steelTrimMat);
      cyl.position.set(cx, gapH * 0.5, cz); cyl.castShadow = true;
      tGrp.add(cyl); hitMeshes.push(cyl); origMats.push({ mesh: cyl, mat: steelTrimMat });
      [0.6, 4.0, 7.2].forEach(ry => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.38, 0.5, 18), charcoalMetalMat);
        col.position.set(cx, ry, cz);
        tGrp.add(col); origMats.push({ mesh: col, mat: charcoalMetalMat });
      });
    });
    // Connecting truss beams under crown soffit
    const trussBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 1.3, 0.9), charcoalMetalMat);
    trussBar.position.set(0, gapH - 0.9, 0);
    tGrp.add(trussBar); origMats.push({ mesh: trussBar, mat: charcoalMetalMat });
    const trussCross = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, d * 0.92), charcoalMetalMat);
    trussCross.position.set(0, gapH - 0.9, 0);
    tGrp.add(trussCross); origMats.push({ mesh: trussCross, mat: charcoalMetalMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 27.5, h: gapH, origMats });
  }

  // Tier 3: Projecting Wider 3-Floor Dining Crown (y: 35.5..44.0)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 35.5;
    const origMats = [];
    const crownH = 8.5;
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(w * 1.14, 0.9, d * 1.14), charcoalMetalMat);
    soffit.position.y = 0.45;
    tGrp.add(soffit); origMats.push({ mesh: soffit, mat: charcoalMetalMat });

    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, crownH - 1.4, d * 1.12), bldCurtainMat);
    crown.position.y = 0.9 + (crownH - 1.4) * 0.5; crown.castShadow = true;
    tGrp.add(crown); hitMeshes.push(crown); origMats.push({ mesh: crown, mat: bldCurtainMat });

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.16, 0.65, d * 1.16), steelTrimMat);
    cap.position.y = crownH - 0.25;
    tGrp.add(cap); origMats.push({ mesh: cap, mat: steelTrimMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 35.5, h: crownH, origMats });
  }

  return registerDestructibleBuilding({
    name: '종로타워',
    group: g, pivot, coreMesh, hitMeshes, tiers,
    x, z, baseY, w: w * 1.12, h: totalH, d: d * 1.12, isLandmark: true, facadeMat: bldCurtainMat
  });
}

// --- 4. SEOUL LANDMARK: 교보타워 (Modeled after LocationQuest gangnam/towers.js) ---
export function addKyoboTower(x, z) {
  const baseY = sampleTerrainHeight(x, z);
  const w = 22.0, d = 16.0, totalH = 42.0;
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  addFoundationPlinth(g, w, d, 5.5);

  const pivot = new THREE.Group();
  g.add(pivot);
  const coreMesh = buildInternalCore(w * 0.78, 34, d * 0.75);
  pivot.add(coreMesh);

  const hitMeshes = [];
  const tiers = [];

  // Tier 0: Granite Podium Base (y: 0..4.5)
  {
    const tGrp = new THREE.Group();
    const origMats = [];
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 4.5, d + 0.6), charcoalMetalMat);
    base.position.y = 2.25; base.castShadow = true; base.receiveShadow = true;
    tGrp.add(base); hitMeshes.push(base); origMats.push({ mesh: base, mat: charcoalMetalMat });
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 0, h: 4.5, origMats });
  }

  // Tier 1 & Tier 2: Twin Red-Brick Slab Towers + Central Glass Atrium Block
  const midH = 15.5;
  for (let ti = 0; ti < 2; ti++) {
    const yStart = 4.5 + ti * midH;
    const tGrp = new THREE.Group();
    tGrp.position.y = yStart;
    const origMats = [];
    // Left & Right red-brick slab wings
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, midH, d), kyoboBrickMat);
      wing.position.set(sx * 7.2, midH * 0.5, 0); wing.castShadow = true; wing.receiveShadow = true;
      tGrp.add(wing); hitMeshes.push(wing); origMats.push({ mesh: wing, mat: kyoboBrickMat });
      // Stepped folded corner accent
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.6, midH, d + 0.7), kyoboBrickMat);
      step.position.set(sx * 7.2, midH * 0.5, 0);
      tGrp.add(step); origMats.push({ mesh: step, mat: kyoboBrickMat });
    }
    // Central connecting glass atrium block
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(7.6, midH * (ti === 1 ? 0.92 : 1.0), d * 0.76), bldCurtainMat);
    atrium.position.set(0, midH * (ti === 1 ? 0.46 : 0.5), 0); atrium.castShadow = true;
    tGrp.add(atrium); hitMeshes.push(atrium); origMats.push({ mesh: atrium, mat: bldCurtainMat });

    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: yStart, h: midH, origMats });
  }

  // Tier 3: Twin Glass Lantern Crowns (y: 35.5..42.0)
  {
    const tGrp = new THREE.Group();
    tGrp.position.y = 35.5;
    const origMats = [];
    const lanH = 6.5;
    for (const sx of [-1, 1]) {
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(6.6, lanH, d * 0.88), kyoboLanternMat);
      lantern.position.set(sx * 7.2, lanH * 0.5, 0); lantern.castShadow = true;
      tGrp.add(lantern); hitMeshes.push(lantern); origMats.push({ mesh: lantern, mat: kyoboLanternMat });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.55, d * 0.94), charcoalMetalMat);
      cap.position.set(sx * 7.2, lanH, 0);
      tGrp.add(cap); origMats.push({ mesh: cap, mat: charcoalMetalMat });
    }
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: 35.5, h: lanH, origMats });
  }

  return registerDestructibleBuilding({
    name: '교보타워',
    group: g, pivot, coreMesh, hitMeshes, tiers,
    x, z, baseY, w, h: totalH, d, isLandmark: true, facadeMat: kyoboBrickMat
  });
}

// --- 5. SEOUL LANDMARK: 삼성 서초사옥 스타일 스택드 글래스 타워 ---
export function addSamsungTower(x, z) {
  const baseY = sampleTerrainHeight(x, z);
  const w = 18.0, d = 15.0, totalH = 46.0;
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  addFoundationPlinth(g, w, d, 5.0);

  const pivot = new THREE.Group();
  g.add(pivot);
  const coreMesh = buildInternalCore(w * 0.72, 38, d * 0.72);
  pivot.add(coreMesh);

  const hitMeshes = [];
  const tiers = [];
  const tierDefs = [
    { y: 0, h: 14.0, scale: 1.0, shiftX: 0 },
    { y: 14.0, h: 16.5, scale: 0.94, shiftX: -1.4 },
    { y: 30.5, h: 15.5, scale: 0.88, shiftX: 1.2 }
  ];
  tierDefs.forEach((td, idx) => {
    const tGrp = new THREE.Group();
    tGrp.position.y = td.y;
    const origMats = [];
    if (idx > 0) {
      // Recessed dark mechanical slot between stacked blocks
      const slot = new THREE.Mesh(new THREE.BoxGeometry(w * td.scale * 0.9, 1.8, d * td.scale * 0.9), charcoalMetalMat);
      slot.position.set(td.shiftX, 0.9, 0);
      tGrp.add(slot); origMats.push({ mesh: slot, mat: charcoalMetalMat });
    }
    const bodyH = idx > 0 ? td.h - 1.8 : td.h;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * td.scale, bodyH, d * td.scale), bldSilverMat);
    body.position.set(td.shiftX, (idx > 0 ? 1.8 : 0) + bodyH * 0.5, 0);
    body.castShadow = true; body.receiveShadow = true;
    tGrp.add(body); hitMeshes.push(body); origMats.push({ mesh: body, mat: bldSilverMat });

    if (idx === 0) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.4, 3.8), steelTrimMat);
      canopy.position.set(0, 4.6, d * 0.5 + 1.5);
      tGrp.add(canopy); origMats.push({ mesh: canopy, mat: steelTrimMat });
    }
    if (idx === 2) {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * td.scale + 0.5, 0.55, d * td.scale + 0.5), steelTrimMat);
      crown.position.set(td.shiftX, td.h - 0.25, 0);
      tGrp.add(crown); origMats.push({ mesh: crown, mat: steelTrimMat });
    }
    pivot.add(tGrp);
    tiers.push({ grp: tGrp, localY: td.y, h: td.h, origMats });
  });

  return registerDestructibleBuilding({
    name: '서초 글래스 타워',
    group: g, pivot, coreMesh, hitMeshes, tiers,
    x, z, baseY, w, h: totalH, d, isLandmark: true, facadeMat: bldSilverMat
  });
}

// --- 4-STAGE STRUCTURAL DESTRUCTION ENGINE ---
function spawnBuildingFracture(b, pushDir, hitPt) {
  const dir = (pushDir && pushDir.lengthSq() > 1e-4)
    ? fractureDir.copy(pushDir).setY(0).normalize()
    : fractureDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
  const sideDir = side.set(-dir.z, 0, dir.x);
  const impact = hitPt ? impactAt.copy(hitPt) : impactAt.set(b.x - dir.x * b.w * 0.4, b.baseY + Math.min(4.0, b.h * 0.35), b.z - dir.z * b.d * 0.4);

  // 실제 건물은 시안보다 훨씬 넓은 것이 있어 조각 크기가 7m 안팎이 되게 나누고 아래에서 솎는다.
  // 지도의 건물은 속이 찬 덩어리 대신 벽 판으로 깨진다: 창 두 칸 폭, 한 층 높이.
  const nx = b.ring ? Math.max(2, Math.round(b.w / 4.8)) : (b.w >= 16 ? 3 : 2);
  const nz = b.ring ? Math.max(2, Math.round(b.d / 4.8)) : (b.d >= 16 ? 3 : 2);
  const ny = Math.max(2, Math.min(5, Math.round(b.h / 5.5)));
  const cw = b.w / nx, ch = Math.min(b.h, 24) / ny, cd = b.d / nz;
  const maxSpan = Math.hypot(b.w, b.h, b.d) + 1.0;

  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        const isShell = ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1 || iy === ny - 1;
        if (!isShell || Math.random() < 0.25) continue;
        if (b.ring && Math.random() > 70 / (2 * (nx + nz) * ny)) continue; // 넓은 건물은 조각을 솎아 개수를 묶는다

        let px = b.x - b.w * 0.5 + (ix + 0.5) * cw;
        const py = b.baseY + (iy + 0.5) * ch;
        let pz = b.z - b.d * 0.5 + (iz + 0.5) * cd;
        if (b.ring) {
          [px, pz] = field.turned(b, px - b.x, pz - b.z);
          if (field.gap(b, px, pz) > 1) continue;
        }

        const matPick = b.ring ? (Math.random() < 0.82 ? b.facadeMat : bldDmgMat) : (iy % 2 === 1 && Math.random() < 0.35) ? winMat : (Math.random() < 0.55 ? bldDmgMat : b.facadeMat);
        const piece = b.chunks.dequeue(), m = piece.mesh;
        skipId();
        m.geometry = pieceGeo(b, matPick, (ix === 0 || ix === nx - 1) && b.ring ? cd : cw);
        m.material = matPick;
        m.rotation.set(0, 0, 0);
        m.visible = true;
        m.scale.set(cw * (0.72 + Math.random() * 0.24), ch * (0.68 + Math.random() * 0.24), cd * (0.72 + Math.random() * 0.24));
        m.position.set(px, py, pz);
        if (b.ring) {
          m.rotation.y = b.yaw;
          if (ix === 0 || ix === nx - 1) m.scale.x = 0.45; else m.scale.z = 0.45;
        }
        m.castShadow = iy < 2;
        m.receiveShadow = true;

        const toChunk = delta.set(px - impact.x, py - impact.y, pz - impact.z);
        const dist = toChunk.length();
        const prox = Math.max(0.18, 1.0 - dist / maxSpan);
        const heightFrac = (py - b.baseY) / Math.max(1, b.h);
        const delay = Math.min(0.42, (dist / maxSpan) * 0.3 + heightFrac * 0.12);
        const latDot = toChunk.x * sideDir.x + toChunk.z * sideDir.z;
        const latPush = Math.sign(latDot || (Math.random() - 0.5)) * (1.8 + Math.random() * 3.4) * prox;
        const fwdSpeed = (4.0 + prox * 11.0 + heightFrac * 4.0) * (0.78 + Math.random() * 0.44);
        const upSpeed = prox * (3.2 + Math.random() * 4.5) - heightFrac * 1.2;

        piece.vel.set(
          dir.x * fwdSpeed + sideDir.x * latPush + (Math.random() - 0.5) * 2.2,
          upSpeed,
          dir.z * fwdSpeed + sideDir.z * latPush + (Math.random() - 0.5) * 2.2
        );
        const tumble = (1.3 + prox * 3.0) * (0.7 + Math.random() * 0.6);
        piece.angVel.set(
          dir.z * tumble + (Math.random() - 0.5) * 2.0,
          (Math.random() - 0.5) * 2.4,
          -dir.x * tumble + (Math.random() - 0.5) * 2.0
        );

        piece.delay = delay;
        piece.age = 0;
        piece.halfH = Math.min(cw, ch, cd) * 0.42;
        piece.settled = piece.bounced = false;
        fracturedChunks.push(piece);
      }
    }
  }
}

// 4-Mode Structural Collapse Engine:
//   1) 'cake'    : 제자리 케이크 붕괴 (층 사이 먼지 분출 + 수직 압축 침강)
//   2) 'shatter' : 콘크리트 폭산 (피격점 중심 고밀도 콘크리트/철근 비산 + 석회 분진 폭발)
//   3) 'scatter' : 메쉬 파편 비산 + 연기·먼지 확산 (전차 충돌/고충격 시 메쉬 덩어리·연기·먼지 광범위 산개)
//   4) 'topple'  : 랜드마크/고층 전도 절단 (상부 통째로 꺾이며 공중 분리 + 2차 지면 강타)
export function spawnFloorDust(cx, cy, cz, radius, count) {
  if (field.ready) { field.floorDust(cx, cy, cz, radius, count); return; }
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * radius * 1.3, z = (Math.random() - 0.5) * radius * 1.3;
    const direction = Math.random() * Math.PI * 2;
    const speed = .6 + Math.random() ** 2 * 6;
    late.spawnSprite({
      pos: spriteAt.set(cx + x, cy + Math.random() * .8, cz + z),
      vel: spriteVelocity.set(Math.cos(direction) * speed, 0.4 + Math.random() * 1.4, Math.sin(direction) * speed),
      color: i % 2 === 0 ? 0xa5a096 : 0x7e7972,
      size0: 2.2, size1: 11.5,
      life: 2.1 + Math.random() * 1.1,
      drag: 0.91, grav: 0.25, opacity: 0.62, useCloud: true, rotVel: (Math.random() - 0.5) * 1.1
    });
  }
}

function spawnConcreteShatter(b, hitPt, dir) {
  const origin = hitPt
    ? burstAt.copy(hitPt)
    : burstAt.set(b.x, b.baseY + b.h * 0.38, b.z);
  // High-density concrete chunks & rebar blasting radially outward
  const burstCount = b.isTall ? 44 : 30;
  for (let i = 0; i < burstCount; i++) {
    const isRebar = i % 6 === 5;
    const s = 0.32 + Math.random() * 1.05;
    const matPick = isRebar ? rebarMat : (i % 3 === 0 ? bldDmgMat : (i % 3 === 1 ? rubbleMat : b.facadeMat));
    const piece = debris.take(isRebar ? rebarGeo : pieceGeo(b, matPick, 1), matPick, i < 10), m = piece.mesh;
    if (isRebar) m.scale.set(1.15, 2.0 + Math.random() * 2.5, 1.15);
    else m.scale.set(s * (0.65 + Math.random() * 1.1), s * (0.35 + Math.random() * 0.7), s * (0.65 + Math.random() * 1.1));
    m.position.set(
      b.x + (Math.random() - 0.5) * b.w * 0.85,
      b.baseY + 1.0 + Math.random() * Math.min(b.h * 0.88, 22),
      b.z + (Math.random() - 0.5) * b.d * 0.85
    );
    const out = outward.copy(m.position).sub(origin);
    if (out.lengthSq() < 0.1) out.set(Math.random() - 0.5, 0.5, Math.random() - 0.5);
    out.normalize();
    const spd = 8.5 + Math.random() * 17.5;
    piece.vel.set(
      out.x * spd + dir.x * (3.5 + Math.random() * 5.0),
      4.5 + Math.random() * 12.5,
      out.z * spd + dir.z * (3.5 + Math.random() * 5.0)
    );
    piece.angVel.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11);
    piece.life = 4.8 + Math.random() * 2.4;
    piece.sizeY = isRebar ? 0.35 : m.scale.y * 0.5;
    concreteDebris.push(piece);
  }
  // Dense pulverized pale-gray concrete powder cloud + dark interior blast smoke
  const cloudN = b.isTall ? 34 : 22;
  for (let i = 0; i < cloudN; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 4.0 + Math.random() * 12.0;
    const isDark = i % 4 === 0;
    late.spawnSprite({
      pos: spriteAt.set(b.x + (Math.random() - 0.5) * b.w * 0.7, b.baseY + 1.5 + Math.random() * Math.min(b.h * 0.7, 16), b.z + (Math.random() - 0.5) * b.d * 0.7),
      vel: spriteVelocity.set(Math.cos(ang) * spd + dir.x * 3.0, 2.5 + Math.random() * 7.5, Math.sin(ang) * spd + dir.z * 3.0),
      color: isDark ? 0x484642 : (i % 2 === 0 ? 0xb5b0a6 : 0x8d8880),
      size0: 2.8, size1: 15.5,
      life: 2.5 + Math.random() * 1.4,
      drag: 0.91, grav: 0.55, opacity: isDark ? 0.58 : 0.68, useCloud: true, rotVel: (Math.random() - 0.5) * 1.5
    });
  }
}

export function collapseBuilding(b, pushDir, hitPt, forcedMode) {
  if (!b || b.state !== 'intact') return;
  if (b.ring && field.beforeCollapse(b, pushDir, hitPt)) return;
  b.state = 'collapsing';
  b.hp = 0;
  clearScars(b);
  const dir = (pushDir && pushDir.lengthSq() > 1e-4)
    ? collapseDir.copy(pushDir).setY(0).normalize()
    : collapseDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();

  const mode = forcedMode || b.collapseMode || 'scatter';

  audio.playBuildingCollapse(b.isTall);
  late.camShake = Math.min(0.65, late.camShake + (b.isLandmark ? 0.48 : (mode === 'shatter' ? 0.36 : 0.26)));

  // Persistent ground ruin mound underneath
  b.rubbleMesh = createRubbleMound(b);
  if (b.coreMesh) b.coreMesh.visible = false;
  const toppleAxis = topple.set(-dir.z, 0, dir.x).normalize();

  if (mode === 'cake') {
    // MODE 1: 제자리 케이크 붕괴 — 각 층이 수직으로 차례대로 주저앉으며 층 사이 먼지 분출
    b.tiers.forEach((tier, idx) => {
      if (idx <= 1) tier.origMats.forEach(om => { om.mesh.material = bldDmgMat; });

      const ft = looseTier(tier);
      Object.assign(ft, {
        mode: 'cake',
        vel: ft.vel.set((Math.random() - 0.5) * 0.4, -1.8, (Math.random() - 0.5) * 0.4),
        toppleAxis: ft.toppleAxis.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
        rotSpeed: 0.04 + Math.random() * 0.06,
        yawSpin: (Math.random() - 0.5) * 0.05,
        delay: idx * 0.16,
        age: 0,
        dustBurstDone: false,
        hitGround: false, settled: false, sinkTimer: 0,
        isTopTier: idx === b.tiers.length - 1,
        targetRestY: b.baseY + 0.35 + idx * 0.42
      });
      fallingTiers.push(ft);
    });
    // 바닥 먼지와 가벼운 파편
    spawnFloorDust(b.x, b.baseY + 1.2, b.z, Math.max(b.w, b.d) * 0.55, 16);
    spawnBuildingDebris(b.x, b.baseY + 1.5, b.z, b.w, b.h * 0.6, b.d, 14, noPush);
  } else if (mode === 'shatter') {
    // MODE 2: 콘크리트 폭산 — 외벽이 산산조각 비산 + 고밀도 콘크리트 파편·철근·석회 분진 폭발
    b.tiers.forEach(tier => { tier.grp.visible = false; });
    spawnConcreteShatter(b, hitPt, dir);
    spawnBuildingFracture(b, dir, hitPt);
    b.state = 'ruined';
  } else if (mode === 'scatter') {
    // MODE 3: 메쉬 파편 비산 + 짙은 연기·콘크리트 파편·먼지 광범위 확산
    b.tiers.forEach((tier, idx) => {
      if (idx === 0) tier.origMats.forEach(om => { om.mesh.material = bldDmgMat; });

      const frac = (idx + 1) / Math.max(1, b.tiers.length);
      const ft = looseTier(tier);
      Object.assign(ft, {
        mode: 'scatter',
        vel: ft.vel.set(
          dir.x * (5.0 + frac * 8.5) + (Math.random() - 0.5) * 4.2,
          2.5 + Math.random() * 4.2,
          dir.z * (5.0 + frac * 8.5) + (Math.random() - 0.5) * 4.2
        ),
        toppleAxis: ft.toppleAxis.copy(toppleAxis),
        rotSpeed: 0.75 + Math.random() * 0.85,
        yawSpin: (Math.random() - 0.5) * 1.1,
        delay: idx * 0.06,
        age: 0,
        hitGround: false, settled: false, sinkTimer: 0,
        isTopTier: idx >= b.tiers.length - 1
      });
      fallingTiers.push(ft);
    });
    spawnBuildingFracture(b, dir, hitPt);
    spawnBuildingDebris(b.x, b.baseY + 2.0, b.z, b.w, b.h, b.d, b.isTall ? 32 : 22, dir);
    // Mixed dark smoke + concrete dust billowing along impact scatter trail
    const puffCount = b.isTall ? 34 : 24;
    for (let i = 0; i < puffCount; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.15;
      const cosS = Math.cos(spread), sinS = Math.sin(spread);
      const vx = dir.x * cosS - dir.z * sinS;
      const vz = dir.x * sinS + dir.z * cosS;
      const spd = 4.5 + Math.random() * 11.5;
      const isSmoke = i % 3 === 0;
      late.spawnSprite({
        pos: spriteAt.set(b.x + (Math.random() - 0.5) * b.w * 0.8, b.baseY + 1.0 + Math.random() * Math.min(b.h * 0.65, 14), b.z + (Math.random() - 0.5) * b.d * 0.8),
        vel: spriteVelocity.set(vx * spd, 1.8 + Math.random() * 5.8, vz * spd),
        color: isSmoke ? 0x3b3936 : (i % 2 === 0 ? 0x9c978e : 0x76726b),
        size0: isSmoke ? 3.0 : 3.8, size1: isSmoke ? 14.5 : 16.5,
        life: 2.6 + Math.random() * 1.5,
        drag: 0.92, grav: isSmoke ? 1.1 : 0.55, opacity: isSmoke ? 0.56 : 0.65, useCloud: true, rotVel: (Math.random() - 0.5) * 1.3
      });
    }
  } else {
    // MODE 4: 고층/랜드마크 전도·절단 붕괴 ('topple')
    b.tiers.forEach((tier, idx) => {
      if (idx === 0) tier.origMats.forEach(om => { om.mesh.material = bldDmgMat; });

      const frac = (idx + 1) / Math.max(1, b.tiers.length);
      const ft = looseTier(tier);
      Object.assign(ft, {
        mode: 'topple',
        vel: ft.vel.set(dir.x * (2.2 + frac * 12.0) + (Math.random() - 0.5) * 1.4, 1.2 + frac * 2.8, dir.z * (2.2 + frac * 12.0) + (Math.random() - 0.5) * 1.4),
        toppleAxis: ft.toppleAxis.copy(toppleAxis),
        rotSpeed: 0.52 + frac * 0.82,
        yawSpin: (Math.random() - 0.5) * 0.35,
        delay: idx * 0.08,
        age: 0,
        hitGround: false, settled: false, sinkTimer: 0,
        isTopTier: idx >= b.tiers.length - 2
      });
      fallingTiers.push(ft);
    });
    spawnBuildingFracture(b, dir, hitPt);
    spawnBuildingDebris(b.x, b.baseY + 2.0, b.z, b.w, b.h, b.d, 28, dir);
    const puffCount = 36;
    for (let i = 0; i < puffCount; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.25;
      const cosS = Math.cos(spread), sinS = Math.sin(spread);
      const vx = dir.x * cosS - dir.z * sinS;
      const vz = dir.x * sinS + dir.z * cosS;
      const spd = 3.5 + Math.random() * 10.5;
      late.spawnSprite({
        pos: spriteAt.set(b.x + (Math.random() - 0.5) * b.w * 0.75, b.baseY + 1.2 + Math.random() * Math.min(b.h * 0.55, 16), b.z + (Math.random() - 0.5) * b.d * 0.75),
        vel: spriteVelocity.set(vx * spd, 1.8 + Math.random() * 6.5, vz * spd),
        color: i % 3 === 0 ? 0x5c5853 : 0x918c84,
        size0: 4.4, size1: 18.0,
        life: 3.4 + Math.random() * 1.5,
        drag: 0.93, grav: 0.65, opacity: 0.66, useCloud: true, rotVel: (Math.random() - 0.5) * 1.0
      });
    }
  }

  b.group.visible = false;
}

const hitDirection = new THREE.Vector3();
export function damageBuilding(b, dmg, hitPt, pushDir) {
  if (!b || b.state !== 'intact') return;
  if (b.ring) field.beforeDamage(b, dmg);
  b.hp = Math.max(0, b.hp - dmg);
  b.shake = Math.min(1.0, b.shake + (b.isTall ? 0.45 : 0.75));
  const hpRatio = b.hp / b.maxHp;
  const dir = (pushDir && pushDir.lengthSq() > 1e-4) ? hitDirection.copy(pushDir).setY(0).normalize() : null;

  // Stage 1: Localized Facade Breach (<= 65% HP)
  if (hpRatio <= 0.65 && b.damageStage < 1) {
    b.damageStage = 1;
    // Char lower/hit tier slightly & show structural stress
    if (b.tiers[0]) b.tiers[0].origMats.forEach((om, k) => { if (k % 2 === 0) om.mesh.material = bldDmgMat; });
  }
  // Stage 2: Structural Compromise & Exposed Core + Permanent Lean (<= 32% HP)
  if (hpRatio <= 0.32 && b.damageStage < 2) {
    b.damageStage = 2;
    if (b.coreMesh) b.coreMesh.visible = true;
    if (b.tiers.length > 1) {
      b.tiers[1].origMats.forEach((om, k) => { if (k === 0) om.mesh.material = bldDmgMat; });
    }
    if (dir && b.ring) field.setLean(b, -dir.z, 0, dir.x);
    else if (dir) b.leanAxis.set(-dir.z, 0, dir.x).normalize();
    b.targetLean = b.isLandmark ? 0.085 : 0.11; // visible structural tilt before final collapse
    audio.playBuildingChip();
  }

  if (hitPt) {
    // Leave scorched structural breach + protruding rebar on facade before collapse
    if (b.ring) field.chip(b, hitPt, dir, dmg); // 지도 전투: 벽에 금을 내고 조각을 떨어뜨린다
    else if (b.hp > 0 && b.craters.length < 14) {
      const gougeGrp = b.scars.dequeue();
      gougeGrp.visible = true;
      skipId();
      gougeGrp.position.copy(hitPt);
      const scar = gougeGrp.children[0];
      skipId();
      scar.scale.set(2.2 + Math.random() * 1.4, 1.9 + Math.random() * 1.2, 2.2 + Math.random() * 1.4);
      scar.rotation.set(Math.random() * 0.4, Math.random() * 3, Math.random() * 0.4);
      for (let r = 0; r < 2; r++) {
        const rod = gougeGrp.children[1 + r];
        skipId();
        rod.scale.set(1.0, 1.5 + Math.random() * 1.2, 1.0);
        rod.rotation.set(Math.random() * 1.4, Math.random() * 3.1, Math.random() * 1.4);
      }
      b.craters.push(gougeGrp);
    }
    if (!b.ring) spawnBuildingDebris(hitPt.x, Math.max(b.baseY + 0.8, hitPt.y), hitPt.z, 3.0, 3.0, 3.0, 8, dir);
    for (let i = b.ring ? 8 : 0; i < 8; i++) {
      const dx = dir ? dir.x * (3 + Math.random() * 7) : (Math.random() - 0.5) * 6;
      const dz = dir ? dir.z * (3 + Math.random() * 7) : (Math.random() - 0.5) * 6;
      late.spawnSprite({
        pos: spriteAt.copy(hitPt),
        vel: spriteVelocity.set(dx + (Math.random() - 0.5) * 3.5, 1.8 + Math.random() * 3.8, dz + (Math.random() - 0.5) * 3.5),
        color: 0x7c7770, size0: 1.8, size1: 6.4, life: 1.5 + Math.random() * 0.7,
        drag: 0.93, grav: 0.5, opacity: 0.58, useCloud: true, rotVel: (Math.random() - 0.5) * 1.2
      });
    }
  }
  if (b.hp <= 0) collapseBuilding(b, dir, hitPt);
  else if (hitPt && !(dmg <= 2 && audio.playBulletHit('concrete', hitPt))) audio.playBuildingChip();
}

export function resetBuildings() {
  if (field.ready) { field.restore(); return; }
  for (const chunk of fracturedChunks) chunk.recycle();
  for (const ft of fallingTiers) ft.recycle();
  fracturedChunks.length = 0;
  fallingTiers.length = 0;

  destructibleBuildings.forEach(b => {
    b.hp = b.maxHp;
    b.state = 'intact';
    b.damageStage = 0;
    b.leanAngle = 0;
    b.targetLean = 0;
    b.shake = 0;
    b.hitCooldown = 0;
    b.smokeAcc = 0;
    b.group.visible = true;
    b.group.position.set(b.x, b.baseY, b.z);
    b.pivot.rotation.set(0, 0, 0);
    b.pivot.position.set(0, 0, 0);
    if (b.coreMesh) b.coreMesh.visible = false;

    // 원래 층은 기둥에 붙어 있다. 자세와 재질만 돌린다.
    b.tiers.forEach(tier => {
      tier.grp.visible = true;
      tier.grp.position.set(0, tier.localY, 0);
      tier.grp.rotation.set(0, 0, 0);
      tier.grp.scale.set(1, 1, 1);
      tier.origMats.forEach(om => { om.mesh.material = om.mat; });
    });

    if (b.rubbleMesh) { b.rubbleMesh.visible = false; b.mounds.release(b.rubbleMesh); b.rubbleMesh = null; }
    clearScars(b);
  });
}

export function resolveTankBuildingCollisions(dt, sinY, cosY, drive) {
  if (!refBuildings.visible) return;
  const tankR = 6.2, tankH = 8.9;
  field.ramPiers?.(dt, sinY, cosY, drive, tankR);
  const nearby = buildingsNear(tankRoot.position.x, tankRoot.position.z, 8);
  for (let i = 0; i < nearby.length; i++) {
    const b = nearby[i];
    if (b.hitCooldown > 0) b.hitCooldown = Math.max(0, b.hitCooldown - dt);
    // 길 위에 뜬 역과 덮개(b.over) 밑으로는 지나간다.
    if (b.state !== 'intact' || b.isDeck || b.over) continue;
    // 고가 위에서는 발밑의 건물을, 밑에서는 머리 위의 건물을 지나간다.
    const { y } = tankRoot.position;
    if (y >= b.baseY + b.h || y + tankH <= b.baseY) continue;
    const hw = b.w * 0.5, hd = b.d * 0.5;
    let cx = THREE.MathUtils.clamp(tankRoot.position.x, b.x - hw, b.x + hw);
    let cz = THREE.MathUtils.clamp(tankRoot.position.z, b.z - hd, b.z + hd);
    if (b.ring) [cx, cz] = field.touch(b, tankRoot.position.x, tankRoot.position.z);
    const dx = tankRoot.position.x - cx;
    const dz = tankRoot.position.z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist >= tankR) continue;

    const travelDir = travel.set(sinY * Math.sign(drive.linearVel || 1), 0, cosY * Math.sign(drive.linearVel || 1));
    const contactPt = contact.set(cx, b.baseY + 3.0, cz);
    if (b.ring) { field.ram(b, dt, dx, dz, dist, tankR, drive, travelDir, contactPt); continue; }
    if (!b.isTall) {
      late.steeringPolicy.vL *= 0.42;
      late.steeringPolicy.vR *= 0.42;
      late.steeringPolicy.pitchVel -= 0.44 * Math.sign(drive.linearVel || 1);
      late.steeringPolicy.rollVel += (Math.random() - 0.5) * 0.34;
      collapseBuilding(b, travelDir, contactPt, Math.random() < 0.55 ? 'scatter' : 'shatter');
    } else {
      const nx = dist > 1e-4 ? dx / dist : (Math.abs(tankRoot.position.x - b.x) / hw > Math.abs(tankRoot.position.z - b.z) / hd ? Math.sign(tankRoot.position.x - b.x || 1) : 0);
      const nz = dist > 1e-4 ? dz / dist : (nx === 0 ? Math.sign(tankRoot.position.z - b.z || 1) : 0);
      const push = tankR - dist;
      tankRoot.position.x += nx * push;
      tankRoot.position.z += nz * push;
      if (Math.abs(drive.linearVel) > 0.8 && b.hitCooldown <= 0) {
        b.hitCooldown = 0.42;
        late.steeringPolicy.vL *= 0.35;
        late.steeringPolicy.vR *= 0.35;
        late.steeringPolicy.pitchVel -= 0.32 * Math.sign(drive.linearVel || 1);
        late.camShake = Math.min(0.45, late.camShake + 0.14);
        damageBuilding(b, 130, contactPt, travelDir);
      }
    }
  }
}
