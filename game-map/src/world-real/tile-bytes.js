// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { pageBytes } from '../gpu-arrays.js';

/** 밉맵까지 더한 그림의 크기(바이트). 작은 그림들을 더하면 삼분의 일이 는다. */
export const textureBytes = texture => texture.image ? Math.round((texture.image.width ?? 0) * (texture.image.height ?? 0) * 4 * (texture.generateMipmaps && !texture.isDataTexture ? 4 / 3 : 1)) : 0;

/** 묶음이 GPU로 보낼 바이트. 함께 쓰는 땅의 버퍼는 `includeGround` 일 때만 센다. */
export function bytesOf(group, includeGround) {
  let bytes = 0;
  const seen = new Set();
  group.traverse(object => {
    const { geometry } = object;
    if (!geometry || seen.has(geometry) || geometry.userData.pooled && !includeGround) return;
    seen.add(geometry);
    for (const attribute of [...Object.values(geometry.attributes), geometry.index]) bytes += pageBytes(attribute);
  });
  return bytes;
}

/** The arrays an object keeps on the page: its geometry's, unless pooled, and its instances'. */
const arraysOf = object => [...Object.values(object.geometry && !object.geometry.userData.pooled ? { ...object.geometry.attributes, index: object.geometry.index } : {}), object.instanceMatrix, object.instanceColor];

/** Adds up the bytes of the arrays under `root` by the kind `kindOf` gives each object, for measuring. */
function bytesByKind(root, kindOf, into = {}) {
  const seen = new Set();
  root.traverse(object => {
    for (const attribute of arraysOf(object)) {
      if (seen.has(attribute)) continue;
      const bytes = pageBytes(attribute);
      if (!bytes) continue;
      seen.add(attribute);
      const kind = kindOf(object);
      into[kind] = (into[kind] ?? 0) + bytes;
    }
  });
  return into;
}

/** What a tile's parts still keep on the page now, by mesh name. */
export function heldBytes(tile) {
  const pooled = tile.slot.groundMeshes?.[0].geometry;
  return bytesByKind(tile.group, object => object.name || object.type, pooled ? { 'Pooled ground': [...Object.values(pooled.attributes), pooled.index].reduce((sum, attribute) => sum + pageBytes(attribute), 0) } : {});
}

/** What each kind of part holds as it joins: the arrays that go to the GPU and the instances the page keeps. */
export function tally(tile, group, label) {
  tile.made = bytesByKind(group, object => object.userData.part ? label + ' ' + object.userData.part : label, tile.made);
}
