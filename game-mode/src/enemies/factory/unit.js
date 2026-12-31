// 값(units/*.json) 하나로 게임에 서는 유닛을 만든다. 무리 이름과 움직이는 부분은 원본 유닛(meshes.js)과 같다.
// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [유닛 자동기계](../../../README.md#유닛-자동기계)
import * as THREE from '../../compat/three.js';
import { alongTrack } from './kit.js';
import { modelParts, paintModel } from './model.js';
import { preparedModels } from './prepared.js';
import { fitted } from '../../../../game-map/src/pictures/fitted.js';
import { sizes, touch } from '../../../../game-map/src/world-real/picture-size.js';

const plainMaterials = [];
let normalMap = null, boundTrack;
function plain(color, roughness, metalness, k = .6, more = {}) {
  const material = new THREE.MeshStandardMaterial({ color, normalMap, normalScale: new THREE.Vector2(k, k), roughness, metalness, envMapIntensity: 1, ...more });
  plainMaterials.push(material);
  return material;
}
export function prepareUnitFactory(ports) {
  ({ normalMap, boundTrack } = ports);
  for (const material of plainMaterials) material.normalMap = normalMap;
}
const shared = {
  steel: plain(0x151617, .6, .7), pad: plain(0x0a0c08, 1, 0, .25, { envMapIntensity: .5 }), gun: plain(0x16181a, .45, .8, .4), rubber: plain(0x080808, .95, .02, .5), bore: new THREE.MeshBasicMaterial({ color: 0x060607 }), cloth: plain(0x1d1b11, .96, 0, .9), brass: plain(0x6a4c12, .38, .8, .2),
  glass: new THREE.MeshStandardMaterial({ color: 0x10282c, roughness: .12, metalness: .5, envMapIntensity: 1.7 }), lens: new THREE.MeshStandardMaterial({ color: 0x040507, emissive: 0x0a0202, emissiveIntensity: .4, roughness: .08, metalness: .6, envMapIntensity: 1.9 }),
  light: new THREE.MeshStandardMaterial({ color: 0x9c9686, emissive: 0xffe2a8, emissiveIntensity: .35, roughness: .2, metalness: .2 }), tail: new THREE.MeshStandardMaterial({ color: 0x4a0b0b, emissive: 0xff2418, emissiveIntensity: .8, roughness: .3 }),
};
Object.assign(shared, {
  radome: plain(0x57777a, .68, .13, .2), grayRadome: plain(0x424750, .77, .11, .13),
  goldGlass: new THREE.MeshStandardMaterial({ color: 0x8c7048, roughness: .19, metalness: .48, envMapIntensity: 1.0, transparent: true, opacity: .51, depthWrite: false }),
  airGlass: new THREE.MeshStandardMaterial({ color: 0x293c45, roughness: .21, metalness: .4, envMapIntensity: 1.0, transparent: true, opacity: .57, depthWrite: false }),
  tintedAirGlass: new THREE.MeshStandardMaterial({ color: 0x202f36, roughness: .25, metalness: .37, envMapIntensity: .68, transparent: true, opacity: .63, depthWrite: false }),
  hudGlass: new THREE.MeshStandardMaterial({ color: 0x457d66, roughness: .18, transparent: true, opacity: .39, depthWrite: false }),
  seat: plain(0x343931, .94, .02, .15), belt: plain(0x777868, .9, 0, .14),
  screen: new THREE.MeshStandardMaterial({ color: 0x203034, emissive: 0x294441, emissiveIntensity: .18, roughness: .48 }),
  framePaint: plain(0x414540, .72, .13, .08),
  ductWall: plain(0x141617, .79, .22, .12, { envMapIntensity: .56, side: THREE.DoubleSide }),
  ductInside: plain(0x141617, .79, .22, .12, { envMapIntensity: .56 }),
  panelEdge: plain(0x383938, .78, .1, .12), fastener: plain(0x696967, .7, .31, .15),
  duct: plain(0x252628, .85, .34, .16), optic: plain(0x30414b, .13, .69, .05),
  podMetal: plain(0x696b65, .57, .49, .18), brightMetal: plain(0x8c8e88, .28, .76, .1),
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
  const tex = new THREE.CanvasTexture(fitted(c, 256 * sizes.print)); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 5); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.08, roughness: 0.90, metalness: 0.08, envMapIntensity: 0.7 });
}

