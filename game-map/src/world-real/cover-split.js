// 정본: [가려진 면을 칠하지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 전차를 가리는 건물을 옅게 하는 셰이더에는 화소를 버리는 명령(discard)이 있다. 이 명령이 든 재질로 그리면 아이폰의 GPU 는 뒤에 가려진 면을 건너뛰지 못하고 모두 칠한다.
// 옅어질 수 있는 곳에 걸친 것만 그 재질로 그리고, 나머지는 명령이 없는 쌍둥이 재질로 그린다. 두 그림은 화소까지 같다.
import * as THREE from 'three';
import { without } from './lod.js';
import { mirrorOf, readMirror } from './material-mirror.js';
import { sameStages } from './stage-paint.js';

const name = 'battle-cover', twins = new WeakMap();
const single = material => Boolean(material?.isMeshStandardMaterial) && !material.transparent && !(material.alphaTest > 0) && !material.alphaHash && material.customProgramCacheKey().includes('|' + name);

/** 버리는 명령만 뺀 쌍둥이. 색과 그림, 거칠기는 부를 때와 그릴 때 원본에서 읽으므로 원본을 바꾸면 함께 바뀐다. */
export function solidOf(material) {
  if (Array.isArray(material)) return;
  const known = twins.get(material);
  if (known) { readMirror(known, material); return known; }
  if (!single(material)) return;
  const { id, uuid } = new THREE.Material();
  const twin = mirrorOf(material, { id, uuid,
    onBeforeCompile: (shader, renderer) => without(name, () => material.onBeforeCompile(shader, renderer)),
    customProgramCacheKey: () => material.customProgramCacheKey().replace('|' + name, '') });
  if (!twin) return;
  material.addEventListener('dispose', () => twin.dispatchEvent({ type: 'dispose' }));
  twins.set(material, twin);
  sameStages(twin, material);
  return twin;
}

/** `coverSplit` 이 쌍둥이로 바꿔 그리는 메시인가. 여럿을 한 번에 그리는 메시와 돌려 쓰는 조각은 늘 제 재질로 그린다. */
const splits = ({ isMesh, isInstancedMesh, isBatchedMesh, isSkinnedMesh, geometry }) => Boolean(isMesh) && !isInstancedMesh && !isBatchedMesh && !isSkinnedMesh && !geometry.userData.cutSlot;

/** 재질을 준비할 때 쌍둥이의 셰이더도 함께 엮는다. 쌍둥이로 그리지 않을 메시에서는 엮지 않는다. */
export function withSolid(mesh, run) {
  const { material } = mesh, solid = splits(mesh) ? solidOf(material) : undefined;
  if (!solid) return;
  mesh.material = solid;
  try { return run(); } finally { mesh.material = material; }
}

