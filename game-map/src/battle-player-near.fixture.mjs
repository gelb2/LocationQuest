// 내 전차의 셰이더(battle/pose-paint.js, player-near.js)가 정점을 놓는 자리를 자바스크립트로 셈한다.
import * as T from 'three';

const v = new T.Vector3(), row = new T.Matrix4(), hub = new T.Vector3();
function rowOf(table, at) { const e = table.subarray(at * 16, at * 16 + 12); return row.set(...e, 0, 0, 0, 1); }

/** 정점 하나를 전차의 좌표로 옮긴다. `out` 에 적는다. */
function stand({ attributes }, table, i, out) {
  const { position, part, bone } = attributes;
  v.fromBufferAttribute(position, i);
  if (part?.getW(i)) {
    const k = part.getW(i), line = bone.getX(i) * 16, turn = table[line + (k > 0 ? 12 : 13)] * Math.abs(k);
    hub.set(0, part.getY(i), part.getZ(i));
    v.sub(hub).applyAxisAngle(new T.Vector3(1, 0, 0), turn).add(hub);
  }
  return v.applyMatrix4(rowOf(table, bone.getX(i))).toArray(out, i * 3);
}
/** 궤도판의 정점. `ring` 은 셰이더가 읽는 고리의 표, `sizes` 는 고리마다 [칸의 수, 길이] 다. */
function lay({ attributes: { position, link } }, table, { data, width }, sizes, i, out) {
  const w = link.getW(i), ring = Math.abs(w) - 1, [count, long] = sizes[ring], gone = table[w > 0 ? 12 : 13] * count / long, step = -gone - Math.floor(-gone), along = (link.getX(i) + step) / count * width, here = Math.floor(along), share = along - here;
  const read = (at, k) => data[(ring * width + at % width) * 4 + k], place = [0, 1, 2, 3].map(k => read(here, k) * (1 - share) + read(here + 1, k) * share), size = Math.hypot(place[2], place[3]), c = place[2] / size, s = place[3] / size;
  const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
  return v.set(x + link.getY(i), c * y - s * z + place[1], s * y + c * z + place[0] + link.getZ(i)).applyMatrix4(rowOf(table, 0)).toArray(out, i * 3);
}
/** 도형을 지금 자세로 놓은 정점(전차의 좌표)과 순서. */
export function stood(geometry, table, belts) {
  const { attributes: { position }, index } = geometry, out = new Float64Array(position.count * 3);
  for (let i = 0; i < position.count; i++) if (belts) lay(geometry, table, belts.path, belts.sizes, i, out); else stand(geometry, table, i, out);
  const { start, count } = geometry.drawRange, all = index ? index.array : Uint32Array.from({ length: position.count }, (_, i) => i);
  return { position: out, index: all.subarray(start, Math.min(all.length, start + count)) };
}
/** 무리의 좌표로 담긴 보통 메시를 전차의 좌표로 놓은 것. */
export function placed(mesh, tank, instance) {
  const { attributes: { position }, index } = mesh.geometry, at = new T.Matrix4().copy(tank.matrixWorld).invert().multiply(mesh.matrixWorld), out = new Float64Array(position.count * 3);
  if (instance) at.multiply(instance);
  for (let i = 0; i < position.count; i++) v.fromBufferAttribute(position, i).applyMatrix4(at).toArray(out, i * 3);
  return { position: out, index: index ? index.array : Uint32Array.from({ length: position.count }, (_, i) => i) };
}
