// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { Box3, Sphere, Vector3 } from 'three';
import { mapBuffers } from './mapped/buffer-pool.js';
import { onPage } from './gpu-arrays.js';

// 건물 가림과 합친 전차의 재질·그림자 값은 한 면의 세 정점에서 같다.
// Metal에서 마지막 정점의 값을 읽기 위해 매번 임시 인덱스를 만드는 일을 피한다.
export function useFirstVertex(gl) {
  const vertex = gl.getExtension('WEBGL_provoking_vertex');
  vertex?.provokingVertexWEBGL(vertex.FIRST_VERTEX_CONVENTION_WEBGL);
}

/** 한 번에 보내는 삼각형. 100만 개마다 GPU 메모리가 약 190MB 잡히고 덜 그려도 돌아오지 않는다. */
export const passTriangles = 250000;
/** 큰 장면을 나눠 보낸다. 휴대폰 GPU는 화면에 칠하기 전에 한 번에 받은 삼각형을 모두 메모리에 적어 둔다. 같은 화면에 이어 그리므로 그림은 같다. */
export function shortPasses(renderer, most = passTriangles) {
  const gl = renderer.getContext(), { info } = renderer, update = info.update, target = renderer.setRenderTarget;
  let drawn = 0;
  info.update = (count, mode, instances) => {
    update(count, mode, instances);
    if (mode !== gl.TRIANGLES) return;
    drawn += count / 3 * instances;
    if (drawn < most) return;
    drawn = 0;
    gl.flush();
  };
  renderer.setRenderTarget = (to, face, level) => {
    drawn = 0;
    target.call(renderer, to, face, level);
  };
}

/** 끊긴 그래픽 연결을 되살려 달라고 하지 않는다. 지도는 페이지를 다시 열어 복구한다.
 * 되살리기를 기다리는 캔버스가 있으면 Safari는 다시 연 뒤에도 앞 페이지의 지도와 GPU 자료를 모두 쥐고 있다.
 * three.js도 같은 사건에서 되살리기를 청하므로 렌더러를 만들기 전에 붙인다. */
export function letLostGo(canvas, lost) {
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault = () => {}; lost(); });
  return canvas;
}

/** 화면을 다 채우는 불투명한 캔버스의 연결. three.js는 alpha: false로 불러도 투명한 캔버스를 연다.
 * 투명하면 브라우저가 매 장 페이지 바탕을 깔고 그 위에 캔버스를 화면 크기만큼 섞는다. 열지 못하면 null이고 three.js가 스스로 연다. */
export const solidContext = (canvas, powerPreference) =>
  canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false, powerPreference });

