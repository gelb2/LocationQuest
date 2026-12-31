// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
// GPU 없이 그림자 지도를 칠하는 렌더러. three.js 의 그림자 패스(WebGLShadowMap)는 원본을 그대로 돌리고, 프레임버퍼, 가위, 지우기, 옮기기, 삼각형 채우기만 대신한다.
// 깊이는 게임처럼 16비트다. 셰이더가 자리를 옮기는 물체 가운데 나무 그림은 해를 보는 타원으로 칠하고, 무너진 조각의 묶음은 게임의 표에서 자리를 읽어 칠한다. 자세 표를 읽는 유닛은 칠하지 않는다.
import * as THREE from 'three';
import { WebGLShadowMap } from 'three/src/renderers/webgl/WebGLShadowMap.js';

const place = new THREE.Matrix4(), own = new THREE.Matrix4(), full = new THREE.Matrix4(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();

/** `note(그린 것)` 은 물체를 그릴 때마다 { object, target, ranges, instances, triangles } 를 받는다. `paint` 가 거짓이면 세기만 한다. `wide` 는 페이지에서 놓은 색인의 한 칸 크기(바이트)를 적어 둔 표다.
 * `about(물체)` 를 주면 텍셀마다 누가 칠했는지도 적는다. 번호는 `ownersOf`, 번호의 물체에 대해 `about` 이 답한 것은 `ownerOf` 가 준다.
 * `poseTable()` 은 무너진 조각의 자리를 적는 게임의 함수(battle/cut-batch.js 의 `poseTable`)를 준다. 게임의 모듈은 지도를 연 뒤에 읽어야 하므로 처음 칠할 때 부른다. */
export function softRenderer({ note, paint = true, wide, about, poseTable } = {}) {
  const numbers = new WeakMap(), owners = [undefined];
  /** 물체의 번호. 0 은 모른다는 뜻이다. */
  function numberOf(object) {
    let number = numbers.get(object);
    if (number === undefined) { number = owners.length < 65536 ? owners.push(about(object)) - 1 : 0; numbers.set(object, number); }
    return number;
  }
  const tables = new WeakMap(), lines = new WeakMap();
  let order;
  /** 묶음의 재질이 지금 셰이더에 넘기는 자리의 표. */
  function tableOf(material) {
    let uniform = tables.get(material);
    if (!uniform) {
      const shader = { uniforms: {}, vertexShader: 'void main() {', fragmentShader: '' };
      material.onBeforeCompile(shader, renderer);
      uniform = shader.uniforms.piecePose;
      if (!uniform) throw new Error('무너진 조각의 묶음인데 재질이 자리의 표(piecePose)를 읽지 않는다');
      tables.set(material, uniform);
    }
    return uniform.value.image.data;
  }
  /** 구간의 첫 꼭짓점 `start` 로 칸을 찾아 그 자리를 표에서 읽는다. 표의 한 줄에 행렬의 몇 번째 값이 적히는지는 게임이 적는 함수에 번호를 적은 행렬을 넘겨 안다. */
  function seatOf({ userData: { spans } }, data, start) {
    if (!order) { const one = poseTable()(1); one.write(0, Array.from({ length: 16 }, (_, i) => i)); order = Array.from(one.data); }
    if (!lines.has(spans)) lines.set(spans, new Map(Array.from(spans.start, (at, i) => [at, i])));
    const line = lines.get(spans).get(start), { elements } = own.identity();
    if (line === undefined) throw new Error(`무너진 조각의 묶음에 ${start}번째 꼭짓점에서 시작하는 칸이 없다`);
    for (let k = 0, at = (spans.first + line) * order.length; k < order.length; k++) elements[order[k]] = data[at + k];
    return own;
  }
  const framebuffer = () => ({ depth: null }), kept = new WeakMap(), textures = new WeakMap(), names = { FRAMEBUFFER: 1, READ_FRAMEBUFFER: 2, DRAW_FRAMEBUFFER: 3, DEPTH_ATTACHMENT: 4, TEXTURE_2D: 5, FRAMEBUFFER_COMPLETE: 6, DEPTH_BUFFER_BIT: 256, NEAREST: 7, NONE: 0 };
  const now = { read: null, draw: null, scissor: new THREE.Vector4(), cut: false, viewport: new THREE.Vector4(), write: true, current: undefined, target: null };
  const bytes = () => { const index = now.current?.geometry.index; return index ? index.array?.BYTES_PER_ELEMENT ?? wide?.get(index) ?? 1 : 1; };
  const limits = ({ width, height }) => now.cut ? [Math.max(0, now.scissor.x), Math.max(0, now.scissor.y), Math.min(width, now.scissor.x + now.scissor.z), Math.min(height, now.scissor.y + now.scissor.w)] : [0, 0, width, height];
  function sent(ranges, instances = 1) {
    const { current: { object } } = now, triangles = object.isPoints || object.isLine ? 0 : ranges.reduce((sum, [, count]) => sum + count, 0) / 3 * instances;
    note?.({ ...now.current, target: now.target, ranges, instances, triangles });
    if (paint && now.draw?.depth) fill(now.draw.depth, now.current, ranges, instances);
  }
  function fill(into, { object, geometry, material, camera }, ranges, instances) {
    if (object.isPoints || object.isLine || material.depthWrite === false) return;
    const { position, treeShape } = geometry.attributes, { index } = geometry, { depth, owner, width: W, height: H } = into, [left, low, right, high] = limits(into), number = owner ? numberOf(object) : 0;
    if (typeof position?.getX !== 'function' || geometry.attributes.place) return;
    const eye = full.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements.slice(), q = new Float64Array(9);
    const put = (x, y, d) => { const value = Math.round(d * 65535), at = y * W + x; if (value < depth[at]) { depth[at] = value; if (owner) owner[at] = number; } };
    if (treeShape) {
      const w = object.matrixWorld.elements;
      for (const [start, count] of ranges) for (let i = start; i < start + count; i += 6) {
        const k = index.getX(i);
        if (geometry.attributes.lodDither?.getX(k) < -2.5) continue;
        const spread = THREE.DataUtils.fromHalfFloat(treeShape.array[k * 4]), tall = THREE.DataUtils.fromHalfFloat(treeShape.array[k * 4 + 1]), x = position.getX(k) + w[12], y = position.getY(k) + w[13] + tall * .5, z = position.getZ(k) + w[14];
        const u = ((eye[0] * x + eye[4] * y + eye[8] * z + eye[12]) * .5 + .5) * W, v = ((eye[1] * x + eye[5] * y + eye[9] * z + eye[13]) * .5 + .5) * H, d = (eye[2] * x + eye[6] * y + eye[10] * z + eye[14]) * .5 + .5, ru = Math.hypot(eye[0], eye[4], eye[8]) * .5 * W * spread * .5, rv = Math.hypot(eye[1], eye[5], eye[9]) * .5 * H * tall * .5;
        for (let b = Math.max(low, Math.ceil(v - rv)); b < Math.min(high, v + rv); b++) for (let a = Math.max(left, Math.ceil(u - ru)); a < Math.min(right, u + ru); a++) if (((a + .5 - u) / ru) ** 2 + ((b + .5 - v) / rv) ** 2 < 1) put(a, b, d);
      }
      return;
    }
    const side = material.side, poses = object.userData.pieces && tableOf(material);
    for (let n = 0; n < instances; n++) {
      let m = object.matrixWorld;
      if (object.isInstancedMesh) m = place.multiplyMatrices(object.matrixWorld, own.fromArray(object.instanceMatrix.array, n * 16));
      const mirrored = object.matrixWorld.determinant() < 0, e = view.multiplyMatrices(full, m).elements;
      for (const [start, count] of ranges) for (let i = start; i + 2 < start + count; i += 3) {
        if (poses && i === start) view.multiplyMatrices(full, seatOf(geometry, poses, start));
        for (let c = 0; c < 3; c++) {
          const k = index ? index.array[i + c] : i + c, x = position.getX(k), y = position.getY(k), z = position.getZ(k);
          q[c * 3] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * .5 + .5) * W; q[c * 3 + 1] = ((e[1] * x + e[5] * y + e[9] * z + e[13]) * .5 + .5) * H; q[c * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * .5 + .5;
        }
        const area = (q[3] - q[0]) * (q[7] - q[1]) - (q[4] - q[1]) * (q[6] - q[0]);
        if (!area) continue;
        const front = area > 0 !== mirrored;
        if (side === THREE.FrontSide && !front || side === THREE.BackSide && front) continue;
        const x0 = Math.max(left, Math.ceil(Math.min(q[0], q[3], q[6]) - .5)), x1 = Math.min(right - 1, Math.floor(Math.max(q[0], q[3], q[6]) - .5)), y0 = Math.max(low, Math.ceil(Math.min(q[1], q[4], q[7]) - .5)), y1 = Math.min(high - 1, Math.floor(Math.max(q[1], q[4], q[7]) - .5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const fx = x + .5 - q[0], fy = y + .5 - q[1], u = (fx * (q[7] - q[1]) - fy * (q[6] - q[0])) / area, v = (fy * (q[3] - q[0]) - fx * (q[4] - q[1])) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const d = q[2] + u * (q[5] - q[2]) + v * (q[8] - q[2]);
          if (d >= 0 && d <= 1) put(x, y, d);
        }
      }
    }
  }
  const multi = {
    multiDrawElementsWEBGL(mode, counts, at, type, starts, from, drawn) { sent(Array.from({ length: drawn }, (_, i) => [starts[from + i] / bytes(), counts[at + i]])); },
    // 색인 없는 묶음의 시작과 길이는 바이트가 아니라 꼭짓점의 수다.
    multiDrawArraysWEBGL(mode, starts, at, counts, from, drawn) { sent(Array.from({ length: drawn }, (_, i) => [starts[at + i], counts[from + i]])); },
  };
  const gl = { ...names, getExtension: name => name === 'WEBGL_multi_draw' ? multi : null, getParameter: () => 4096,
    createFramebuffer: framebuffer, deleteFramebuffer() {}, drawBuffers() {}, readBuffer() {}, checkFramebufferStatus: () => names.FRAMEBUFFER_COMPLETE,
    framebufferTexture2D(_, at, type, texture) { now.draw.depth = texture; },
    // WebGL2 의 옮기기도 가위에 잘린다.
    blitFramebuffer(sx0, sy0, sx1, sy1, dx0, dy0, dx1, dy1) {
      if (!paint) return;
      const from = now.read.depth, to = now.draw.depth, [left, low, right, high] = limits(to);
      for (let y = Math.max(dy0, low); y < Math.min(dy1, high); y++) {
        const x0 = Math.max(dx0, left), x1 = Math.min(dx1, right), at = (y - dy0 + sy0) * from.width;
        if (x0 < x1) for (const each of ['depth', 'owner']) to[each]?.set(from[each].subarray(at + x0 - dx0 + sx0, at + x1 - dx0 + sx0), y * to.width + x0);
      }
    },
    drawElements(mode, count, type, offset) { sent([[offset / bytes(), count]]); }, drawArrays(mode, start, count) { sent([[start, count]]); } };
  const state = { bindFramebuffer(target, buffer) { if (target !== names.READ_FRAMEBUFFER) now.draw = buffer; if (target !== names.DRAW_FRAMEBUFFER) now.read = buffer; }, setBlending() {}, setScissorTest(on) { now.cut = on; }, scissor(box) { now.scissor.copy(box); }, viewport(box) { now.viewport.copy(box); },
    buffers: { color: { setClear() {}, setMask() {} }, depth: { setTest() {}, setMask(on) { now.write = on; }, setClear() {}, getReversed: () => false }, stencil: { setMask() {} } } };
  const renderer = {
    capabilities: { maxTextureSize: 4096 }, extensions: { has: () => true }, info: { update() {} }, autoClear: true, state, clippingPlanes: [],
    properties: { get: thing => thing.isMaterial ? { __version: thing.version } : textures.get(thing) ?? textures.set(thing, {}).get(thing) },
    getContext: () => gl, getRenderTarget: () => now.target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getDrawingBufferSize: size => size.set(1440, 663),
    initTexture(texture) { const { width, height } = texture.image; renderer.properties.get(texture).__webglTexture = { width, height, depth: new Uint16Array(width * height).fill(65535), owner: about && new Uint16Array(width * height) }; },
    setRenderTargetFramebuffer(target, buffer) { kept.set(target, buffer); },
    initRenderTarget() { throw new Error('색 그림이 있는 타깃은 만들지 않는다'); },
    setRenderTarget(target) {
      now.target = target;
      state.bindFramebuffer(names.FRAMEBUFFER, target ? kept.get(target) : null);
      if (target?.viewport) { state.viewport(target.viewport); state.scissor(target.scissor); }
      state.setScissorTest(target?.scissorTest ?? false);
    },
    clear() {
      state.buffers.depth.setMask(true);
      const into = now.draw?.depth;
      if (!into || !paint) return;
      const [left, low, right, high] = limits(into);
      for (let y = low; y < high; y++) { into.depth.fill(65535, y * into.width + left, y * into.width + right); into.owner?.fill(0, y * into.width + left, y * into.width + right); }
    },
    renderBufferDirect(camera, scene, geometry, material, object, group) {
      const { index, attributes: { position }, drawRange } = geometry, all = index ? index.count : position?.count ?? 0;
      now.current = { camera, geometry, material, object };
      const start = Math.max(drawRange.start, group?.start ?? 0), count = Math.min(all, drawRange.start + drawRange.count, (group?.start ?? 0) + (group?.count ?? Infinity)) - start;
      // 칸을 고르는 쪽(part-spans.js)이 명령을 바꿔 끼운 자리는 `getContext()` 가 주는 것이다. 여기의 `gl` 을 바로 부르면 지도를 여는 대역이 그 사본을 쓸 때 메시가 통째로 나간다.
      const instances = object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity) : 1;
      if (count > 0 && count !== Infinity && instances) {
        if (now.viewport.z !== (now.target?.width ?? now.viewport.z)) throw new Error('뷰포트가 지도의 크기와 다르다');
        if (object.isBatchedMesh) sent(Array.from({ length: object._multiDrawCount }, (_, i) => [object._multiDrawStarts[i] / bytes(), object._multiDrawCounts[i]]));
        else if (object.isInstancedMesh || geometry.isInstancedBufferGeometry) sent([[start, count]], instances);
        else if (index) renderer.getContext().drawElements(4, count, 5125, start * bytes()); else renderer.getContext().drawArrays(4, start, count);
      }
      now.current = undefined;
    },
    /** 본 화면을 그릴 때와 같은 차례다: 카메라의 투영으로 물체를 고르고, 그림자 패스를 부르고, 고른 것을 그린다. */
    render(scene, camera) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const list = [];
      (function visit(object) {
        if (!object.visible) return;
        if (object.layers.test(camera.layers) && (object.isMesh || object.isLine || object.isPoints) && (!object.frustumCulled || object.intersectsFrustum(frustum))) list.push(object);
        for (const child of object.children) visit(child);
      })(scene);
      renderer.shadowMap.render([], scene, camera);
      for (const object of list) {
        const { geometry } = object;
        for (const [each, group] of Array.isArray(object.material) ? geometry.groups.map(group => [object.material[group.materialIndex], group]) : [[object.material, null]]) {
          const material = each.allowOverride === false ? each : scene.overrideMaterial ?? each;
          object.onBeforeRender(renderer, scene, camera, geometry, material, group);
          renderer.renderBufferDirect(camera, scene, geometry, material, object, group);
          object.onAfterRender(renderer, scene, camera, geometry, material, group);
        }
      }
    },
  };
  renderer.shadowMap = new WebGLShadowMap(renderer, { update: ({ geometry }) => geometry }, renderer.capabilities);
  Object.assign(renderer.shadowMap, { enabled: true, autoUpdate: false });
  return {
    renderer, gl,
    /** 타깃에 칠한 16비트 깊이. */
    depthOf: target => kept.get(target).depth.depth,
    /** 텍셀마다 마지막으로 칠한 물체의 번호와, 그 번호의 물체. */
    ownersOf: target => kept.get(target).depth.owner,
    ownerOf: number => owners[number],
  };
}

/** 두 깊이 그림에서 `most` 단계보다 다른 텍셀의 수. */
export function apart(a, b, most = 1) {
  let count = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > most) count++;
  return count;
}
