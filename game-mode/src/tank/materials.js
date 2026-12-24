import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { generateArmorPBRMaps } from '../textures/armor-pbr.js';
import { fitted } from '../../../game-map/src/pictures/fitted.js';
import { sizes } from '../../../game-map/src/world-real/picture-size.js';


// ============================================================
// 4. MATERIALS & PROCEDURAL BEVEL / UV NORMALIZATION HELPERS
// ============================================================
export const pbr = generateArmorPBRMaps(sizes.armor);
export const armorMat = new THREE.MeshStandardMaterial({
  map: pbr.map, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(1.35, 1.35),
  roughnessMap: pbr.roughnessMap, metalnessMap: pbr.metalnessMap,
  roughness: 0.78, metalness: 0.85, envMapIntensity: 1.05
});
export const appliqueMat = new THREE.MeshStandardMaterial({
  color: 0x4b514c, map: pbr.map, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(1.18, 1.18),
  roughnessMap: pbr.roughnessMap, metalnessMap: pbr.metalnessMap,
  roughness: 0.72, metalness: 0.82, envMapIntensity: 1.05
});
export const darkSteelMat = new THREE.MeshStandardMaterial({
  color: 0x26292d, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
  roughness: 0.48, metalness: 0.86, envMapIntensity: 1.15
});
export const trussMat = new THREE.MeshStandardMaterial({
  color: 0x2e3134, roughness: 0.62, metalness: 0.80, envMapIntensity: 1.0
});
export const hydraulicMat = new THREE.MeshStandardMaterial({
  color: 0xa4acb2, roughness: 0.22, metalness: 0.96, envMapIntensity: 1.3
});
function generateTrackBandMaps(side = 256) {
  const size = 256;
  const albC = document.createElement('canvas'); albC.width = albC.height = size;
  const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = size;
  const alb = albC.getContext('2d');
  const hgt = hgtC.getContext('2d');

  alb.fillStyle = '#242629'; alb.fillRect(0, 0, size, size);
  hgt.fillStyle = '#505050'; hgt.fillRect(0, 0, size, size);

  // Recessed hinge-pin seam across top/bottom edge (1 tile = 1 link pitch)
  alb.fillStyle = '#0f1012'; alb.fillRect(0, 0, size, 24); alb.fillRect(0, size - 24, size, 24);
  hgt.fillStyle = '#141414'; hgt.fillRect(0, 0, size, 24); hgt.fillRect(0, size - 24, size, 24);

  // Steel link plate + central guide channel + twin pad impressions
  alb.fillStyle = '#34373b'; alb.fillRect(14, 34, 96, size - 68); alb.fillRect(size - 110, 34, 96, size - 68);
  hgt.fillStyle = '#b8b8b8'; hgt.fillRect(14, 34, 96, size - 68); hgt.fillRect(size - 110, 34, 96, size - 68);
  // Center connector bar & pin bosses
  alb.fillStyle = '#181a1c'; alb.fillRect(114, 24, 28, size - 48);
  hgt.fillStyle = '#282828'; hgt.fillRect(114, 24, 28, size - 48);
  // Polished steel edge wear + subtle rust dust in grooves
  alb.fillStyle = 'rgba(155,162,170,0.28)'; alb.fillRect(0, 26, 12, size - 52); alb.fillRect(size - 12, 26, 12, size - 52);
  alb.fillStyle = 'rgba(110,62,32,0.24)'; alb.fillRect(0, 18, size, 10); alb.fillRect(0, size - 28, size, 10);

  const nrmC = document.createElement('canvas'); nrmC.width = nrmC.height = size;
  const nrm = nrmC.getContext('2d');
  const src = hgt.getImageData(0, 0, size, size).data;
  const out = nrm.createImageData(size, size);
  const sampleH = (x, y) => src[((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y - 1) + 2 * sampleH(x + 1, y) + sampleH(x + 1, y + 1)) -
                 (sampleH(x - 1, y - 1) + 2 * sampleH(x - 1, y) + sampleH(x - 1, y + 1));
      const dy = (sampleH(x - 1, y + 1) + 2 * sampleH(x, y + 1) + sampleH(x + 1, y + 1)) -
                 (sampleH(x - 1, y - 1) + 2 * sampleH(x, y - 1) + sampleH(x + 1, y - 1));
      const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out.data[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  nrm.putImageData(out, 0, 0);
  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const paint = fitted(albC, side), bump = fitted(nrmC, side);
  const mapL = wrap(paint, true), nrmL = wrap(bump, false);
  const mapR = wrap(paint, true), nrmR = wrap(bump, false);
  return { mapL, nrmL, mapR, nrmR };
}
export const trackBandMaps = generateTrackBandMaps(sizes.track);
export const trackBandMatL = new THREE.MeshStandardMaterial({
  map: trackBandMaps.mapL, normalMap: trackBandMaps.nrmL, normalScale: new THREE.Vector2(1.25, 1.25),
  roughness: 0.78, metalness: 0.62, envMapIntensity: 0.85
});
export const trackBandMatR = new THREE.MeshStandardMaterial({
  map: trackBandMaps.mapR, normalMap: trackBandMaps.nrmR, normalScale: new THREE.Vector2(1.25, 1.25),
  roughness: 0.78, metalness: 0.62, envMapIntensity: 0.85
});
export const treadMat = new THREE.MeshStandardMaterial({
  color: 0x26282b, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.55, 0.55),
  roughness: 0.72, metalness: 0.70, envMapIntensity: 0.95
});
export const gunMetalMat = new THREE.MeshStandardMaterial({
  color: 0x34383d, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.75, 0.75),
  roughness: 0.40, metalness: 0.88, envMapIntensity: 1.25
});
export const glowRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b24 });
export const glowAmberMat = new THREE.MeshBasicMaterial({ color: 0xff9d3b });
export const glowTealMat = new THREE.MeshStandardMaterial({ color: 0x1b4642, emissive: 0x35c9a8, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.4 });
export const normalDebugMat = new THREE.MeshNormalMaterial();
export const wireDebugMat = new THREE.MeshBasicMaterial({ color: 0x7be0a0, wireframe: true });

