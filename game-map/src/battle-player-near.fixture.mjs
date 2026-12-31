// 내 전차의 셰이더(render/pose-paint.js, player-near.js)가 정점을 놓는 자리를 자바스크립트로 셈한다.
import * as T from 'three';

const v = new T.Vector3(), row = new T.Matrix4(), hub = new T.Vector3();
const read = (attr, method, i) => attr.isFloat16BufferAttribute ? T.DataUtils.fromHalfFloat(attr[method](i)) : attr[method](i);
function rowOf(table, at) { const e = table.subarray(at * 16, at * 16 + 12); return row.set(...e, 0, 0, 0, 1); }

/** 정점 하나를 전차의 좌표로 옮긴다. `out` 에 적는다. */
function stand({ attributes }, table, i, out) {
  const { position, part, bone } = attributes;
  v.fromBufferAttribute(position, i);
  if (part && read(part, 'getW', i)) {
    const k = read(part, 'getW', i), line = bone.getX(i) * 16, turn = table[line + (k > 0 ? 12 : 13)] * Math.abs(k);
    hub.set(0, read(part, 'getY', i), read(part, 'getZ', i));
    v.sub(hub).applyAxisAngle(new T.Vector3(1, 0, 0), turn).add(hub);
  }
  return v.applyMatrix4(rowOf(table, bone.getX(i))).toArray(out, i * 3);
}
/** 궤도판의 정점. `ring` 은 셰이더가 읽는 고리의 표, `sizes` 는 고리마다 [칸의 수, 길이] 다. */
function lay({ attributes: { position, link } }, table, { data, width }, sizes, i, out) {
  const w = read(link, 'getW', i), ring = Math.abs(w) - 1, [count, long] = sizes[ring], gone = table[w > 0 ? 12 : 13] * count / long, step = -gone - Math.floor(-gone), along = (read(link, 'getX', i) + step) / count * width, here = Math.floor(along);
  // 두 자리 사이에서 꺾이는 곳까지는 앞 변을, 그 뒤로는 다음 변을 따른다.
  const [from, next] = [here, here + 1].map(at => data.subarray((ring * width + at % width) * 4, (ring * width + at % width) * 4 + 4)), gap = long / width, went = (along - here) * gap, turn = [from[2] - next[2], next[3] - from[3]];
  const corner = ((next[0] - from[0] - gap * next[2]) * turn[0] + (next[1] - from[1] + gap * next[3]) * turn[1]) / Math.max(turn[0] ** 2 + turn[1] ** 2, 1e-9), before = went < corner;
  const [, , c, s] = before ? from : next, way = before ? went : went - gap, place = [(before ? from : next)[0] + way * c, (before ? from : next)[1] - way * s];
  const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
  return v.set(x + read(link, 'getY', i), c * y - s * z + place[1], s * y + c * z + place[0] + read(link, 'getZ', i)).applyMatrix4(rowOf(table, 0)).toArray(out, i * 3);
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
