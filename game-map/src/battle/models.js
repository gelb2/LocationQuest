// 정본: [파괴](../../../game-mode/README.md#파괴)
// 지도가 건물 기록 대신 따로 만든 모형(사진으로 만든 병원·터미널·GA타워, 한옥, 성문, 온실, 역 승강장)을 전투가 부수는 자리.
// 주인이 적힌 구간이면 그 삼각형을, 인스턴스면 그 모형을 층 묶음에 쓰고 서 있던 것을 지운다.
import * as T from 'three';
import { readable } from '../gpu-arrays.js';
import { soup, soupOf } from './cut.js';
import { cutOut, steps } from '../world-real/part-spans.js';

const origin = new T.Vector3(), turn = new T.Matrix4(), hidden = new WeakMap();
/** `b` 의 윤곽에서 `reach` 안인지 조각 좌표로 묻는다. */
const near = (b, gap, reach) => { const [ox, oz] = b.tile.offset; return (x, z) => gap(b, x + ox, z + oz) < reach; };

export const modelled = b => b.tile.replaced.has(b.item.id);

/** 이 건물 자리에 선 온실. */
function houses(b, gap, group = b.tile.group) {
  const inside = near(b, gap, 1.2), found = [];
  group.traverse(mesh => {
    if (!mesh.isInstancedMesh || mesh.name !== 'Greenhouses') return;
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, turn); if (turn.elements[0] + turn.elements[2] !== 0 && inside(turn.elements[12], turn.elements[14])) found.push({ mesh, matrix: turn.toArray(), i }); }
  });
  return found;
}

/** 건물 제작기의 모형으로 선 메쉬. */
const standing = (b, group = b.tile.group) => { const found = []; group.traverse(mesh => { if (mesh.userData.house === b.item.id) found.push(mesh); }); return found; };
/** 명소 모형에서 이 건물의 윤곽 안에 든 삼각형. 바닥에 깔린 것은 뺀다. */
function* within(b, gap, group = b.tile.group) {
  const inside = near(b, gap, eaves), meshes = [];
  group.traverse(mesh => { const { geometry } = mesh; if (!hidden.has(mesh) && mesh.userData.house === undefined && geometry?.userData.whole && !geometry.userData.owners && !mesh.isInstancedMesh && readable(geometry.attributes.normal) && !mesh.material.transparent) meshes.push(mesh); });
  for (const mesh of meshes) {
    const { geometry } = mesh, box = geometry.boundingBox, faces = [], { px, py, pz, ox, oz } = seat(mesh, b), { spans } = geometry.userData;
    if (spans) {
      for (let i = 0; i < spans.count; i++) if (beside(spans.boxes, i * 6, b, eaves)) {
        const cut = cutOut(mesh, i, spans.first[i], spans.first[i + 1] - spans.first[i], (at, p, q, r) => {
          const x = (at[p] + at[q] + at[r]) / 3, z = (at[p + 2] + at[q + 2] + at[r + 2]) / 3;
          return Math.max(at[p + 1], at[q + 1], at[r + 1]) >= b.baseY + .4 && inside(x, z);
        });
        if (cut.triangles) yield { mesh: cut };
      }
      continue;
    }
    if (box && (box.max.x + ox < b.box[0] - eaves || box.min.x + ox > b.box[2] + eaves || box.max.z + oz < b.box[1] - eaves || box.min.z + oz > b.box[3] + eaves)) continue;
    // 배열은 자리가 맞은 도형만 읽는다. 휴대폰은 읽는 순간 GPU에서 되읽는다.
    const { array } = geometry.attributes.position, index = geometry.index?.array, total = index?.length ?? array.length / 3;
    for (let i = 0; i < total; i += 3) {
      const p = (index ? index[i] : i) * 3, q = (index ? index[i + 1] : i + 1) * 3, r = (index ? index[i + 2] : i + 2) * 3, x = (array[p] + array[q] + array[r]) / 3, z = (array[p + 2] + array[q + 2] + array[r + 2]) / 3;
      if (p === q || Math.max(array[p + 1], array[q + 1], array[r + 1]) + py < b.baseY + .4 || x + ox < b.box[0] - eaves || x + ox > b.box[2] + eaves || z + oz < b.box[1] - eaves || z + oz > b.box[3] + eaves || !inside(x + px, z + pz)) continue;
      faces.push(i, i + 1, i + 2);
    }
    if (faces.length) yield { mesh, faces };
  }
}
// 모형의 처마와 기단은 자료의 윤곽보다 조금 넓다.
const eaves = 2;
/** 명소 모형은 자기 자리로 옮겨 놓은 메쉬다. 조각 안의 자리(px, py, pz)와 그것을 더한 조각의 원점. */
const seat = ({ position }, b) => ({ px: position.x, py: position.y, pz: position.z, ox: b.tile.offset[0] + position.x, oz: b.tile.offset[1] + position.z });

/** 구간의 상자가 건물의 둘레 `reach` 안에 걸치는지. */
function beside(boxes, at, b, reach) {
  const [ox, oz] = b.tile.offset;
  return boxes[at + 3] + ox >= b.box[0] - reach && boxes[at] + ox <= b.box[2] + reach && boxes[at + 5] + oz >= b.box[1] - reach && boxes[at + 2] + oz <= b.box[3] + reach;
}

