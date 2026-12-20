// 값(units/*.json) 하나로 게임에 서는 유닛을 만든다. 무리 이름과 움직이는 부분은 원본 유닛(meshes.js)과 같다.
// 정본: [유닛 자동기계](../../../README.md#유닛-자동기계)
import * as THREE from '../../compat/three.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from '../../tank/materials.js';
import { makeEnemyMuzzleFlash } from '../assets.js';
import { alongTrack } from './kit.js';
import { marksOf } from './marks.js';
import { raise } from './skeletons.js';
import { coordinates, layout, paintSkin } from './skin.js';

const bumps = { normalMap: pbr.normalMap }, plain = (color, roughness, metalness, k = .6, more = {}) => new THREE.MeshStandardMaterial({ color, ...bumps, normalScale: new THREE.Vector2(k, k), roughness, metalness, envMapIntensity: 1, ...more });
const shared = {
  steel: plain(0x151617, .6, .7), pad: plain(0x0a0c08, 1, 0, .25, { envMapIntensity: .5 }), gun: plain(0x16181a, .45, .8, .4), rubber: plain(0x080808, .95, .02, .5), bore: new THREE.MeshBasicMaterial({ color: 0x060607 }), cloth: plain(0x1d1b11, .96, 0, .9), brass: plain(0x6a4c12, .38, .8, .2),
  glass: new THREE.MeshStandardMaterial({ color: 0x10282c, roughness: .12, metalness: .5, envMapIntensity: 1.7 }), lens: new THREE.MeshStandardMaterial({ color: 0x040507, emissive: 0x0a0202, emissiveIntensity: .4, roughness: .08, metalness: .6, envMapIntensity: 1.9 }),
  light: new THREE.MeshStandardMaterial({ color: 0x9c9686, emissive: 0xffe2a8, emissiveIntensity: .35, roughness: .2, metalness: .2 }), tail: new THREE.MeshStandardMaterial({ color: 0x4a0b0b, emissive: 0xff2418, emissiveIntensity: .8, roughness: .3 }),
};
Object.assign(shared, {
  canopy: new THREE.MeshStandardMaterial({ color: 0x1b2a2e, roughness: .06, metalness: .55, envMapIntensity: 1.9, transparent: true, opacity: .62, depthWrite: false }), yellow: plain(0x8a5c08, .5, .15, .3), green: new THREE.MeshStandardMaterial({ color: 0x0b3a18, emissive: 0x2cff66, emissiveIntensity: 1.2, roughness: .3 }), nozzle: plain(0x1f1d1a, .42, .85, .6), bomb: plain(0x141a0e, .7, .3, .4),
});
for (const name of ['steel', 'gun', 'rubber', 'bore']) shared[name].userData.dark = true;
export const factoryMaterials = shared;

function generateTireTreadMat() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1c'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#2b2e31';
  for (let y = 0; y < 256; y += 24) {
    ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(120, y + 10); ctx.lineTo(120, y + 20); ctx.lineTo(10, y + 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(246, y + 12); ctx.lineTo(136, y + 22); ctx.lineTo(136, y + 32); ctx.lineTo(246, y + 22); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 5); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.08, roughness: 0.90, metalness: 0.08, envMapIntensity: 0.7 });
}

export const factoryTireMat = generateTireTreadMat();
factoryTireMat.userData.dark = true;

const texture = (canvas, srgb) => { const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const skins = new Map();
/** 그림 한 장의 긴 변. 휴대전화는 절반으로 그려 메모리를 4분의 1로 줄인다. */
export const skinSize = () => globalThis.matchMedia?.('(pointer: coarse)').matches ? 1024 : 2048;
/** 기종의 재질과 그림. 한 번만 칠한다. */
export function skinOf(spec, size = skinSize()) {
  const key = spec.id + size;
  if (!skins.has(key)) {
    const yard = raise(spec.kind, spec, 0), sheet = layout(yard.parts, size), art = paintSkin(sheet, yard.parts, spec.paint, marksOf(yard.spots ?? [], spec)), surface = texture(art.surface);
    const paint = new THREE.MeshStandardMaterial({ map: texture(art.color, true), normalMap: texture(art.normal), normalScale: new THREE.Vector2(1, 1), roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: .9 });
    paint.name = 'Skin ' + spec.id;
    skins.set(key, { sheet, paint, art, yard, materials: { ...shared, paint } });
  }
  return skins.get(key);
}

function tireUV({ geo, wheel }) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const angle = j => Math.atan2(p.getY(j) - wheel.y, p.getZ(j) - wheel.z) / (2 * Math.PI);
    const start = angle(i);
    for (let j = i; j < i + 3; j++) {
      const turn = angle(j) - start;
      uv[2 * j] = p.getX(j) * 2;
      uv[2 * j + 1] = start + turn - Math.round(turn);
    }
  }
  return uv;
}

