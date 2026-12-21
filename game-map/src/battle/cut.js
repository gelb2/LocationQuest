// 합친 메쉬에서 건물 한 채, 다리 한 칸을 잘라 낸 조각. 지도가 만든 지오메트리를 평면으로 자르고 UV 같은 값은 자른 자리에서 이어 준다.
// 조각의 버퍼는 로딩 때 만들어 두고 돌려 쓴다.
import * as T from 'three';

// 지도 메쉬가 쓰는 속성과 성분 수. 방향은 부호 있는 네 바이트다.
const shapes = {
  wall: { position: 3, normal: 4, uv: 2, rim: 3 },
  painted: { position: 3, normal: 4, uv: 2, color: 3 },
  plain: { position: 3, normal: 4, uv: 2 },
};
const typed = name => name === 'normal' ? Int8Array : Float32Array;

/** 삼각형 목록의 속성마다 성분 수. 전용 모형의 속성(finish, skin 따위)은 그 모형의 것을 그대로 잇는다. */
const widths = { position: 3, normal: 3, uv: 2, rim: 3, color: 3 };
const namesOf = from => Object.keys(from).filter(name => from[name]?.length !== undefined), widthOf = (from, name) => widths[name] ?? from[name].length / from.count;
const blankSoup = (attributes, count) => Object.fromEntries([['count', count], ...Object.entries(attributes).map(([name, { itemSize }]) => [name, new Float32Array(count * (widths[name] ?? itemSize))])]);

/** 색인은 풀고, 인스턴스는 펼친다. `shift` 만큼 옮긴다. */
export function soup(mesh, [dx, dy, dz] = [0, 0, 0], only) {
  const { geometry } = mesh, { attributes } = geometry, { position, normal, ...rest } = attributes, index = geometry.index, per = only?.length ?? index?.count ?? position.count;
  const copies = mesh.isInstancedMesh ? mesh.count : 1, count = per * copies, out = blankSoup({ ...attributes, uv: attributes.uv ?? { itemSize: 2 } }, count), more = Object.entries(rest);
  const p = new T.Vector3(), n = new T.Vector3(), m = new T.Matrix4(), turn = new T.Matrix3();
  for (let copy = 0, to = 0; copy < copies; copy++) {
    if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, m); turn.getNormalMatrix(m); }
    for (let i = 0; i < per; i++, to++) {
      const k = only ? only[i] : i, at = index ? index.getX(k) : k;
      p.fromBufferAttribute(position, at); n.fromBufferAttribute(normal, at);
      if (mesh.isInstancedMesh) { p.applyMatrix4(m); n.applyMatrix3(turn).normalize(); }
      out.position[to * 3] = p.x + dx; out.position[to * 3 + 1] = p.y + dy; out.position[to * 3 + 2] = p.z + dz;
      n.toArray(out.normal, to * 3);
      for (const [name, attribute] of more) { const size = widths[name] ?? attribute.itemSize; for (let c = 0; c < size; c++) out[name][to * size + c] = attribute.getComponent(at, c); }
    }
  }
  return out;
}
/** 합친 메쉬의 한 구간만. */
export const soupOf = (mesh, start, count, shift) => soup({ geometry: { attributes: mesh.geometry.attributes } }, shift, Array.from({ length: count }, (_, i) => start + i));

/** 평면들의 안쪽(nx·x + ny·y + nz·z >= d)만 남긴다. 통째로 안에 든 삼각형은 배열째 옮기고, 걸친 것만 자른다. */
export function clip(from, planes) {
  const names = namesOf(from), sizes = names.map(name => widthOf(from, name)), size = sizes.reduce((sum, each) => sum + each, 0), at = from.position, whole = [], kept = [];
  const read = i => { const v = new Array(size); let k = 0; names.forEach((name, n) => { for (let c = 0; c < sizes[n]; c++) v[k++] = from[name][i * sizes[n] + c]; }); return v; }, first = names.indexOf('position'), shift = sizes.slice(0, first).reduce((sum, each) => sum + each, 0);
  for (let i = 0; i < from.count; i += 3) {
    let cut = false, out = false;
    for (const [a, b, c, d] of planes) {
      let inside = 0;
      for (let k = i * 3; k < i * 3 + 9; k += 3) if (at[k] * a + at[k + 1] * b + at[k + 2] * c - d >= 0) inside++;
      if (!inside) { out = true; break; }
      if (inside < 3) cut = true;
    }
    if (out) continue;
    if (!cut) { whole.push(i); continue; }
    let poly = [read(i), read(i + 1), read(i + 2)];
    for (const [a, b, c, d] of planes) {
      const side = v => v[shift] * a + v[shift + 1] * b + v[shift + 2] * c - d, next = [];
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q);
        if (sp >= 0) next.push(p);
        if (sp * sq < 0) { const t = sp / (sp - sq); next.push(p.map((value, at) => value + (q[at] - value) * t)); }
      }
      poly = next;
      if (poly.length < 3) break;
    }
    for (let k = 2; k < poly.length; k++) kept.push(poly[0], poly[k - 1], poly[k]);
  }
  const out = { count: whole.length * 3 + kept.length };
  let start = 0;
  names.forEach((name, n) => {
    const width = sizes[n], array = out[name] = new Float32Array(out.count * width), source = from[name];
    let to = 0;
    for (const i of whole) for (let k = i * width, end = k + width * 3; k < end; k++) array[to++] = source[k];
    for (const v of kept) for (let c = 0; c < width; c++) array[to++] = v[start + c];
    start += width;
  });
  return out;
}

