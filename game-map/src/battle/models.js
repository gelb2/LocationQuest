// 정본: [파괴](../../../game-mode/README.md#파괴)
// 지도가 건물 기록 대신 따로 만든 모형(사진으로 만든 병원·터미널·GA타워, 한옥, 성문, 온실, 역 승강장)을 전투가 부수는 자리.
// 주인이 적힌 구간이면 그 삼각형을, 인스턴스면 그 모형을 층 묶음에 쓰고 서 있던 것을 지운다.
import * as T from 'three';
import { soup, soupOf } from './cut.js';

const turn = new T.Matrix4();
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

/** 모형의 부품: 건물 원점 기준의 삼각형과 재질. 없으면 빈 목록이다. */
export function modelParts(b, gap) {
  const { tile, item } = b, [ox, oz] = tile.offset, shift = [ox - b.x, -b.baseY, oz - b.z], parts = [];
  for (const { mesh, start, count } of tile.owned?.get(item.id) ?? []) if (mesh.geometry.userData.whole && mesh.geometry.attributes.normal.array) parts.push({ from: soupOf(mesh, start, count, shift), material: mesh.material });
  for (const { mesh, matrix } of houses(b, gap)) if (mesh.geometry.attributes.position.array) parts.push({ from: soup({ isInstancedMesh: true, count: 1, geometry: mesh.geometry, getMatrixAt: (_, m) => m.fromArray(matrix) }, shift), material: mesh.material });
  return parts;
}

/** 서 있는 모형을 지운다. `group` 이 있으면 조각에 새로 들어온 그 무리에서만 지운다. */
export function clearModel(b, gap, group) {
  for (const { mesh, i } of houses(b, gap, group)) { mesh.setMatrixAt(i, turn.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
  b.tile.details?.take(near(b, gap, .8), [b.x - b.tile.offset[0], b.z - b.tile.offset[1], Math.max(b.w, b.d)]);
  loose(b, gap, group ?? b.tile.group);
}

/** 주인이 적히지 않은 삼각형(역 승강장, 지붕 있는 길, 벽에 붙은 정문·글자)을 윤곽 안에서 지운다. 바닥에 깔린 것은 둔다. */
function loose(b, gap, group) {
  const inside = near(b, gap, .6), seen = new Set(), [ox, oz] = b.tile.offset, put = [0, 0, 0];
  group.traverse(mesh => {
    const { geometry } = mesh, at = geometry?.attributes.position, index = geometry?.index?.array;
    if (!geometry?.userData.kept || !at?.array || mesh.isInstancedMesh || geometry.index && !index) return;
    const box = geometry.boundingBox;
    if (box && (box.max.x + ox < b.box[0] || box.min.x + ox > b.box[2] || box.max.z + oz < b.box[1] || box.min.z + oz > b.box[3])) return;
    const key = geometry.index ?? at;
    if (seen.has(key)) return;
    seen.add(key);
    let low = Infinity, high = -1;
    for (let i = 0, total = index?.length ?? at.count; i < total; i += 3) {
      let x = 0, y = -Infinity, z = 0;
      for (let k = 0; k < 3; k++) { const v = put[k] = (index ? index[i + k] : i + k) * 3; x += at.array[v] / 3; y = Math.max(y, at.array[v + 1]); z += at.array[v + 2] / 3; }
      if (y < b.baseY + .4 || x + ox < b.box[0] - 1 || x + ox > b.box[2] + 1 || z + oz < b.box[1] - 1 || z + oz > b.box[3] + 1 || !inside(x, z)) continue;
      if (index) index[i + 1] = index[i + 2] = index[i]; else for (const v of put) at.array[v] = at.array[v + 1] = at.array[v + 2] = 0;
      low = Math.min(low, i); high = i + 3;
    }
    if (high < 0) return;
    if (index) { geometry.index.addUpdateRange(low, high - low); geometry.index.needsUpdate = true; } else { at.addUpdateRange(low * 3, (high - low) * 3); at.needsUpdate = true; }
  });
}