/** 한 무리에서 재질이 같은 부품을 한 지오메트리로 잇는다. */
function merged(parts, sheet, tread) {
  let n = 0; for (const { geo } of parts) n += geo.attributes.position.count;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2); let at = 0;
  for (const part of parts) { const { position: p, normal: q } = part.geo.attributes; position.set(p.array, at * 3); normal.set(q.array, at * 3); uv.set(tread ? tireUV(part) : coordinates(part, sheet), at * 2); at += p.count; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return mergeVertices(geo, 1e-4);
}

const names = { body: 'bodyPivot', turret: 'turretGrp', gun: 'barrelRecoilGrp', mg: 'mgGrp', chin: 'chinGunGrp', rotor: 'mainRotor', tail: 'tailRotor' };
const rules = { // 체력·반지름·겨누는 높이·체력 막대는 게임 규칙이라 종류마다 정해진 값 그대로다(meshes.js 원본 값).
  heavy: { maxHp: 180, radius: 3.5, aimY: 1.75, hpY: 4.6, barW: 4.6 }, light: { maxHp: 75, radius: 2.7, aimY: 1.45, hpY: 4.2, barW: 3.6 }, air: { maxHp: 45, radius: 3.2, aimY: .2, hpY: 3.7, barW: 4.2 },
};
const flashes = { heavy: [1.65, .55, .45], light: [.88, .55, .42], air: [.85, .5, .4] };

