// 정본: [파괴](../../../game-mode/README.md#파괴)
// 지도가 건물 기록 대신 따로 만든 모형(사진으로 만든 병원·터미널·GA타워, 한옥, 성문, 온실, 역 승강장)을 전투가 부수는 자리.
// 주인이 적힌 구간이면 그 삼각형을, 인스턴스면 그 모형을 층 묶음에 쓰고 서 있던 것을 지운다.
import * as T from 'three';
import { readable } from '../gpu-arrays.js';
import { soup, soupOf } from './cut.js';
import { cutOut, cutReady, homeEnd, steps } from '../world-real/part-spans.js';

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
const standing = (b, group = b.tile.group) => { const found = []; group.traverse(mesh => { if (mesh.userData.house === b.item.id || mesh.userData.stands?.includes(b.item.id)) found.push(mesh); }); return found; };

// 인스턴스로 선 명소 하나를 펼쳐 읽는 자리. 꼭짓점마다 있는 값만 넘긴다(lodDither 는 인스턴스의 값이다).
const read = { position: null, normal: null, color: null, finish: null }, lone = { attributes: read, index: null };
let placed;
const instance = { isInstancedMesh: true, count: 1, geometry: lone, material: null, getMatrixAt: (_, matrix) => matrix.copy(placed) };
/** 명소 모형의 꼭짓점 `ids` 를 작업 자리에 담는다. 새 배열을 잡지 않는다. */
export function cutModel({ mesh, ids }, shift, work) {
  for (const name in read) read[name] = mesh.geometry.attributes[name];
  instance.material = mesh.material;
  placed = mesh.userData.placed;
  return soup(instance, shift, ids, work);
}

/** 명소 모형이 무너질 때 쓰는 꼭짓점 상한. 조각 버퍼(cut.js 의 detail 칸 86,400개)를 한 채가 다 차지하지 않게 한다. */
export const landmarkRoom = 36000;
const corner = [new T.Vector3(), new T.Vector3(), new T.Vector3()], sideA = new T.Vector3(), sideB = new T.Vector3();
/** 인스턴스 명소에서 이 건물이 가져갈 삼각형. 상한을 넘으면 작은 것부터 뺀다.
 * `faces` 는 모형에서 지울 색인의 자리 모두, `was` 는 그 꼭짓점 번호(되돌릴 때), `ids` 는 무너질 때 자를 꼭짓점 번호, `top` 은 가장 높은 자리(조각 좌표)다. */
function pick(mesh, b, gap) {
  const { position } = mesh.geometry.attributes, index = mesh.geometry.index.array, { placed: at, outline } = mesh.userData;
  const inside = outline && near(b, gap, eaves), found = [], areas = [];
  let top = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    let x = 0, y = -Infinity, z = 0;
    for (let k = 0; k < 3; k++) { const v = corner[k].fromBufferAttribute(position, index[i + k]).applyMatrix4(at); x += v.x / 3; z += v.z / 3; y = Math.max(y, v.y); }
    // 지운 삼각형(점 하나)과, 윤곽으로 고르는 모형의 바닥·바깥은 뺀다.
    if (index[i] === index[i + 1] || inside && (y < b.baseY + .4 || !inside(x, z))) continue;
    found.push(i);
    areas.push(sideA.subVectors(corner[1], corner[0]).cross(sideB.subVectors(corner[2], corner[0])).length() / 2);
    top = Math.max(top, y);
  }
  let least = 0;
  if (found.length * 3 > landmarkRoom) least = Float64Array.from(areas).sort()[found.length - landmarkRoom / 3];
  const faces = Uint32Array.from(found), was = new Uint32Array(faces.length * 3);
  for (let i = 0; i < faces.length; i++) for (let k = 0; k < 3; k++) was[i * 3 + k] = index[faces[i] + k];
  let ids = was;
  if (faces.length * 3 > landmarkRoom) {
    ids = new Uint32Array(landmarkRoom);
    for (let i = 0, n = 0; i < faces.length && n < landmarkRoom; i++) if (areas[i] >= least) for (let k = 0; k < 3; k++) ids[n++] = was[i * 3 + k];
  }
  return { mesh, material: mesh.material, faces, was, ids, top };
}
/** 조각을 다시 지어 아직 서지 않은 모형은, 세울 때 무너진 건물의 삼각형을 뺀다. */
function blankWhenMade(mesh, b, gap) {
  if (b.stood?.some(state => state.waiting === mesh)) return;
  const { make } = mesh.userData, state = { waiting: mesh, off: false };
  mesh.userData.make = () => {
    const geometry = make();
    // 모형이 서기 전에 도시가 복구됐으면 그대로 둔다.
    if (!state.off) {
      const part = pick({ geometry, userData: mesh.userData, material: mesh.material }, b, gap);
      blank(part, false);
      (b.stood ??= []).push({ part });
    }
    return geometry;
  };
  (b.stood ??= []).push(state);
}
/** 고른 삼각형을 모형에서 지운다(`show` 면 되돌린다). */
function blank({ mesh, faces, was }, show) {
  const { index } = mesh.geometry;
  if (!readable(index)) return;
  for (let n = 0; n < faces.length; n++) for (let k = 0; k < 3; k++) index.array[faces[n] + k] = was[n * 3 + (show ? k : 0)];
  index.needsUpdate = true;
}

