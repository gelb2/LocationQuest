// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// GPU 없이 한 장에 무엇을 보내는지 센다. three.js 가 고르는 차례(보임, 층, 화면 밖, 그리기 직전의 부름)를 그대로 밟고, gl 에 닿은 명령만 센다.
import { Box3, DoubleSide, Frustum, Matrix4, PCFShadowMap, Sphere, Vector3 } from 'three';
import { steps } from '../../game-map/src/world-real/span-ranks.js';

const drawable = object => object.isMesh || object.isPoints || object.isLine || object.isSprite;
const sphere = new Sphere(), matrix = new Matrix4(), point = new Vector3();

/** 렌더러 대역에 얹을 것과, 한 장을 세는 `shoot`, 그 장의 그림자를 세는 `shade`. `patching` 은 게임이 지금 부서진 자리의 네모만 다시 그리는지(battle/shadow.js)를 답한다. */
export function makeShooter({ patching = () => false } = {}) {
  let current, renderer, list = [], shading = false, framing = false, shadowing = 0, step;
  const sent = (ranges, instances = 1) => { if (current) list.push({ ...current, ranges, instances }); };
  const bytes = () => current?.geometry.index?.array.BYTES_PER_ELEMENT ?? 1;
  const multi = {
    multiDrawElementsWEBGL(mode, counts, at, type, starts, from, drawn) { sent(Array.from({ length: drawn }, (_, i) => [starts[from + i] / bytes(), counts[at + i]])); },
    // 색인 없는 묶음의 시작과 길이는 바이트가 아니라 꼭짓점의 수다.
    multiDrawArraysWEBGL(mode, starts, at, counts, from, drawn) { sent(Array.from({ length: drawn }, (_, i) => [starts[at + i], counts[from + i]])); },
  };
  const gl = {
    getExtension: name => name === 'WEBGL_multi_draw' ? multi : null, getParameter: () => 4096,
    drawElements(mode, count, type, offset) { sent([[offset / bytes(), count]]); }, drawArrays(mode, start, count) { sent([[start, count]]); },
  };
  const stand = {
    properties: { has: () => true, get: material => ({ __version: material?.version }) },
    // 셰이더를 엮는 줄(tile-weave.js)은 넘긴 묶음을 끝까지 훑어야 조각을 보인다.
    compileAsync: async root => { root.traverse(() => {}); },
    // 그림자는 게임이 이 둘을 감싸거나 불러서 그린다(shadow-steps.js, battle/shadow.js). 차례는 WebGLShadowMap 과 같다.
    shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false, type: PCFShadowMap, render(lights, scene, camera) {
      // three.js 처럼 `autoUpdate` 가 켜져 있으면 부탁이 없어도 그린다. 새 칸만 덧붙이는 장(shadow-append.js)이 이 길로 온다.
      if (!shading && !framing || !this.needsUpdate && !this.autoUpdate) { this.needsUpdate = false; return; }
      for (const light of lights) {
        const { shadow } = light, own = shadow.camera;
        shadow.updateMatrices(light, camera);
        pass(scene, camera, own, shadow.getFrustum(), (own.layers.mask & 0xFFFFFFFE) !== 0 ? own.layers : camera.layers, ({ castShadow, isSprite }) => castShadow && !isSprite, 'Shadow');
      }
      this.needsUpdate = false;
    } },
    render(scene, camera) {
      if (!shading && !framing) return;
      if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
      own(camera);
      if (framing) {
        const lights = [];
        scene.traverseVisible(object => { if (object.isLight && object.castShadow) lights.push(object); });
        shadowing++;
        try { renderer.shadowMap.render(lights, scene, camera); } finally { shadowing--; }
      }
      pass(scene, camera, camera, frustumOf(camera), camera.layers, () => true, 'Render');
    },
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
  const own = camera => { if (camera.matrixWorldAutoUpdate && !camera.parent) camera.updateMatrixWorld(); };
  /** `seen` 의 눈으로 `scene` 을 한 번 훑어 그린다. `hook` 은 화면(Render)인지 그림자(Shadow)인지다. */
  function pass(scene, camera, seen, frustum, layers, wanted, hook) {
    const queue = [], cast = hook === 'Shadow';
    // 그림자는 고른 자리에서 바로 그리고, 화면은 다 고른 뒤에 그린다.
    (function visit(object) {
      if (!object.visible) return;
      if (drawable(object) && object.layers.test(layers) && wanted(object) && (!object.frustumCulled || object.intersectsFrustum(frustum))) { if (cast) draw(object); else queue.push(object); }
      for (const child of object.children) visit(child);
    })(scene);
    queue.forEach(draw);
    function draw(object) {
      const { geometry } = object, parts = Array.isArray(object.material) ? geometry.groups.map(group => [object.material[group.materialIndex], group]) : [[object.material]];
      for (const [own, group = null] of parts) if (own?.visible) {
        const material = !cast && own.allowOverride !== false && scene.overrideMaterial || own;
        if (cast) object.onBeforeShadow(renderer, object, camera, seen, geometry, material, group); else object.onBeforeRender(renderer, scene, camera, geometry, material, group);
        current = { object, geometry, material, seen, cast: cast || shadowing > 0, patch: patching(), step, root: scene };
        // 양면이 비치는 재질은 뒷면과 앞면을 따로 그린다.
        for (let left = !cast && material.transparent && material.side === DoubleSide && material.forceSinglePass === false ? 2 : 1; left; left--) renderer.renderBufferDirect(seen, cast ? null : scene, geometry, material, object, group);
        current = undefined;
        if (cast) object.onAfterShadow(renderer, object, camera, seen, geometry, material, group); else object.onAfterRender(renderer, scene, camera, geometry, material, group);
      }
    }
  }
  /** 한 장을 그려 보낸 명령의 목록을 준다. */
  function shoot(from, scene, camera) {
    renderer = from; list = [];
    own(camera);
    pass(scene, camera, camera, frustumOf(camera), camera.layers, () => true, 'Render');
    return list;
  }
  /** 해 그림자를 처음부터 다시 그려 보낸 명령의 목록을 준다. `seen` 은 그 명령을 그린 빛의 눈이다. */
  function shade(from, sun, scene, camera) {
    renderer = from; list = []; shading = true;
    renderer.shadowMap.needsUpdate = true;
    try { renderer.shadowMap.render([sun], scene, camera); } finally { shading = false; }
    return list;
  }
  /** 게임이 한 장을 그리는 일을 그대로 돌려 보낸 명령을 모두 준다. `steps` 는 `[이름, 일]` 이고 명령마다 어느 일이 보냈는지(`step`)와 그린 장면(`root`), 부서진 자리의 네모에 그린 것인지(`patch`)를 적는다. 그림자를 다시 그릴지도 게임이 정한 대로다. */
  function frame(from, steps) {
    renderer = from; list = []; framing = true;
    try { for (const [name, work] of steps) { step = name; work(); } } finally { framing = false; step = undefined; }
    return list;
  }
  /** 화면은 그리지 않고 게임이 정한 대로 그림자만 그려 보낸 명령을 준다. 그림자를 다시 얹을 것이 없는 장이면 빈 목록이다. */
  function shadows(from, sun, scene, camera) {
    renderer = from; list = []; framing = true; shadowing++; step = 'film';
    try { renderer.shadowMap.render([sun], scene, camera); } finally { framing = false; shadowing--; step = undefined; }
    return list;
  }
  return { stand, gl, shoot, shade, frame, shadows };
}

