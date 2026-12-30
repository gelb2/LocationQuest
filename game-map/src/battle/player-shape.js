// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 내 전차의 거리 단계마다 그릴 삼각형. 어떤 카메라에서도 보이지 않는 면을 빼고 한 화소가 안 되는 모서리를 모은 목록을 미리 구워(tools/player-shapes) 두고, 로딩에서 원래 도형의 정점을 읽어 푼다.
import * as T from 'three';
import { fuse } from '../render/merge.js';
import { barrels, chassisPivot, ejectionHatchPivot, gunPitch, muzzleFlashes, podTubeCells, radarRig, rightMissilePod, shtoraHalo, shtoraLensMat, tankRoot, trackShoeMesh, turretYaw, wheelMeshes } from '../../../game-mode/src/tank/hull.js';
import { trackBandMatL, trackBandMatR } from '../../../game-mode/src/tank/materials.js';
import { hardpoints, weaponModules } from '../../../game-mode/src/tank/modules.js';

/** 차체에서 따로 움직이는 무리. 자세를 적는 표의 줄 차례다. 포드의 탄두는 쏘면 사라지므로 뒤에 한 줄씩 더 있다. */
export const frames = [chassisPivot, turretYaw, ejectionHatchPivot, rightMissilePod, radarRig, gunPitch, ...barrels.map(({ grp }) => grp)];
/** 부포 한 문에서 따로 움직이는 무리. */
export const framesOf = module => { const { head, spinPart, barrelGrp, barrelGrps = [] } = module.userData; return [module, head, spinPart, barrelGrp, ...barrelGrps].filter(Boolean); };
/** 부포 한 문의 무리가 이보다 많지 않다. */
export const moduleBones = 6;

const hub = new T.Vector3();
/** 원본의 부품을 무리마다 한 메시로 합친다(merge.js). `paint` 는 합친 재질의 묶음이다. */
export function fuseHull(paint) {
  const wheels = new Map();
  tankRoot.updateMatrixWorld(true);
  for (const { mesh, side, radius } of wheelMeshes) { const { y, z } = chassisPivot.worldToLocal(mesh.getWorldPosition(hub)); wheels.set(mesh, { y, z, k: side / radius }); }
  const leave = new Set([trackShoeMesh, shtoraHalo, ...podTubeCells.map(cell => cell.nose), ...muzzleFlashes.map(flash => flash.mesh), ...hardpoints.map(point => point.ring), ...weaponModules]);
  return fuse(tankRoot, { moves: new Set(frames), leave, wheels, fused: paint, compact: true });
}
export const fuseArm = (module, paint) => fuse(module, { moves: new Set(framesOf(module).slice(1)), fused: paint, compact: true });

const kinds = new Map([[trackBandMatL, 'left'], [trackBandMatR, 'right'], [shtoraLensMat, 'lens']]);
/** 무리별로 합친 메시를 갈래로 나눈다. 갈래마다 [{ mesh, geometry, bone }] 이다. */
export function piecesOf(meshes, among, paint) {
  const found = { fused: [], left: [], right: [], lens: [], rest: [] };
  for (const mesh of meshes) found[mesh.material === paint.material || mesh.material === paint.gear ? 'fused' : kinds.get(mesh.material) ?? 'rest'].push({ mesh, geometry: mesh.geometry, bone: among.indexOf(mesh.parent) });
  return found;
}
/** 포드의 탄두 네 개. 쏘면 하나씩 사라지므로 저마다 한 줄을 쓴다. */
export const noses = paint => podTubeCells.map(({ nose }, i) => {
  // 탄두는 앞뒤로 늘인 공이다. 늘인 모양까지 도형에 담고 포드의 행렬을 쓴다.
  const holder = new T.Group(), part = nose.clone(false);
  Object.assign(part, { visible: true, castShadow: false });
  holder.add(part);
  return { mesh: nose.parent, geometry: fuse(holder, { fused: paint, compact: true })[0].geometry, bone: frames.length + i };
});