const boxMost = 96;
/** `coverRegion` 의 `matches` 가 적어 두는 값의 수(전부 걸침, 상자 수, 상자들). */
export const coverRegionSize = 2 + boxMost * 6;
/** 화소가 버려질 수 있는 곳. 옅은 건물과 카메라에서 전차까지의 시선을 축에 나란한 상자로 넉넉히 덮는다. */
export function coverRegion() {
  const boxes = new Float64Array(boxMost * 6), whole = new Float64Array(6);
  let count = 0, all = false;
  function clear() { count = 0; all = false; whole.fill(Infinity, 0, 3); whole.fill(-Infinity, 3); }
  function add(x0, y0, z0, x1, y1, z1) {
    if (count === boxMost) { all = true; return; }
    const at = count++ * 6;
    boxes[at] = x0; boxes[at + 1] = y0; boxes[at + 2] = z0; boxes[at + 3] = x1; boxes[at + 4] = y1; boxes[at + 5] = z1;
    for (let k = 0; k < 3; k++) { whole[k] = Math.min(whole[k], boxes[at + k]); whole[k + 3] = Math.max(whole[k + 3], boxes[at + k + 3]); }
  }
  clear();
  return {
    clear,
    /** 지난번에 `kept` 에 적은 것과 같은 자리인지 답하고 지금 값을 적는다. */
    matches(kept) {
      let same = kept[0] === Number(all) && kept[1] === count;
      kept[0] = Number(all); kept[1] = count;
      for (let i = 0; i < count * 6; i++) if (kept[i + 2] !== boxes[i]) { same = false; kept[i + 2] = boxes[i]; }
      return same;
    },
    /** 자리를 모르는 것이 옅어지는 중이면 어디든 걸친 것으로 본다. */
    everywhere() { all = true; },
    /** 간판·실외기처럼 벽 밖으로 나온 것까지 덮는다. */
    house({ x, z, w, d, h, baseY }) {
      const r = Math.hypot(w, d) / 2 + 8;
      if (!(r < Infinity) || !Number.isFinite(baseY + h + x + z)) { all = true; return; }
      add(x - r, baseY - 8, z - r, x + r, baseY + h + 24, z + r);
    },
    /** 셰이더는 시선에서 5.5m 안을 옅게 한다. */
    sight(eye, aim) {
      for (let i = 0; i < 4; i++) {
        const a = -.15 + i * .3, b = a + .3, r = 5.6;
        const x0 = eye.x + (aim.x - eye.x) * a, x1 = eye.x + (aim.x - eye.x) * b, y0 = eye.y + (aim.y - eye.y) * a, y1 = eye.y + (aim.y - eye.y) * b, z0 = eye.z + (aim.z - eye.z) * a, z1 = eye.z + (aim.z - eye.z) * b;
        add(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.min(z0, z1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, Math.max(z0, z1) + r);
      }
    },
    touches(x0, y0, z0, x1, y1, z1) {
      if (all) return true;
      if (x0 > whole[3] || x1 < whole[0] || y0 > whole[4] || y1 < whole[1] || z0 > whole[5] || z1 < whole[2]) return false;
      for (let at = 0; at < count * 6; at += 6) if (x0 <= boxes[at + 3] && x1 >= boxes[at] && y0 <= boxes[at + 4] && y1 >= boxes[at + 1] && z0 <= boxes[at + 5] && z1 >= boxes[at + 2]) return true;
      return false;
    },
  };
}

const extra = 64;
/** 장면을 그리는 동안만 재질을 바꿔 든다. 그림이 끝나면 메시는 원래 재질을 갖는다.
 * `region` 은 `coverRegion`, `looking(camera)` 는 그 카메라의 그림에서 건물이 옅어지는지 답한다. `sender` 는 구간으로 나눈 메시를 보내는 `spanSender`. */
export function coverSplit(region, looking, sender) {
  const entries = [], swapped = [], group = new THREE.Group(), empty = new THREE.BufferGeometry(), blank = new THREE.MeshBasicMaterial(), pieces = [], ball = new THREE.Sphere();
  group.name = 'Cover pieces';
  group.matrixWorldAutoUpdate = false;
  if (sender) for (let i = 0; i < extra; i++) {
    const piece = new THREE.Mesh(empty, blank);
    piece.name = 'Cover piece';
    piece.visible = piece.matrixAutoUpdate = piece.matrixWorldAutoUpdate = false;
    piece.userData.coverSide = 2;
    sender.hang(piece);
    pieces.push(piece);
    group.add(piece);
  }
  let taken = 0, depth = 0, turn = 0;
  // 재질 하나를 여러 조각이 나눠 쓴다. 한 번 그리는 동안 원본의 값은 한 번만 읽는다.
  const read = new WeakMap();

  function add(mesh, tile) {
    if (!splits(mesh) || !solidOf(mesh.material)) return;
    const { geometry } = mesh, { spans } = geometry.userData;
    let box;
    if (spans) {
      box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < spans.count * 6; i++) box[i % 6] = i % 6 < 3 ? Math.min(box[i % 6], spans.boxes[i]) : Math.max(box[i % 6], spans.boxes[i]);
    }
    entries.push({ mesh, tile, box });
  }
  function reaches({ mesh, box }) {
    if (box) {
      const e = mesh.matrixWorld.elements;
      return region.touches(box[0] + e[12], box[1] + e[13], box[2] + e[14], box[3] + e[12], box[4] + e[13], box[5] + e[14]);
    }
    if (!mesh.geometry.boundingSphere) return true;
    const { center: { x, y, z }, radius: r } = ball.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    return region.touches(x - r, y - r, z - r, x + r, y + r, z + r);
  }
  /** 장면에서 뗀 메시의 도형은 이미 버렸을 때가 있다. 다시 그리면 비운 배열을 올리다 화면이 멈춘다. */
  function seen(mesh) {
    let at = mesh;
    for (; at.visible && at.parent; at = at.parent);
    return at.visible && at.isScene === true;
  }
  /** 빈 도형에 건물 재질을 남기면 장면 전체를 엮을 때 법선이 없는 셰이더를 만들다 멈춘다. */
  function restore() {
    for (let i = 0; i < swapped.length; i++) { const { mesh, own } = swapped[i]; mesh.material = own; mesh.userData.coverSide = 0; }
    swapped.length = 0;
    for (let i = 0; i < taken; i++) { pieces[i].visible = false; pieces[i].geometry = empty; pieces[i].material = blank; }
    taken = depth = 0;
  }
  function before(scene, camera) {
    if (depth++ || scene.overrideMaterial) return;
    const cutting = looking(camera);
    turn++;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i], { mesh } = entry, own = mesh.material;
      if (entry.from !== own || !entry.solid) { entry.from = own; entry.solid = twins.get(own); }
      const { solid } = entry;
      if (!solid) continue;
      if (cutting && reaches(entry)) {
        if (!entry.box || taken === pieces.length || !seen(mesh)) continue;
        const piece = pieces[taken++];
        piece.geometry = mesh.geometry;
        piece.material = own;
        piece.matrixWorld.copy(mesh.matrixWorld);
        piece.layers.mask = mesh.layers.mask;
        piece.renderOrder = mesh.renderOrder;
        piece.receiveShadow = mesh.receiveShadow;
        piece.visible = true;
        mesh.userData.coverSide = 1;
      }
      if (read.get(solid) !== turn) { read.set(solid, turn); readMirror(solid, own); }
      entry.own = own;
      mesh.material = solid;
      swapped.push(entry);
    }
  }
  return {
    group, add, restore, before,
    after() { if (depth && !--depth) restore(); },
    release(tile) {
      let kept = 0;
      for (let i = 0; i < entries.length; i++) if (entries[i].tile !== tile) entries[kept++] = entries[i];
      entries.length = kept;
    },
    remove(root) {
      const meshes = new Set();
      root.traverse(object => { if (object.isMesh) meshes.add(object); });
      if (!meshes.size) return;
      let kept = 0;
      for (let i = 0; i < entries.length; i++) if (!meshes.has(entries[i].mesh)) entries[kept++] = entries[i];
      entries.length = kept;
    },
    counts: () => ({ entries: entries.length, pieces: taken, swapped: swapped.length }),
  };
}