export function sceneLifetime() {
  const disposers = [];
  let closed = false;
  return {
    defer(dispose) {
      if (closed) dispose();
      else disposers.push(dispose);
    },
    close() {
      if (closed) return;
      closed = true;
      const errors = [];
      while (disposers.length) {
        try {
          disposers.pop()();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, '3D 지도 자원을 해제할 수 없습니다.');
    },
  };
}

export function sceneResources(scene) {
  const ownedMaterials = new Set();
  const externalMaterials = new Set();
  const textures = new Set();
  function useMaterials(materials) {
    for (const material of materials.flat()) ownedMaterials.add(material);
  }
  // Material.clone()은 userData 속 텍스처를 JSON으로 복사한다. 설명만 남은 객체에는 GPU 자원이 없다.
  function useTextures(values) {
    for (const texture of values) if (texture?.isTexture) textures.add(texture);
  }
  return {
    useMaterials,
    useTextures,
    externalMaterial(material) {
      externalMaterials.add(material);
    },
    release() {
      const geometries = new Set(), skeletons = new Set();
      scene.traverse(object => {
        if (object.skeleton) skeletons.add(object.skeleton);
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) useMaterials([object.material]);
        if (object.isInstancedMesh) object.dispose();
      });
      for (const material of ownedMaterials) {
        if (externalMaterials.has(material)) continue;
        useTextures(material.userData.extraTextures ?? []);
        useTextures(Object.values(material));
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      ownedMaterials.clear();
      externalMaterials.clear();
      textures.clear();
    },
  };
}

// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
function dropArray() {
  // 버퍼가 아직 묶여 있다. 놓은 뒤에도 고칠 색인은 여기서 제 버퍼를 적어 둔다.
  this.landed?.();
  mapBuffers.recycle(this.array);
  this.array = null;
}

/** 다시 고치지 않는 도형은 그래픽 메모리에 올린 뒤 페이지 사본을 버린다. 외곽은 먼저 계산해 둔다. */
export function dropVertices(geometry) {
  for (const attribute of [...Object.values(geometry.attributes), geometry.index]) attribute?.onUpload(dropArray);
  return geometry;
}

function dropPicture(texture) {
  const { image } = texture;
  if (!image) return;
  // A texture still waiting for its picture keeps asking.
  if (image.data) {
    mapBuffers.recycle(image.data);
    image.data = null;
    // 줄인 그림도 같은 배열을 나눠 본다.
    if (texture.mipmaps?.length) texture.mipmaps = [];
  }
  // A compressed texture's bytes are in its mipmaps.
  else if (texture.isCompressedTexture && texture.mipmaps?.length) {
    for (const mip of texture.mipmaps) if (mip?.data) mapBuffers.recycle(mip.data);
    texture.mipmaps = [];
  }
  else if (typeof image.close === 'function') image.close();
  else if ('getContext' in image && image.width) image.width = image.height = 0;
  else return;
  texture.onUpdate = null;
}

/** Both the GPU and the page let go of `texture`. Given a new picture and `needsUpdate`, it is sent again. */
export function letGo(texture) {
  dropPicture(texture);
  texture.dispose();
}

/** The page keeps no copy of `texture` once the GPU has it. */
export function dropOnUpload(texture) {
  texture.onUpdate = dropPicture;
  return texture;
}

/** 외곽을 미리 계산한다. 조각을 장면에 붙이는 프레임에 한꺼번에 하지 않게, 정점 4만 개마다 쉰다. */
export function* boundSteps(root) {
  const geometries = new Set();
  root.traverse(({ geometry, isBatchedMesh }) => { if (geometry && !isBatchedMesh && !geometry.userData.pooled && geometry.attributes.position?.array) geometries.add(geometry); });
  let done = 0;
  for (const geometry of geometries) {
    if (geometry.attributes.position.count > boundStep) yield* wideBoundSteps(geometry);
    geometry.boundingBox ?? geometry.computeBoundingBox();
    geometry.boundingSphere ?? geometry.computeBoundingSphere();
    done += geometry.attributes.position.count;
    if (done >= boundStep) { done = 0; yield; }
  }
}

const boundStep = 3e4;
/** three 의 computeBoundingBox, computeBoundingSphere 와 같은 셈을 정점 `boundStep` 개씩 나눠 한다. 공사장 담처럼 메시 하나가 14만 정점이면 한 번에 13ms가 걸린다. */
function* wideBoundSteps(geometry) {
  const { position } = geometry.attributes, { array, count } = position, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  if (position.isInterleavedBufferAttribute || position.normalized || position.itemSize !== 3 || geometry.morphAttributes.position) return;
  if (geometry.boundingBox && geometry.boundingSphere) return;
  for (let from = 0; from < count; from += boundStep) { reachOf(array, from * 3, Math.min(count, from + boundStep) * 3, low, high); yield; }
  const box = new Box3(new Vector3(...low), new Vector3(...high)), center = box.getCenter(new Vector3());
  geometry.boundingBox ??= box;
  if (geometry.boundingSphere) return;
  let most = 0;
  for (let from = 0; from < count; from += boundStep) { most = farthest(array, from * 3, Math.min(count, from + boundStep) * 3, center, most); yield; }
  geometry.boundingSphere = new Sphere(center, Math.sqrt(most));
}
function reachOf(array, from, to, low, high) {
  for (let at = from; at < to; at += 3) for (let axis = 0; axis < 3; axis++) {
    const value = array[at + axis];
    if (value < low[axis]) low[axis] = value;
    if (value > high[axis]) high[axis] = value;
  }
}
function farthest(array, from, to, { x, y, z }, most) {
  for (let at = from; at < to; at += 3) {
    const dx = x - array[at], dy = y - array[at + 1], dz = z - array[at + 2], away = dx * dx + dy * dy + dz * dz;
    if (away > most) most = away;
  }
  return most;
}

/** Once the GPU holds the bytes of a part that never changes, the page drops its own copy.
 * Bounds are worked out first, because the camera's culling reads them later. Instances, which move, keep theirs.
 * 전투에서 자를 도형은 페이지에 남긴다. `arrays`(gpu-arrays.js)가 있으면 그것도 놓고, 읽을 때 되읽는다. */
export function keepOnGpuOnly(root, arrays, { keepOwned = true } = {}) {
  const seen = new Set();
  root.traverse(object => {
    const { geometry } = object;
    // A slot's pooled ground keeps its arrays, so the next tile is written into the same buffers.
    if (geometry && !object.isBatchedMesh && !geometry.userData.pooled && !seen.has(geometry) && onPage(geometry.attributes.position)) {
      seen.add(geometry);
      geometry.boundingBox ?? geometry.computeBoundingBox();
      geometry.boundingSphere ?? geometry.computeBoundingSphere();
      for (const attribute of [...Object.values(geometry.attributes), geometry.index]) {
        // 전투를 켠 지도는 건물·다리마다 구간을 남긴 메쉬의 좌표를 들고 있다가, 무너진 것의 좌표만 고쳐 보낸다.
        if (keepOwned && (geometry.userData.whole || (geometry.userData.owners || geometry.userData.kept || geometry.userData.halos || geometry.userData.track) && attribute === geometry.attributes.position)) { arrays?.keep(geometry, attribute); continue; }
        if (attribute && !attribute.isInstancedBufferAttribute && !attribute.isInterleavedBufferAttribute && attribute.onUploadCallback !== dropArray) attribute.onUpload(dropArray);
      }
    }
    for (const material of [object.material].flat()) {
      if (!material || seen.has(material)) continue;
      seen.add(material);
      for (const value of [...Object.values(material), ...(material.userData.extraTextures ?? []), ...Object.values(material.uniforms ?? {}).map(uniform => uniform?.value)]) {
        if (value?.isTexture && !value.isRenderTargetTexture && !value.onUpdate) value.onUpdate = dropPicture;
      }
    }
  });
}