export const frustumOf = camera => new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
/** 공이 화면에서 벗어난 거리(m). 걸쳐 있으면 0 이다. */
export const outsideBy = (frustum, at, radius) => Math.max(0, ...frustum.planes.map(plane => -plane.distanceToPoint(at) - radius));

export const trianglesOf = ({ object, ranges, instances }) => object.isPoints || object.isLine ? 0 : ranges.reduce((sum, [, count]) => sum + count, 0) / 3 * instances;

/** 구간으로 나눈 메시(world-real/part-spans.js)의 명령 하나는 이웃한 구간 여럿을 잇거나, 구간에서 눈을 향한 쪽만 보낸다. 구간의 번호마다 보낸 첫 자리와 색인의 수를 모은다. */
export function cellsSent({ start, sizes, count: many }, ranges) {
  const order = Array.from(start, (_, i) => i).filter(i => i < many && sizes[i * steps]).sort((a, b) => start[a] - start[b]), sent = new Map();
  for (const [from, count] of ranges) {
    let low = 0, high = order.length;
    while (low < high) { const middle = low + high >> 1; if (start[order[middle]] <= from) low = middle + 1; else high = middle; }
    for (let i = Math.max(0, low - 1), at = from; at < from + count; i++) {
      const next = Math.min(from + count, start[order[i + 1]] ?? Infinity);
      const [first = at, already = 0] = sent.get(order[i]) ?? [];
      sent.set(order[i], [first, already + next - at]); at = next;
    }
  }
  return sent;
}
/** 구간마다 갈라 삼각형을 모으고, 게임이 단계를 고르는 그 상자를 함께 준다. */
function spansSent({ matrixWorld }, { uuid, userData: { spans } }, ranges) {
  const { boxes } = spans;
  return Array.from(cellsSent(spans, ranges), ([i, [, count]]) => {
    const box = new Box3(point.fromArray(boxes, i * 6).clone(), new Vector3().fromArray(boxes, i * 6 + 3)).translate(point.setFromMatrixPosition(matrixWorld)), side = box.getSize(new Vector3());
    box.getBoundingSphere(sphere);
    return { at: sphere.center.clone(), radius: sphere.radius, triangles: count / 3, key: uuid + ' ' + i, box, long: Math.max(side.x, side.y, side.z) };
  });
}

/** 보낸 명령 하나를 낱개로 가른다: 인스턴스마다, 구간마다, 또는 메시 하나. `at` 은 월드의 가운데, `radius` 는 반지름, `key` 는 같은 것을 가리키는 이름, `line` 은 인스턴스의 줄 번호다. 자리를 셰이더가 정하는 묶음은 빈 목록이다. */
export function piecesOf(draw) {
  const { object, geometry, ranges, instances } = draw, { position, lodDither } = geometry.attributes, each = ranges.reduce((sum, [, count]) => sum + count, 0) / 3;
  if (object.isInstancedMesh) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    return Array.from({ length: instances }, (_, i) => {
      sphere.copy(geometry.boundingSphere).applyMatrix4(matrix.multiplyMatrices(object.matrixWorld, matrix.fromArray(object.instanceMatrix.array, i * 16)));
      return { at: sphere.center.clone(), radius: sphere.radius, triangles: each, line: i, ...lodDither?.array && { fade: lodDither.getX(i) } };
    }).filter(({ radius }) => radius > 0);
  }
  if (geometry.isInstancedBufferGeometry || !position || !object.isMesh) return [];
  if (geometry.userData.spans) return spansSent(object, geometry, ranges);
  if (ranges.length === 1) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    sphere.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
    // 자른 조각(battle/cut.js)은 한 건물의 여러 층이 같은 원점에 선다. 칸마다 다른 것으로 본다.
    return [{ at: sphere.center.clone(), radius: sphere.radius, triangles: each, ...geometry.userData.cutSlot && { key: geometry.uuid } }];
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