/** 모형의 부품: 건물 원점 기준의 삼각형과 재질. 없으면 빈 목록이다. */
export function modelParts(b, gap) {
  const { tile, item } = b, [ox, oz] = tile.offset, shift = [ox - b.x, -b.baseY, oz - b.z], parts = [];
  for (const { mesh, start, count, home } of tile.owned?.get(item.id) ?? []) if (mesh.geometry.userData.whole && readable(mesh.geometry.attributes.normal)) {
    parts.push({ from: home === undefined ? soupOf(mesh, start, count, shift) : soup(cutOut(mesh, home, start, count), shift), material: mesh.material });
  }
  // 건물별 원본은 조각이 살아 있는 동안 쓴다. 여러 채가 합쳐진 명소만 윤곽 안에서 고른다.
  if (tile.partIds?.has(item.id)) for (const mesh of standing(b)) {
    parts.push({ from: soup(mesh, [shift[0], item.baseY - b.baseY, shift[2]]), material: mesh.material });
  }
  if (!parts.length) for (const { mesh, faces } of within(b, gap)) { const { x, y, z } = mesh.position ?? origin; parts.push({ from: soup(mesh, [shift[0] + x, shift[1] + y, shift[2] + z], faces), material: mesh.material }); }
  for (const { mesh, matrix } of houses(b, gap)) if (readable(mesh.geometry.attributes.position)) parts.push({ from: soup({ isInstancedMesh: true, count: 1, geometry: mesh.geometry, getMatrixAt: (_, m) => m.fromArray(matrix) }, shift), material: mesh.material });
  return parts;
}

/** 서 있는 모형을 지운다. `group` 이 있으면 조각에 새로 들어온 그 무리에서만 지운다. */
export function clearModel(b, gap, group) {
  for (const { mesh, i } of houses(b, gap, group)) { mesh.setMatrixAt(i, turn.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
  const stood = standing(b, group);
  // 원래 자리에 둔다. Raycaster는 visible을 무시하므로 선택 레이어도 함께 닫는다.
  if (stood.length) {
    for (const mesh of stood) {
      if (hidden.has(mesh)) continue;
      const state = { mesh, parent: mesh.parent, visible: mesh.visible, mask: mesh.layers.mask };
      hidden.set(mesh, state);
      (b.stood ??= []).push(state);
      mesh.visible = false;
      mesh.layers.mask = 0;
    }
    return;
  }
  // 묶은 부품 모형은 주인의 구간을 지운 것으로 끝난다.
  if (b.tile.owned?.get(b.item.id)?.some(({ mesh }) => mesh.userData.houses)) return;
  b.tile.details?.take(near(b, gap, .8), [b.x - b.tile.offset[0], b.z - b.tile.offset[1], Math.max(b.w, b.d)]);
  loose(b, gap, group ?? b.tile.group);
}

/** 멀쩡한 채 지나친 모형에만 원래 표시와 표적 레이어를 돌려준다. */
export function restoreModel(b) {
  for (const state of b.stood ?? []) {
    const { mesh, parent, visible, mask } = state;
    if (hidden.get(mesh) !== state) continue;
    hidden.delete(mesh);
    if (mesh.parent !== parent) continue;
    mesh.visible = visible;
    mesh.layers.mask = mask;
  }
  b.stood = null;
}

/** 주인이 적히지 않은 삼각형(역 승강장, 지붕 있는 길, 벽에 붙은 정문·글자)을 윤곽 안에서 지운다. 바닥에 깔린 것은 둔다. */
function loose(b, gap, group) {
  const reach = b.tile.partIds?.has(b.item.id) ? .6 : eaves, inside = near(b, gap, reach), seen = new Set(), put = [0, 0, 0];
  group.traverse(mesh => {
    const { geometry } = mesh, at = geometry?.attributes.position;
    if (hidden.has(mesh) || !geometry?.userData.kept || !readable(at) || mesh.isInstancedMesh || geometry.index && !readable(geometry.index)) return;
    const box = geometry.boundingBox, { px, py, pz, ox, oz } = seat(mesh, b);
    if (box && (box.max.x + ox < b.box[0] || box.min.x + ox > b.box[2] || box.max.z + oz < b.box[1] || box.min.z + oz > b.box[3])) return;
    const key = geometry.index ?? at;
    if (seen.has(key)) return;
    seen.add(key);
    const { spans } = geometry.userData;
    const runs = spans ? Array.from({ length: spans.count }, (_, i) => i).filter(i => beside(spans.boxes, i * 6, b, reach)).map(i => [spans.start[i], spans.start[i] + spans.sizes[i * steps]]) : [[0, geometry.index?.count ?? at.count]];
    if (!runs.length) return;
    const { array } = at, index = geometry.index?.array;
    let low = Infinity, high = -1;
    for (const [from, to] of runs) for (let i = from; i < to; i += 3) {
      let x = 0, y = -Infinity, z = 0;
      for (let k = 0; k < 3; k++) { const v = put[k] = (index ? index[i + k] : i + k) * 3; x += array[v] / 3; y = Math.max(y, array[v + 1]); z += array[v + 2] / 3; }
      if (y + py < b.baseY + .4 || x + ox < b.box[0] - reach || x + ox > b.box[2] + reach || z + oz < b.box[1] - reach || z + oz > b.box[3] + reach || !inside(x + px, z + pz)) continue;
      if (index) index[i + 1] = index[i + 2] = index[i]; else for (const v of put) array[v] = array[v + 1] = array[v + 2] = 0;
      low = Math.min(low, i); high = i + 3;
    }
    if (high < 0) return;
    if (index) { geometry.index.addUpdateRange(low, high - low); geometry.index.needsUpdate = true; } else { at.addUpdateRange(low * 3, (high - low) * 3); at.needsUpdate = true; }
  });
}