// Normalize UVs by physical world-meter scale (triplanar projection) so rivets & panel seams
// have identical crisp texel density across huge bustle blocks and small armor slabs alike.
export function normalizeWorldUVs(geo, tileMeters = 3.2) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !nrm || !uv) return geo;
  const inv = 1.0 / tileMeters;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv.setXY(i, x * inv, z * inv);
    } else if (ax >= ay && ax >= az) {
      uv.setXY(i, z * inv, y * inv);
    } else {
      uv.setXY(i, x * inv, y * inv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

// Helper: chamfered/beveled steel block (drop-in replacement for sharp BoxGeometry)
export function makeBeveledBox(w, h, d, mat, bevel = 0.06, segments = 2, tileMeters = 3.2) {
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const iw = Math.max(0.01, w - b * 2);
  const ih = Math.max(0.01, h - b * 2);
  const id = Math.max(0.01, d - b * 2);
  const hw = iw / 2, hh = ih / 2;
  const r = Math.min(b * 0.65, hw * 0.45, hh * 0.45);
  const sh = new THREE.Shape();
  sh.moveTo(-hw + r, -hh);
  sh.lineTo(hw - r, -hh);
  if (r > 0.002) sh.quadraticCurveTo(hw, -hh, hw, -hh + r);
  sh.lineTo(hw, hh - r);
  if (r > 0.002) sh.quadraticCurveTo(hw, hh, hw - r, hh);
  sh.lineTo(-hw + r, hh);
  if (r > 0.002) sh.quadraticCurveTo(-hw, hh, -hw, hh - r);
  sh.lineTo(-hw, -hh + r);
  if (r > 0.002) sh.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: id, bevelEnabled: b > 0.002, bevelThickness: b, bevelSize: b,
    bevelSegments: segments, curveSegments: 3
  });
  geo.translate(0, 0, -id / 2);
  normalizeWorldUVs(geo, tileMeters);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// Helper: create a 3D strut between two points
export function makeStrut(p1, p2, radius, mat) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
  m.position.copy(p1).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  return m;
}

// Helper: extruded bevelled 2D polygon along X axis (side profile [z, y] -> 3D block)
export function makeSideExtruded(pts2D, widthX, mat, bevel = 0.08, tileMeters = 3.4) {
  const sh = new THREE.Shape();
  pts2D.forEach(([z, y], idx) => { if (idx === 0) sh.moveTo(z, y); else sh.lineTo(z, y); });
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: widthX, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3
  });
  geo.translate(0, 0, -widthX / 2);
  geo.rotateY(-Math.PI / 2);
  normalizeWorldUVs(geo, tileMeters);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// Helper: extruded bevelled top-down 2D planform [x, z] along Y axis
export function makePlanExtruded(pts2D, heightY, mat, bevel = 0.08, tileMeters = 3.4) {
  const sh = new THREE.Shape();
  pts2D.forEach(([x, z], idx) => { if (idx === 0) sh.moveTo(x, z); else sh.lineTo(x, z); });
  sh.closePath();
  const innerH = Math.max(0.02, heightY - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: innerH, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3
  });
  geo.translate(0, 0, -innerH / 2);
  geo.rotateX(Math.PI / 2);
  normalizeWorldUVs(geo, tileMeters);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

/** 궤도 고리의 한 자리. 프레임마다 신발 수만큼 부르므로 답을 `at` 에 적는다. */
export function evalPolyLoop(segs, totalLen, u, at = {}) {
  let dist = ((u % 1) + 1) % 1 * totalLen;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (dist <= s.start + s.len || i === segs.length - 1) {
      const t = Math.max(0, Math.min(1, (dist - s.start) / s.len));
      at.z = s.a[0] + (s.b[0] - s.a[0]) * t;
      at.y = s.a[1] + (s.b[1] - s.a[1]) * t;
      at.rx = -s.ang;
      return at;
    }
  }
  at.z = at.y = at.rx = 0;
  return at;
}