export const factoryTireMat = generateTireTreadMat();
factoryTireMat.userData.dark = true;

function texture(picture, srgb) {
  let t;
  if (picture.mipmaps) {
    // 작업 스레드가 ASTC 로 담아 보낸 그림. 블록은 텍스처만 갖고, 올린 뒤 버린다.
    t = new THREE.CompressedTexture(picture.mipmaps, picture.width, picture.height, THREE.RGBA_ASTC_4x4_Format);
    Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
    picture.mipmaps = null;
  } else t = new THREE.CanvasTexture(picture);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const skins = new Map(), prepared = preparedModels(paintedSkin);
export const skinSize = () => touch ? 1024 : 2048;
function paintedSkin(spec, art) {
  const map = texture(art.color, true), surface = texture(art.surface), paint = new THREE.MeshStandardMaterial({ map, normalMap: texture(art.normal), normalScale: new THREE.Vector2(1, 1), roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: .9 });
  paint.name = 'Skin ' + spec.id;
  return { paint, art, materials: { ...shared, paint } };
}
export function skinOf(spec, size) {
  const current = size === undefined && prepared.get(spec);
  if (current) return current;
  size ??= skinSize();
  const key = spec.id + size;
  if (!skins.has(key)) {
    const { sheet, yard, art } = paintModel(spec, [size, size]);
    skins.set(key, { ...paintedSkin(spec, art), sheet, yard });
  }
  return skins.get(key);
}
function unpack({ attributes, index }) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of attributes) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  if (index) geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}
export const acceptModel = prepared.accept;

const names = { body: 'bodyPivot', turret: 'turretGrp', gun: 'barrelRecoilGrp', mg: 'mgGrp', chin: 'chinGunGrp', rotor: 'mainRotor', rotorUpper: 'upperRotor', tail: 'tailRotor' };
const rules = { // 체력·반지름·겨누는 높이·체력 막대는 게임 규칙이라 종류마다 정해진 값 그대로다(meshes.js 원본 값).
  heavy: { maxHp: 180, radius: 3.5, aimY: 1.75, hpY: 4.6, barW: 4.6 }, light: { maxHp: 75, radius: 2.7, aimY: 1.45, hpY: 4.2, barW: 3.6 }, air: { maxHp: 45, radius: 3.2, aimY: .2, hpY: 3.7, barW: 4.2 },
};
const flashes = { heavy: [1.65, .55, .45], light: [.88, .55, .42], air: [.85, .5, .4] };

const flashGeos = new Map(), flashMats = new Map(), diskGeos = new Map();