/** 구운 글자를 읽는다. 조각마다 삼각형의 [꼭짓점 셋, 원래 삼각형] 이 잇닿은 배열을 준다. */
export function unpack(text) {
  const bytes = Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
  let at = 0;
  const next = () => { let value = 0, shift = 0, byte; do { byte = bytes[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte & 128); return value; };
  const signed = () => { const value = next(); return value >>> 1 ^ -(value & 1); };
  return Array.from({ length: next() }, () => {
    const count = next(), list = new Uint32Array(count * 4);
    let from = 0, corner = 0;
    for (let i = 0; i < list.length; i += 4) {
      from += signed();
      for (let k = 0; k < 3; k++) list[i + k] = corner += signed();
      list[i + 3] = from;
    }
    return list;
  });
}
/** `unpack` 이 읽을 글자를 만든다. */
export function pack(pieces) {
  const bytes = [];
  const put = value => { for (; value > 127; value >>>= 7) bytes.push(value & 127 | 128); bytes.push(value); };
  const signed = value => put((value << 1 ^ value >> 31) >>> 0);
  put(pieces.length);
  for (const list of pieces) {
    put(list.length / 4);
    let from = 0, corner = 0;
    for (let i = 0; i < list.length; i += 4) {
      signed(list[i + 3] - from); from = list[i + 3];
      for (let k = 0; k < 3; k++) { signed(list[i + k] - corner); corner = list[i + k]; }
    }
  }
  return btoa(bytes.map(byte => String.fromCharCode(byte)).join(''));
}

const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), p = new T.Vector3(), share = new T.Vector3();
const read = (attr, method, idx) => attr.isFloat16BufferAttribute ? T.DataUtils.fromHalfFloat(attr[method](idx)) : attr[method](idx);
/** 정점을 모으는 그릇. 평평한 면의 정점은 자리만 옮겨 가고 방향과 무늬는 원래 삼각형의 것을 그대로 잇는다. */
export function gather() {
  const rows = { position: [], normal: [], uv: [], part: [], receives: [], bone: [] };
  let known, count = 0;
  /** 삼각형 하나의 꼭짓점 하나를 담고 번호를 준다. */
  function corner({ attributes, index }, v, from, bone) {
    const { position, normal, uv, part, receives } = attributes, [i, j, k] = [0, 1, 2].map(each => index ? index.getX(from * 3 + each) : from * 3 + each);
    const alike = each => Math.max(Math.abs(normal.getX(i) - normal.getX(each)), Math.abs(normal.getY(i) - normal.getY(each)), Math.abs(normal.getZ(i) - normal.getZ(each))) < 1e-3;
    const flat = alike(j) && alike(k), source = flat ? i : v, key = flat ? (from + 1) * 2 ** 20 + v : v;
    if (known.has(key)) return known.get(key);
    const at = count++;
    known.set(key, at);
    p.fromBufferAttribute(position, v);
    rows.position.push(p.x, p.y, p.z);
    rows.normal.push(normal.getX(source), normal.getY(source), normal.getZ(source));
    if (flat) {
      T.Triangle.getBarycoord(p, a.fromBufferAttribute(position, i), b.fromBufferAttribute(position, j), c.fromBufferAttribute(position, k), share);
      rows.uv.push(share.x * read(uv, 'getX', i) + share.y * read(uv, 'getX', j) + share.z * read(uv, 'getX', k), share.x * read(uv, 'getY', i) + share.y * read(uv, 'getY', j) + share.z * read(uv, 'getY', k));
    } else rows.uv.push(read(uv, 'getX', v), read(uv, 'getY', v));
    if (part) rows.part.push(read(part, 'getX', source), read(part, 'getY', source), read(part, 'getZ', source), read(part, 'getW', source));
    if (receives) rows.receives.push(receives.getX(source));
    if (bone !== undefined) rows.bone.push(bone);
    return at;
  }
  return {
    rows, get count() { return count; },
    /** 도형 하나의 목록을 풀어 꼭짓점의 번호를 `out` 에 잇는다. 단계가 여럿이면 `lists` 로 함께 넘겨 정점을 나눠 쓴다. */
    add(geometry, lists, bone, outs) {
      known = new Map();
      lists.forEach((list, level) => { for (let i = 0; i < list.length; i += 4) for (let each = 0; each < 3; each++) outs[level].push(corner(geometry, list[i + each], list[i + 3], bone)); });
    },
  };
}