/** `kind` 는 게임의 종류(heavy·light·air·jet), `spec` 은 기종 값. 원본 createEnemyMesh 와 같은 것을 돌려준다(체력 막대는 부르는 쪽이 단다). */
export function buildUnit(kind, spec, tier = 0) {
  const { sheet, materials, yard: first } = skinOf(spec), yard = tier ? raise(spec.kind, spec, tier) : first, root = new THREE.Group(), groups = { root }, unit = { root, wheels: [], ...rules[kind] };
  for (const [name, { parent, at }] of Object.entries(yard.frames)) if (parent) { const g = groups[name] = new THREE.Group(); g.position.set(...at); groups[parent].add(g); if (names[name]) unit[names[name]] = g; }
  // 포는 뒤로 밀릴 때 z 를 0 에서 잰다. 무리의 자리는 높이만 갖는다.
  const bins = new Map();
  for (const part of yard.parts) { const w = part.wheel, key = [part.frame, part.mat, part.cast, w ? w.y.toFixed(3) + ',' + w.z.toFixed(3) + ',' + Math.sign(part.geo.attributes.position.getX(0)) : ''].join('|'); if (!bins.has(key)) bins.set(key, []); bins.get(key).push(part); }
  const spun = new Map();
  for (const [key, parts] of bins) {
    const { frame, mat, cast, wheel } = parts[0], tread = kind === 'light' && spec.wheeled && wheel && mat === 'rubber';
    const mesh = new THREE.Mesh(merged(parts, sheet, tread), tread ? factoryTireMat : materials[mat]);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (wheel) {
      const tag = key.split('|')[3]; let g = spun.get(tag);
      if (!g) { spun.set(tag, g = new THREE.Group()); g.position.set(0, wheel.y, wheel.z); g.userData.k = wheel.k * (yard.roll ?? wheel.r); groups[frame].add(g); unit.wheels.push(g); }
      mesh.geometry.translate(0, -wheel.y, -wheel.z); g.add(mesh);
    } else groups[frame].add(mesh);
  }
  if (yard.bands) for (const band of yard.bands) { const mesh = new THREE.Mesh(band.clone(), bandMaterial()); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); }
  if (yard.track && !tier) {
    const { track } = yard, count = Math.round(track.loop.length / track.pitch), shoes = new THREE.InstancedMesh(track.shoeGeo ??= shoeOf(track), shoeMaterial(), count * 2);
    shoes.castShadow = false; shoes.receiveShadow = true; shoes.frustumCulled = false; unit.trackShoeMesh = shoes; unit.track = { ...track, count }; root.add(shoes); layShoes(unit.track, shoes, 0);
  }
  if (spec.kind === 'heli') { unit.barrelRecoilGrp = groups.gun; if (yard.disk) { const disk = new THREE.Mesh(new THREE.CircleGeometry(yard.disk, 40), blur); disk.rotation.x = -Math.PI / 2; disk.userData.isBlurDisk = true; groups.rotor.add(disk); } unit.navStrobe = new THREE.Mesh(strobe, strobeMat); unit.navStrobe.position.set(...yard.strobe); groups.body.add(unit.navStrobe); }
  if (yard.bombs) { unit.pylonBombs = yard.bombs.map((_, i) => groups['bomb' + i]); unit.burners = yard.burners; unit.shade = yard.shade; }
  unit.ports = yard.ports ?? {}; unit.roll = yard.roll;
  // 총구의 불꽃 자리
  const [big, mg, coax] = flashes[kind] ?? flashes.heavy, put = (key, size, parent, at) => { if (!parent || !at) return; const f = unit[key] = makeEnemyMuzzleFlash(size, 0xffdf99); f.position.set(...at); parent.add(f); };
  put('muzzleFlash', big, unit.barrelRecoilGrp, [0, yard.gunDrop ?? 0, unit.ports.muzzle]); put('mgFlash', mg, unit.turretGrp, unit.ports.mg); put('coaxFlash', coax, unit.turretGrp, unit.ports.coax);
  return unit;
}
const blur = new THREE.MeshBasicMaterial({ color: 0x16181a, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }), strobe = new THREE.SphereGeometry(.07, 8, 6), strobeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
const dummy = new THREE.Object3D();
/** 궤도판을 `dist` 만큼 구른 자리에 놓는다. */
export function layShoes(track, shoes, dist) {
  let i = 0;
  for (const x of track.xs) for (let n = 0; n < track.count; n++) { const { z, y, turn } = alongTrack(track.loop, n / track.count - dist / track.loop.length); dummy.position.set(x, y, z); dummy.rotation.set(turn, 0, 0, 'XYZ'); dummy.updateMatrix(); shoes.setMatrixAt(i++, dummy.matrix); }
  shoes.instanceMatrix.needsUpdate = true;
}
function shoeOf(track) { const geo = track.shoe.clone(), p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.4; uv[i * 2 + 1] = p.getZ(i) / 1.4 + p.getY(i); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }
let shoe, band;
const shoeMaterial = () => shoe ??= Object.assign(plain(0x151311, .88, .3, .5), { name: 'Enemy shoes', userData: { dark: true } });
/** 궤도 띠의 그림: 가로는 궤도 너비, 세로는 궤도판 하나. */
function bandMaterial() {
  if (band) return band;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#1c1a18'; x.fillRect(0, 0, 128, 64); for (const a of [8, 70]) { x.fillStyle = '#39352f'; x.fillRect(a, 10, 50, 44); x.fillStyle = 'rgba(120,108,88,.28)'; x.fillRect(a + 3, 13, 44, 8); } x.fillStyle = '#4c463d'; x.fillRect(0, 22, 5, 22); x.fillRect(123, 22, 5, 22); x.fillStyle = '#0c0b0a'; x.fillRect(0, 0, 128, 5); x.fillRect(0, 59, 128, 5);
  const map = texture(c, true); map.wrapS = map.wrapT = THREE.RepeatWrapping;
  band = new THREE.MeshStandardMaterial({ map, roughness: .88, metalness: .3, envMapIntensity: .8 }); band.userData.dark = true; band.name = 'Enemy track';
  return band;
}