const free = { wall: [], painted: [], plain: [] };
function blank(kind, room) {
  const geometry = new T.BufferGeometry();
  for (const [name, size] of Object.entries(shapes[kind])) geometry.setAttribute(name, new T.BufferAttribute(new (typed(name))(room * size), size, name === 'normal'));
  geometry.userData = { kind, room };
  geometry.setDrawRange(0, 0);
  return geometry;
}
/** 로딩 때 만들어 두는 조각 버퍼. 종류와 버텍스 수, 개수. */
export const stock = [['wall', 900, 64], ['painted', 4200, 52], ['painted', 300, 48], ['plain', 600, 40], ['plain', 3000, 24], ['plain', 9000, 8]];
let stocked = false;
export function stockPieces() {
  // 전투를 다시 열 때 기존 조각이 모두 사용 중이면 free는 비어 있어도 준비는 끝난 상태다.
  if (stocked) return;
  const initial = stock.flatMap(([kind, room, count]) => Array.from({ length: count }, () => blank(kind, room)));
  for (const geometry of initial) free[geometry.userData.kind].push(geometry);
  for (const list of Object.values(free)) list.sort((a, b) => a.userData.room - b.userData.room);
  stocked = true;
}
export const spare = () => Object.values(free).flat();

/** 조각 하나의 메쉬. `origin` 이 조각의 원점이 된다. */
export function piece(part, material, [ox, oy, oz] = [0, 0, 0]) {
  // 전용 모형은 속성이 저마다 달라 돌려 쓰는 버퍼에 담지 않는다.
  if (part.count && namesOf(part).some(name => !Object.hasOwn(widths, name))) return apart(part, material, [ox, oy, oz]);
  const kind = part.rim ? 'wall' : part.color ? 'painted' : 'plain', { count } = part;
  if (!count) return undefined;
  const at = free[kind].findIndex(geometry => geometry.userData.room >= count), geometry = at < 0 ? blank(kind, Math.ceil(count * 1.2)) : free[kind].splice(at, 1)[0];
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const [name, size] of Object.entries(shapes[kind])) {
    const attribute = geometry.attributes[name], { array } = attribute, from = part[name];
    if (name === 'normal') for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) array[i * 4 + c] = Math.round(from[i * 3 + c] * 127);
    else if (name === 'position') for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) { const value = array[i * 3 + c] = from[i * 3 + c] - (c === 0 ? ox : c === 1 ? oy : oz); if (value < low[c]) low[c] = value; if (value > high[c]) high[c] = value; }
    else array.set(from.length > count * size ? from.subarray(0, count * size) : from);
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * size);
    attribute.needsUpdate = true;
  }
  geometry.setDrawRange(0, count);
  geometry.boundingBox = new T.Box3(new T.Vector3(...low), new T.Vector3(...high));
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new T.Sphere());
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function apart(part, material, [ox, oy, oz]) {
  const geometry = new T.BufferGeometry(), { position } = part;
  for (let i = 0; i < position.length; i += 3) { position[i] -= ox; position[i + 1] -= oy; position[i + 2] -= oz; }
  for (const name of namesOf(part)) geometry.setAttribute(name, new T.BufferAttribute(part[name], widthOf(part, name)));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.once = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** 다 쓴 조각의 버퍼를 돌려준다. */
export function giveBack(root) {
  root.traverse(({ geometry }) => {
    if (geometry?.userData.once) return geometry.dispose();
    const kind = geometry?.userData.kind;
    if (!kind || free[kind].includes(geometry)) return;
    const at = free[kind].findIndex(other => other.userData.room >= geometry.userData.room);
    if (at < 0) free[kind].push(geometry); else free[kind].splice(at, 0, geometry);
  });
}
