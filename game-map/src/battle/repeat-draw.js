// 정본: [휴대폰에서 해 본 속도 고침](../../../design/RENDERING-STRATEGY-CANON.md#휴대폰에서-해-본-속도-고침)
import { Material, Object3D } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';

// three.js의 WebGLBindingStates는 도형·프로그램마다 정점 연결을 두며 인스턴스만 물체마다 따로 둔다.
// 원본이 연결을 지울 때 함께 잊는다. 전투를 나가거나 표를 다 쓰면 오래된 도형을 붙들지 않는다.
function links(limit) {
  const colors = new WeakMap(), shadows = new WeakMap(), held = new WeakMap();
  function forget(slot) {
    if (slot.table.get(slot.key) === slot) slot.table.delete(slot.key);
    held.delete(slot.vao);
    slot.geometry = slot.key = slot.vao = slot.program = slot.index = null;
    slot.fields.length = slot.attributes.length = slot.buffers.length = 0;
  }
  const pool = new ReusePool(limit, () => ({ fields: [], attributes: [], buffers: [] }), forget);
  return {
    has(vao) { return held.has(vao); },
    check(vao, object, geometry) {
      const slot = held.get(vao);
      if (slot && !valid(slot, object, geometry, slot.program)) this.removeLink(vao);
    },
    get(object, geometry, depth) { return (depth ? shadows : colors).get(object.isInstancedMesh ? object : geometry); },
    remember(vao, geometry, object, program, depth) {
      const { index } = geometry;
      const bytes = index ? index.array?.BYTES_PER_ELEMENT ?? geometry.userData.spans?.indexBytes : 0;
      if (index && bytes !== 1 && bytes !== 2 && bytes !== 4) return;
      const table = depth ? shadows : colors, key = object.isInstancedMesh ? object : geometry;
      const slot = held.get(vao) ?? pool.dequeue();
      if (slot.key === key && valid(slot, object, geometry, program)) {
        if (table.get(key) !== slot) table.set(key, slot);
        return;
      }
      slot.vao = vao;
      slot.table = table;
      slot.key = key;
      slot.geometry = geometry;
      slot.program = program;
      slot.index = index;
      slot.version = index?.version;
      slot.bytes = bytes;
      const { fields, attributes, buffers } = slot, active = program.getAttributes();
      let size = 0;
      for (const name in active) {
        if (active[name].location < 0) continue;
        const attr = attributeOf(name, geometry, object);
        fields[size] = name;
        attributes[size] = attr;
        buffers[size++] = attr?.data;
      }
      fields.length = attributes.length = buffers.length = size;
      held.set(vao, slot);
      table.set(key, slot);
    },
    removeLink(vao) {
      const slot = held.get(vao);
      if (slot) { forget(slot); pool.release(slot); }
    },
    dispose() {
      while (pool.first !== -1) {
        const slot = pool.items[pool.first];
        forget(slot);
        pool.release(slot);
      }
    },
  };
}
function attributeOf(name, geometry, object) {
  const attribute = geometry.attributes[name];
  if (attribute !== undefined) return attribute;
  if (name === 'instanceMatrix') return object.instanceMatrix;
  if (name === 'instanceColor') return object.instanceColor ?? undefined;
}
function valid(slot, object, geometry, program) {
  if (!slot || slot.geometry !== geometry || slot.program !== program ||
      slot.index !== geometry.index || slot.version !== geometry.index?.version) return false;
  const { fields, attributes, buffers } = slot;
  for (let i = 0; i < fields.length; i++) {
    const value = attributeOf(fields[i], geometry, object);
    if (value !== attributes[i] || value?.data !== buffers[i]) return false;
  }
  return true;
}
function ordinary(object, geometry, material) {
  return object.isMesh && !object.isSkinnedMesh && !object.isBatchedMesh && !object.morphTexture &&
    (geometry.userData.spans || object.onBeforeRender === Object3D.prototype.onBeforeRender &&
      object.onAfterRender === Object3D.prototype.onAfterRender) && !material.uniformsGroups &&
    !geometry.isInstancedBufferGeometry && !geometry.morphAttributes.position && !geometry.morphAttributes.normal &&
    !geometry.morphAttributes.color && !geometry.attributes.tangent && !material.transparent && !material.wireframe &&
    (material.isMeshStandardMaterial || material.isMeshDepthMaterial || material.isMeshBasicMaterial) &&
    !material.clippingPlanes && material.onBeforeRender === Material.prototype.onBeforeRender;
}

// drawElements와 info.update는 매번 현재 함수를 쓴다. 지도 구간 선택과 긴 패스 나누기가 이 두 곳을 거친다.
function submit(gl, info, slot, object, geometry, group) {
  const { drawRange, index } = geometry;
  let first = Math.max(drawRange.start, 0), end = Math.min(drawRange.start + drawRange.count, index?.count ?? geometry.attributes.position.count);
  if (group) {
    first = Math.max(first, group.start);
    end = Math.min(end, group.start + group.count);
  }
  const n = end - first, many = object.isInstancedMesh, copies = many ? object.count : 1;
  if (n < 0 || n === Infinity || copies === 0) return;
  if (index) {
    const { bytes } = slot, type = bytes === 2 ? gl.UNSIGNED_SHORT : bytes === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE;
    if (many) gl.drawElementsInstanced(gl.TRIANGLES, n, type, first * bytes, copies);
    else gl.drawElements(gl.TRIANGLES, n, type, first * bytes);
  } else if (many) gl.drawArraysInstanced(gl.TRIANGLES, first, n, copies);
  else gl.drawArrays(gl.TRIANGLES, first, n);
  info.update(n, gl.TRIANGLES, copies);
}

