// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// GPU 없이 한 장에 무엇을 보내는지 센다. three.js 가 고르는 차례(보임, 층, 화면 밖, 그리기 직전의 부름)를 그대로 밟고, gl 에 닿은 명령만 센다.
import { Box3, Frustum, Matrix4, Sphere, Vector3 } from 'three';

const drawable = object => object.isMesh || object.isPoints || object.isLine || object.isSprite;
const sphere = new Sphere(), matrix = new Matrix4(), point = new Vector3();

/** 렌더러 대역에 얹을 것과, 한 장을 세는 `shoot`. */
export function makeShooter() {
  let current, renderer, list = [];
  const sent = (ranges, instances = 1) => { if (current) list.push({ ...current, ranges, instances }); };
  const bytes = () => current?.geometry.index?.array.BYTES_PER_ELEMENT ?? 1;
  const multi = { multiDrawElementsWEBGL(mode, counts, at, type, starts, from, drawn) { sent(Array.from({ length: drawn }, (_, i) => [starts[from + i] / bytes(), counts[at + i]])); } };
  const gl = {
    getExtension: name => name === 'WEBGL_multi_draw' ? multi : null, getParameter: () => 4096,
    drawElements(mode, count, type, offset) { sent([[offset / bytes(), count]]); }, drawArrays(mode, start, count) { sent([[start, count]]); },
  };
  const stand = {
    properties: { has: () => true, get: material => ({ __version: material?.version }) },
    // 셰이더를 엮는 줄(tile-weave.js)은 넘긴 묶음을 끝까지 훑어야 조각을 보인다.
    compileAsync: async root => { root.traverse(() => {}); },
    /** WebGLRenderer.renderBufferDirect 가 그릴 구간을 정하는 셈. */
    renderBufferDirect(camera, scene, geometry, material, object, group) {
      const { index, attributes: { position }, drawRange } = geometry, all = index ? index.count : position?.count ?? 0;
      const gl = renderer.getContext();
      // 단계마다 다른 재질로 같은 메시를 그리는 묶음이 있다. 실제로 쓰는 재질을 적는다.
      if (current) current = { ...current, material };
      if (object.isBatchedMesh) { if (object._multiDrawCount) sent(Array.from({ length: object._multiDrawCount }, (_, i) => [object._multiDrawStarts[i] / bytes(), object._multiDrawCounts[i]])); return; }
      const start = Math.max(drawRange.start, group?.start ?? 0), count = Math.min(all, drawRange.start + drawRange.count, (group?.start ?? 0) + (group?.count ?? Infinity)) - start;
      if (count < 0 || count === Infinity) return;
      const instances = object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity) : 1;
      if (!instances) return;
      if (object.isInstancedMesh || geometry.isInstancedBufferGeometry) sent([[start, count]], instances); else if (index) gl.drawElements(4, count, 5125, start * bytes()); else gl.drawArrays(4, start, count);
    },
  };
  const frustum = new Frustum(), view = new Matrix4();
  /** 한 장을 그려 보낸 명령의 목록을 준다. */
  function shoot(own, scene, camera) {
    renderer = own;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const queue = [];
    (function visit(object) {
      if (!object.visible) return;
      if (drawable(object) && object.layers.test(camera.layers) && (!object.frustumCulled || object.intersectsFrustum(frustum))) queue.push(object);
      for (const child of object.children) visit(child);
    })(scene);
    list = [];
    for (const object of queue) {
      const { geometry } = object, parts = Array.isArray(object.material) ? geometry.groups.map(group => [object.material[group.materialIndex], group]) : [[object.material]];
      for (const [material, group] of parts) if (material?.visible) {
        object.onBeforeRender(renderer, scene, camera, geometry, material, group);
        current = { object, geometry, material };
        renderer.renderBufferDirect(camera, scene, geometry, material, object, group ?? null);
        current = undefined;
        object.onAfterRender(renderer, scene, camera, geometry, material, group);
      }
    }
    return list;
  }
  return { stand, gl, shoot };
}

export const trianglesOf = ({ object, ranges, instances }) => object.isPoints || object.isLine ? 0 : ranges.reduce((sum, [, count]) => sum + count, 0) / 3 * instances;

/** 보낸 명령 하나를 낱개로 가른다: 인스턴스마다, 구간마다, 또는 메시 하나. `at` 은 월드의 가운데, `radius` 는 반지름, `key` 는 같은 것을 가리키는 이름이다. 자리를 셰이더가 정하는 묶음은 빈 목록이다. */
export function piecesOf(draw) {
  const { object, geometry, ranges, instances } = draw, position = geometry.attributes.position, each = ranges.reduce((sum, [, count]) => sum + count, 0) / 3;
  if (object.isInstancedMesh) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    return Array.from({ length: instances }, (_, i) => {
      sphere.copy(geometry.boundingSphere).applyMatrix4(matrix.multiplyMatrices(object.matrixWorld, matrix.fromArray(object.instanceMatrix.array, i * 16)));
      return { at: sphere.center.clone(), radius: sphere.radius, triangles: each };
    }).filter(({ radius }) => radius > 0);
  }
  if (geometry.isInstancedBufferGeometry || !position || !object.isMesh) return [];
  if (!geometry.userData.spans && ranges.length === 1) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    sphere.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
    return [{ at: sphere.center.clone(), radius: sphere.radius, triangles: each }];
  }
  const box = new Box3(), { index } = geometry;
  return ranges.map(([start, count]) => {
    box.makeEmpty();
    for (let i = 0, step = Math.max(3, Math.floor(count / 48)); i < count; i += step) { const at = index ? index.getX(start + i) : start + i; box.expandByPoint(point.fromBufferAttribute(position, at)); }
    box.getBoundingSphere(sphere).applyMatrix4(object.matrixWorld);
    return { at: sphere.center.clone(), radius: sphere.radius, triangles: count / 3, key: geometry.uuid + ' ' + start };
  });
}

/** 카메라가 지도 밖 1,000km를 볼 때도 걸러지지 않으면 화면 밖 컬링이 없는 것이다. */
export function uncullable(object, reach) {
  if (object.frustumCulled !== true) return 'frustumCulled 가 꺼져 있습니다';
  const away = new Frustum().setFromProjectionMatrix(new Matrix4().makePerspective(-.1, .1, .1, -.1, 1, 100).multiply(new Matrix4().makeTranslation(-1e6, 0, -1e6)));
  if (object.intersectsFrustum(away)) return '지도 밖을 보아도 그립니다(경계가 무한대이거나 컬링을 덮어썼습니다)';
  const radius = object.boundingSphere?.radius ?? object.geometry?.boundingSphere?.radius;
  if (radius > reach) return `경계의 반지름이 ${Math.round(radius)}m 로 지도보다 큽니다`;
}
