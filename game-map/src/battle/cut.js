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

/** 삼각형 목록: 속성마다 배열 하나. 색인은 풀고, 인스턴스는 펼친다. `shift` 만큼 옮긴다. */
export function soup(mesh, [dx, dy, dz] = [0, 0, 0]) {
  const { geometry } = mesh, { position, normal, uv, rim, color } = geometry.attributes, index = geometry.index, per = index?.count ?? position.count;
  const copies = mesh.isInstancedMesh ? mesh.count : 1, count = per * copies, out = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  if (rim) out.rim = new Float32Array(count * 3);
  if (color) out.color = new Float32Array(count * 3);
  const p = new T.Vector3(), n = new T.Vector3(), m = new T.Matrix4(), turn = new T.Matrix3();
  for (let copy = 0, to = 0; copy < copies; copy++) {
    if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, m); turn.getNormalMatrix(m); }
    for (let i = 0; i < per; i++, to++) {
      const at = index ? index.getX(i) : i;
      p.fromBufferAttribute(position, at); n.fromBufferAttribute(normal, at);
      if (mesh.isInstancedMesh) { p.applyMatrix4(m); n.applyMatrix3(turn).normalize(); }
      out.position[to * 3] = p.x + dx; out.position[to * 3 + 1] = p.y + dy; out.position[to * 3 + 2] = p.z + dz;
      n.toArray(out.normal, to * 3);
      if (uv) { out.uv[to * 2] = uv.getX(at); out.uv[to * 2 + 1] = uv.getY(at); }
      if (rim) for (let k = 0; k < 3; k++) out.rim[to * 3 + k] = rim.getComponent(at, k);
      if (color) for (let k = 0; k < 3; k++) out.color[to * 3 + k] = color.getComponent(at, k);
    }
  }
  return out;
}

/** 합친 메쉬의 한 구간만. */
export function soupOf(mesh, start, count, [dx, dy, dz]) {
  const { position, normal, uv, rim, color } = mesh.geometry.attributes, out = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  if (rim) out.rim = new Float32Array(count * 3);
  if (color) out.color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const at = start + i;
    out.position[i * 3] = position.getX(at) + dx; out.position[i * 3 + 1] = position.getY(at) + dy; out.position[i * 3 + 2] = position.getZ(at) + dz;
    for (let k = 0; k < 3; k++) { out.normal[i * 3 + k] = normal.getComponent(at, k); if (rim) out.rim[i * 3 + k] = rim.getComponent(at, k); if (color) out.color[i * 3 + k] = color.getComponent(at, k); }
    if (uv) { out.uv[i * 2] = uv.getX(at); out.uv[i * 2 + 1] = uv.getY(at); }
  }
  return out;
}

const widths = { position: 3, normal: 3, uv: 2, rim: 3, color: 3 };
/** 평면들의 안쪽(nx·x + ny·y + nz·z >= d)만 남긴다. */
export function clip(from, planes) {
  const names = Object.keys(widths).filter(name => from[name]), size = names.reduce((sum, name) => sum + widths[name], 0), kept = [];
  const read = i => { const v = new Array(size); let k = 0; for (const name of names) for (let c = 0; c < widths[name]; c++) v[k++] = from[name][i * widths[name] + c]; return v; };
  for (let i = 0; i < from.count; i += 3) {
    let poly = [read(i), read(i + 1), read(i + 2)];
    for (const [a, b, c, d] of planes) {
      const side = v => v[0] * a + v[1] * b + v[2] * c - d, next = [];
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
  const out = { count: kept.length };
  let first = 0;
  for (const name of names) {
    const width = widths[name], array = out[name] = new Float32Array(kept.length * width);
    kept.forEach((v, i) => { for (let c = 0; c < width; c++) array[i * width + c] = v[first + c]; });
    first += width;
  }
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
export function stockPieces() { for (const [kind, room, count] of stock) for (let i = 0; i < count; i++) free[kind].push(blank(kind, room)); for (const list of Object.values(free)) list.sort((a, b) => a.userData.room - b.userData.room); }
export const spare = () => Object.values(free).flat();

/** 조각 하나의 메쉬. `origin` 이 조각의 원점이 된다. */
export function piece(part, material, [ox, oy, oz] = [0, 0, 0]) {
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
/** 다 쓴 조각의 버퍼를 돌려준다. */
export function giveBack(root) {
  root.traverse(({ geometry }) => {
    const kind = geometry?.userData.kind;
    if (!kind || free[kind].includes(geometry)) return;
    const at = free[kind].findIndex(other => other.userData.room >= geometry.userData.room);
    if (at < 0) free[kind].push(geometry); else free[kind].splice(at, 0, geometry);
  });
}