/** 같은 장면·카메라에서 같은 재질을 연달아 쓸 때만 앞선 물체의 준비를 재사용한다.
 * 첫 물체와 변경된 물체는 WebGLRenderer가 직접 처리한다. 모델 행렬은 원본의 유니폼 캐시도 함께 갱신한다. */
export function repeatDraw(renderer, camera, drawing, limit = 2048) {
  const gl = renderer.getContext(), { info, properties, render, renderBufferDirect } = renderer;
  if (!gl?.bindVertexArray || !gl.deleteVertexArray || !properties?.get || !renderBufferDirect) return;
  const bind = gl.bindVertexArray, discard = gl.deleteVertexArray;
  const ownBind = Object.hasOwn(gl, 'bindVertexArray'), ownDiscard = Object.hasOwn(gl, 'deleteVertexArray');
  const cache = links(limit), stats = { main: 0, shadow: 0, regular: 0 };
  let enabled = true, active = false, expected, current, previous, first, shape, program, values, version, flipped, receives, pass, eye;
  function reset() {
    previous = first = shape = program = values = null;
    if (current !== expected) { bind.call(gl, expected); current = expected; }
  }
  function mark(vao) {
    expected = current = vao;
    return bind.call(gl, vao);
  }
  function release(vao) {
    cache.removeLink(vao);
    if (vao === current) current = null;
    if (vao === expected) expected = null;
    return discard.call(gl, vao);
  }
  function paint(scene, view) {
    const parent = active;
    reset();
    active = enabled && drawing.drawing && (view === camera || scene.overrideMaterial?.isMeshDepthMaterial === true);
    if (active && view === camera) stats.regular = stats.main = stats.shadow = 0;
    try { return render.call(renderer, scene, view); }
    finally { reset(); active = parent; }
  }
  function send(view, scene, geometry, material, object, group) {
    if (!active) {
      renderBufferDirect.call(renderer, view, scene, geometry, material, object, group);
      // 포신 카메라도 같은 도형의 속성을 다시 물릴 수 있다.
      if (enabled && expected) cache.check(expected, object, geometry);
      return;
    }
    const repeat = previous === material && eye === view && pass === scene && version === material.version &&
      receives === object.receiveShadow && first.isInstancedMesh === object.isInstancedMesh &&
      Boolean(first.instanceColor) === Boolean(object.instanceColor) && (!material.vertexColors ||
      (shape.attributes.color?.itemSize === 4) === (geometry.attributes.color?.itemSize === 4)) && ordinary(object, geometry, material);
    // 한 번만 나오는 재질은 프로그램과 속성 목록을 다시 읽지 않는다.
    if (repeat && !program && ordinary(first, shape, material)) {
      const props = properties.get(material);
      if (props.__version === version) {
        program = props.currentProgram;
        values = program?.getUniforms?.().map;
        flipped = first.matrixWorld.determinantAffine() < 0;
      }
    }
    if (repeat && values && flipped === (object.matrixWorld.determinantAffine() < 0)) {
      const slot = cache.get(object, geometry, material.isMeshDepthMaterial);
      if (valid(slot, object, geometry, program)) {
        values.modelViewMatrix?.setValue(gl, object.modelViewMatrix);
        values.normalMatrix?.setValue(gl, object.normalMatrix);
        values.modelMatrix?.setValue(gl, object.matrixWorld);
        if (current !== slot.vao) { bind.call(gl, slot.vao); current = slot.vao; }
        if (view === camera) stats.main++;
        else stats.shadow++;
        submit(gl, info, slot, object, geometry, group);
        return;
      }
    }
    reset();
    const before = info.render.calls;
    renderBufferDirect.call(renderer, view, scene, geometry, material, object, group);
    stats.regular++;
    if (!expected) return;
    if (!scene || info.render.calls === before) {
      cache.check(expected, object, geometry);
      return;
    }
    if (repeat || cache.has(expected)) {
      const next = properties.get(material).currentProgram;
      if (next?.getAttributes) cache.remember(expected, geometry, object, next, material.isMeshDepthMaterial);
    }
    previous = material;
    first = object;
    shape = geometry;
    version = material.version;
    eye = view; pass = scene;
    receives = object.receiveShadow;
  }

  const work = {
    stats,
    get enabled() { return enabled; },
    set enabled(on) {
      if (enabled && !on) { reset(); cache.dispose(); }
      enabled = Boolean(on);
    },
    dispose() {
      enabled = false;
      reset();
      if (renderer.render === paint) renderer.render = render;
      if (renderer.renderBufferDirect === send) renderer.renderBufferDirect = renderBufferDirect;
      if (gl.bindVertexArray === mark) {
        if (ownBind) gl.bindVertexArray = bind;
        else delete gl.bindVertexArray;
      }
      if (gl.deleteVertexArray === release) {
        if (ownDiscard) gl.deleteVertexArray = discard;
        else delete gl.deleteVertexArray;
      }
      cache.dispose();
    },
  };
  gl.bindVertexArray = mark;
  gl.deleteVertexArray = release;
  renderer.render = paint;
  renderer.renderBufferDirect = send;
  return work;
}