/** 여러 채가 합쳐진 명소의 메쉬. */
function shared(group) {
  const meshes = [];
  group.traverse(mesh => { const { geometry } = mesh; if (!hidden.has(mesh) && mesh.userData.house === undefined && geometry?.userData.whole && !geometry.userData.owners && !mesh.isInstancedMesh && readable(geometry.attributes.normal) && !mesh.material.transparent) meshes.push(mesh); });
  return meshes;
}
/** 같은 꼭짓점을 쓰는 구간들 가운데 이 건물 곁에 걸친 것의 처음과 끝. */
function* homesBeside(spans, b) {
  for (let i = 0, end; i < spans.count; i = end) {
    end = homeEnd(spans, i);
    for (let k = i; k < end; k++) if (beside(spans.boxes, k * 6, b, eaves)) { yield [i, end]; break; }
  }
}
/** 명소 모형에서 이 건물의 윤곽 안에 든 삼각형. 바닥에 깔린 것은 뺀다. */
function* within(b, gap, group = b.tile.group) {
  const inside = near(b, gap, eaves);
  for (const mesh of shared(group)) {
    const { geometry } = mesh, box = geometry.boundingBox, faces = [], { px, py, pz, ox, oz } = seat(mesh, b), { spans } = geometry.userData;
    if (spans) {
      for (const [i, end] of homesBeside(spans, b)) {
        const cut = cutOut(mesh, i, spans.first[i], spans.first[end] - spans.first[i], (at, p, q, r) => {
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

/** `modelParts` 가 묶음에서 떼어 낼 자리. */
function* readsOf(b) {
  const { tile, item } = b, stands = standing(b);
  if (stands.some(mesh => mesh.userData.stands)) return;
  let own = false;
  for (const { mesh, start, count, home } of tile.owned?.get(item.id) ?? []) if (mesh.geometry.userData.whole && readable(mesh.geometry.attributes.normal)) {
    own = true;
    if (home !== undefined) yield [mesh, home, start, count];
  }
  if (own || tile.partIds?.has(item.id) && stands.length) return;
  for (const mesh of shared(tile.group)) {
    const { spans } = mesh.geometry.userData;
    if (spans) for (const [i, end] of homesBeside(spans, b)) yield [mesh, i, spans.first[i], spans.first[end] - spans.first[i]];
  }
}
/** `modelParts` 가 GPU를 기다리지 않고 읽을 수 있으면 참. 휴대폰은 묶음의 배열을 GPU에만 두므로 처음 물을 때 옮기기 시작하고 몇 장 뒤에 참이 된다. 배열이 페이지에 있으면 바로 참이다. */
export function modelReady(b) {
  b.reads ??= [...readsOf(b)];
  let ready = true;
  for (const read of b.reads) if (!cutReady(...read)) ready = false;
  if (ready) b.reads = undefined;
  return ready;
}

/** 모형의 부품: 건물 원점 기준의 삼각형과 재질. 없으면 빈 목록이고, 명소 모형의 도형이 아직 서지 않았으면 null 이다.
 * 인스턴스로 선 명소는 메쉬만 준다. 자를 때 `cutModel` 이 작업 자리에 읽는다. */
export function modelParts(b, gap) {
  const { tile, item } = b, [ox, oz] = tile.offset, shift = [ox - b.x, -b.baseY, oz - b.z], parts = [];
  const landmarks = standing(b).filter(mesh => mesh.userData.stands);
  if (landmarks.length) {
    // 무너질 때 쓰는 모형이 따로 있으면(숭례문) 거리 단계와 상관없이 그것을 자른다.
    const own = landmarks.find(mesh => mesh.userData.collapse);
    if (own) return [own.userData.collapse()];
    // 거리 단계로 두 벌을 세운 명소는 가까운 모형을, 멀리서 맞아 아직 서지 않았으면 먼 모형을 읽는다. 글자판(색이 없다)은 지우기만 한다.
    const ready = landmarks.filter(({ userData, geometry }) => !userData.make && geometry.attributes.color);
    const close = ready.filter(mesh => !(mesh.userData.range?.[0] > 0)), use = close.length ? close : ready;
    if (!use.length && landmarks.some(mesh => mesh.userData.make)) return null;
    return use.filter(({ geometry }) => readable(geometry.attributes.position) && readable(geometry.attributes.normal) && readable(geometry.index))
      .map(mesh => pick(mesh, b, gap)).filter(part => part.faces.length);
  }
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

/** 조각에 묶인 부품 모형만으로 선 건물이면 그 구간들. 그 밖의 모형이 섞였으면 아무것도 주지 않는다. `modelParts` 가 고르는 것과 같다. */
export function wholeSpans(b, gap) {
  const { tile, item } = b, spans = tile.partIds?.has(item.id) && tile.owned?.get(item.id)?.filter(({ mesh: { geometry } }) => geometry.userData.whole && readable(geometry.attributes.normal));
  if (!spans?.length || spans.some(({ mesh, home }) => home === undefined || !mesh.userData.houses || !mesh.geometry.attributes.color)) return;
  if (!standing(b).length && !houses(b, gap).length) return spans;
}

/** 서 있는 모형을 지운다. `group` 이 있으면 조각에 새로 들어온 그 무리에서만 지운다. */
export function clearModel(b, gap, group) {
  for (const { mesh, i } of houses(b, gap, group)) { mesh.setMatrixAt(i, turn.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
  const stood = standing(b, group);
  // 마당·케이블이 함께 있는 명소는 고른 삼각형만 지운다.
  for (const mesh of stood) if (mesh.userData.outline) {
    if (mesh.userData.make) { blankWhenMade(mesh, b, gap); continue; }
    if (!readable(mesh.geometry.attributes.position) || !readable(mesh.geometry.index)) continue;
    const part = b.model?.find(each => each.mesh === mesh) ?? pick(mesh, b, gap);
    if (!part.faces.length) continue;
    blank(part, false);
    (b.stood ??= []).push({ part });
  }
  // 원래 자리에 둔다. Raycaster는 visible을 무시하므로 선택 레이어도 함께 닫는다.
  if (stood.length) {
    for (const mesh of stood) {
      if (hidden.has(mesh) || mesh.userData.outline) continue;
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
    if (state.part) { blank(state.part, true); continue; }
    if (state.waiting) { state.off = true; continue; }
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