/** `kind` 는 게임의 종류(heavy·light·air·jet), `spec` 은 기종 값. 원본 createEnemyMesh 와 같은 것을 돌려준다(체력 막대는 부르는 쪽이 단다). */
export function buildUnit(kind, spec, tier = 0) {
  const { sheet, materials, yard: first, tiers } = skinOf(spec);
  const model = tiers?.[tier] ?? modelParts(spec, tier, sheet, tier ? undefined : first);
  const yard = model.shape, root = new THREE.Group(), groups = { root }, unit = { root, wheels: [], ...rules[kind] };
  for (const [name, { parent, at }] of Object.entries(yard.frames)) if (parent) { const g = groups[name] = new THREE.Group(); g.position.set(...at); groups[parent].add(g); if (names[name]) unit[names[name]] = g; }
  const spun = new Map();
  for (const { frame, mat, cast, wheel, tag, tread, geometry } of model.meshes) {
    const mesh = new THREE.Mesh(tiers ? unpack(geometry) : geometry, tread ? factoryTireMat : materials[mat]);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (wheel) {
      let g = spun.get(tag);
      if (!g) { spun.set(tag, g = new THREE.Group()); g.position.set(0, wheel.y, wheel.z); g.userData.k = wheel.k * (yard.roll ?? wheel.r); groups[frame].add(g); unit.wheels.push(g); }
      g.add(mesh);
    } else groups[frame].add(mesh);
  }
  if (yard.bands) for (const band of yard.bands) { const mesh = new THREE.Mesh(tiers ? unpack(band) : band.clone(), bandMaterial()); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); }
  if (yard.track && !tier) {
    const { track } = yard, count = Math.round(track.loop.length / track.pitch), shoes = new THREE.InstancedMesh(track.shoeGeo ??= shoeOf(track, tiers), shoeMaterial(), count * 2);
    shoes.castShadow = false; shoes.receiveShadow = true; boundTrack(shoes, track.xs.map(x => ({ x, path: track.loop.path }))); unit.trackShoeMesh = shoes; unit.track = { ...track, count }; root.add(shoes); layShoes(unit.track, shoes, 0);
  }
  if (spec.kind === 'heli') {
    unit.barrelRecoilGrp = groups.gun;
    if (yard.disk) {
      let diskGeo = diskGeos.get(yard.disk);
      if (!diskGeo) diskGeos.set(yard.disk, diskGeo = new THREE.CircleGeometry(yard.disk, 24));
      const disk = new THREE.Mesh(diskGeo, blur); disk.rotation.x = -Math.PI / 2; disk.userData.isBlurDisk = true; groups.rotor.add(disk);
    }
    unit.navStrobe = new THREE.Mesh(strobe, strobeMat); unit.navStrobe.name = 'Navigation strobe'; unit.navStrobe.position.set(...yard.strobe); groups.body.add(unit.navStrobe);
  }
  if (yard.bombs) { unit.pylonBombs = yard.bombs.map((_, i) => groups['bomb' + i]); unit.burners = yard.burners; unit.shade = yard.shade; }
  if (yard.leadingEdges) unit.leadingEdges = yard.leadingEdges.map(name => groups[name]);
  unit.ports = yard.ports ?? {}; unit.roll = yard.roll;
  // 총구의 불꽃 자리
  const [big, mg, coax] = flashes[kind] ?? flashes.heavy, put = (key, size, parent, at) => {
    if (!parent || !at) return;
    let geos = flashGeos.get(size);
    if (!geos) {
      geos = [new THREE.ConeGeometry(.28 * size, 1.45 * size, 8, 1, true), new THREE.PlaneGeometry(.85 * size, .85 * size), new THREE.PlaneGeometry(.65 * size, 1.15 * size)];
      flashGeos.set(size, geos);
    }
    let mat = flashMats.get(0xffdf99);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: 0xffdf99, transparent: true, opacity: .92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      flashMats.set(0xffdf99, mat);
    }
    const f = unit[key] = new THREE.Group();
    const cone = new THREE.Mesh(geos[0], mat); cone.rotation.x = Math.PI / 2; cone.position.z = .72 * size; f.add(cone);
    const star1 = new THREE.Mesh(geos[1], mat); star1.position.z = .14 * size; f.add(star1);
    const star2 = new THREE.Mesh(geos[2], mat); star2.rotation.y = Math.PI / 2; star2.position.z = .42 * size; f.add(star2);
    f.visible = false;
    f.position.set(...at);
    parent.add(f);
  };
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
function shoeOf(track, packed) { const geo = packed ? unpack(track.shoe) : track.shoe.clone(), p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.4; uv[i * 2 + 1] = p.getZ(i) / 1.4 + p.getY(i); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }
let shoe, band;
const shoeMaterial = () => shoe ??= Object.assign(plain(0x151311, .88, .3, .5), { name: 'Enemy shoes', userData: { dark: true } });
/** 궤도 띠의 그림: 가로는 궤도 너비, 세로는 궤도판 하나. 판의 색은 궤도판(shoeMaterial)이 화면에 보이는 색이다. 어두운 재질의 색은 불러올 때 밝히지만 그림의 색은 그대로 쓰인다. */
function bandMaterial() {
  if (band) return band;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#1c1a18'; x.fillRect(0, 0, 128, 64); for (const a of [8, 70]) { x.fillStyle = '#514d49'; x.fillRect(a, 10, 50, 44); x.fillStyle = 'rgba(120,108,88,.28)'; x.fillRect(a + 3, 13, 44, 8); } x.fillStyle = '#4c463d'; x.fillRect(0, 22, 5, 22); x.fillRect(123, 22, 5, 22); x.fillStyle = '#0c0b0a'; x.fillRect(0, 0, 128, 5); x.fillRect(0, 59, 128, 5);
  const map = texture(c, true); map.wrapS = map.wrapT = THREE.RepeatWrapping;
  band = new THREE.MeshStandardMaterial({ map, roughness: .88, metalness: .3, envMapIntensity: .8 }); band.userData.dark = true; band.name = 'Enemy track';
  return band;
}
