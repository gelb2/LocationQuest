// 정본: [숨긴 풀](../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';

async function trial(limit) {
  const { repeatDraw } = await import('./battle/repeat-draw.js');
  const camera = new T.PerspectiveCamera(), sun = new T.OrthographicCamera(), scene = new T.Scene();
  const drawing = { drawing: true }, mat = new T.MeshStandardMaterial(), depth = new T.MeshDepthMaterial();
  const records = [], uploads = [], entries = new WeakMap(), known = new WeakMap(), normal = [];
  const props = new WeakMap();
  let bound, cached, next = 0, model;
  function uniforms() {
    const map = {};
    for (const key of ['modelViewMatrix', 'normalMatrix', 'modelMatrix']) map[key] = {
      setValue(gl, value) { uploads.push([key, ...value.elements]); if (key === 'modelMatrix') model = value.elements[12]; },
    };
    return { map };
  }
  const properties = { get(material) {
    if (!props.has(material)) {
      const u = uniforms(), a = { position: { location: 0 }, normal: { location: 1 }, color: { location: 2 }, uv: { location: 3 }, instanceMatrix: { location: 4 }, instanceColor: { location: 8 } };
      props.set(material, { currentProgram: { id: ++next, getUniforms: () => u, getAttributes: () => a } });
    }
    return props.get(material);
  } };
  const gl = {
    TRIANGLES: 4, UNSIGNED_BYTE: 5121, UNSIGNED_SHORT: 5123, UNSIGNED_INT: 5125,
    bindVertexArray(v) { if (v?.dead) throw Error('버린 연결 사용'); bound = v; },
    deleteVertexArray(v) { if (bound === v) bound = null; v.dead = true; },
    drawArrays(...args) { records.push(['arrays', bound.code, model, ...args]); },
    drawElements(...args) { records.push(['elements', bound.code, model, ...args]); },
    drawArraysInstanced(...args) { records.push(['many', bound.code, model, ...args]); },
    drawElementsInstanced(...args) { records.push(['indexed many', bound.code, model, ...args]); },
  };
  const info = { render: { calls: 0, triangles: 0 }, update(n, mode, copies) {
    info.render.calls++; info.render.triangles += n / 3 * copies;
  } };
  const renderer = {
    properties, info, getContext: () => gl,
    render(s, c) {
      for (const object of s.entries) {
        if (typeof object === 'function') { object(); continue; }
        object.updateMatrixWorld();
        object.modelViewMatrix.multiplyMatrices(c.matrixWorldInverse, object.matrixWorld);
        object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
        this.renderBufferDirect(c, s, object.geometry, s.overrideMaterial ?? object.material, object, object.group ?? null);
      }
    },
    renderBufferDirect(c, s, g, m, o, group) {
      normal.push(o);
      if (o.suppressed) return;
      const p = properties.get(m), key = o.isInstancedMesh ? o : g, { index } = g;
      const variant = [m.id, o.isInstancedMesh ? 1 : 0, !!o.instanceColor, g.attributes.color?.itemSize].join();
      if (!entries.has(key)) entries.set(key, new Map());
      const list = entries.get(key);
      if (!list.get(variant) || list.get(variant).dead) list.set(variant, { code: ++next });
      const vao = list.get(variant);
      known.set(o, vao);
      if (cached !== vao) { gl.bindVertexArray(vao); cached = vao; }
      p.__version = m.version; p.receiveShadow = o.receiveShadow;
      for (const [name, uniform] of Object.entries(p.currentProgram.getUniforms().map)) uniform.setValue(gl, o[name === 'modelMatrix' ? 'matrixWorld' : name]);
      const { start: at, count } = g.drawRange;
      const begin = Math.max(0, at, group?.start ?? 0);
      const stop = Math.min(at + count, group ? group.start + group.count : Infinity, index?.count ?? g.attributes.position.count);
      const n = stop - begin;
      if (n < 0 || n === Infinity) return;
      const many = o.isInstancedMesh, copies = many ? o.count : 1;
      if (!copies) return;
      if (!index) {
        if (many) gl.drawArraysInstanced(4, begin, n, copies);
        else gl.drawArrays(4, begin, n);
      } else {
        const width = index.array?.BYTES_PER_ELEMENT ?? g.userData.spans?.indexBytes;
        const type = width === 1 ? 5121 : width === 2 ? 5123 : 5125;
        if (many) gl.drawElementsInstanced(4, n, type, begin * width, copies);
        else gl.drawElements(4, n, type, begin * width);
      }
      info.update(n, 4, copies);
    },
  };
  const old = [renderer.render, renderer.renderBufferDirect, gl.bindVertexArray, gl.deleteVertexArray];
  const work = repeatDraw(renderer, camera, drawing, limit);
  const make = (x, g = new T.BoxGeometry(), m = mat, count = 0) => {
    const o = count ? new T.InstancedMesh(g, m, count) : new T.Mesh(g, m);
    o.position.set(x, 1, 0); o.rotation.set(.04, x / 100, 0);
    return o;
  };
  function run(objects, c = camera, override = null) {
    records.length = normal.length = uploads.length = info.render.calls = info.render.triangles = 0;
    scene.entries = objects; scene.overrideMaterial = override;
    renderer.render(scene, c);
    assert.equal(cached, bound);
    return { records: records.slice(), uploads: uploads.slice(), normal: normal.slice(), ...info.render };
  }
  return { old, mat, renderer, gl, drawing, depth, camera, sun, scene, work, make, run, known, properties, current: () => [cached, bound] };
}

function equal(a, b) {
  assert.deepEqual(b.records, a.records);
  assert.deepEqual(b.uploads, a.uploads);
  assert.equal(b.calls, a.calls);
  assert.equal(b.triangles, a.triangles);
}

test('같은 재질의 연속 제출은 첫 물체에서만 준비하고, 세 행렬은 바뀐 값을 올린다', async () => {
  const { make, run, work } = await trial(), objects = [make(1), make(2), make(3)];
  work.enabled = false;
  const base = run(objects);
  work.enabled = true;
  run(objects);
  const optimized = run(objects);
  equal(base, optimized);
  assert.deepEqual(optimized.normal, [objects[0]]);
  objects[2].position.x = 87;
  const moved = run(objects);
  assert.equal(moved.records[2][2], 87);
  assert.equal(moved.normal.length, 1);
  work.enabled = false;
  equal(run(objects), moved);
});

test('명시한 구간과 색인의 바이트, 여러 사본 수, 빈 구간을 그대로 보낸다', async () => {
  const { make, run, work } = await trial();
  const plain = make(0, new T.BoxGeometry().toNonIndexed()), one = make(1), two = make(2), four = make(3);
  one.geometry.setIndex(new T.BufferAttribute(Uint8Array.from(one.geometry.index.array), 1));
  four.geometry.setIndex(new T.BufferAttribute(Uint32Array.from(four.geometry.index.array), 1));
  const set = [make(5), plain, one, two, four];
  for (const o of set) { o.geometry.setDrawRange(3, 20); o.group = { start: 6, count: 12 }; }
  const first = run(set), second = run(set);
  equal(first, second);
  assert.equal(second.normal.length, 1);
  assert.deepEqual(second.records.slice(2).map(t => t.at(-1)), [6, 12, 24]);
  set[3].group.start = 50;
  assert.equal(run(set).calls, 4);
  const same = new T.BoxGeometry(), many = [make(4, same, undefined, 3), make(5, same, undefined, 4), make(6, new T.BoxGeometry().toNonIndexed(), undefined, 2)];
  run(many);
  many[1].count = 2;
  const after = run(many);
  assert.equal(after.normal.length, 1);
  assert.equal(after.triangles, 84);
  assert.notEqual(after.records[0][1], after.records[1][1]);
  many[1].count = 0;
  assert.equal(run(many).calls, 2);
  work.enabled = false;
  equal(first, run([...set.slice(0,3), Object.assign(two, { group: { start: 6, count: 12 } }), four]));
});

test('셰이더·속성·색인·면 방향·얼룩과 그림자 수신이 달라지면 원래 준비 절차를 거친다', async () => {
  const { mat, make, run, gl, known, properties } = await trial(), a = make(1), b = make(2), set = [a, b];
  run(set);
  assert.equal(run(set).normal.length, 1);
  const recheck = () => { assert.equal(run(set).normal.length, 2); };
  b.geometry.setAttribute('normal', b.geometry.attributes.normal.clone());
  recheck();
  b.geometry.index.needsUpdate = true;
  recheck();
  b.geometry.index = b.geometry.index.clone();
  recheck();
  b.scale.x = -1;
  recheck();
  b.scale.x = 1;
  b.receiveShadow = true;
  recheck();
  b.receiveShadow = false;
  mat.needsUpdate = true;
  assert.equal(run([a, () => { mat.needsUpdate = true; }, b]).normal.length, 2);
  const p = properties.get(mat);
  p.currentProgram = { ...p.currentProgram, id: 1024 };
  recheck();
  gl.deleteVertexArray(known.get(b));
  recheck();
  b.material = new T.MeshStandardMaterial();
  recheck();
  b.material = mat;
  mat.vertexColors = true;
  b.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(4 * 24), 4));
  recheck();
});

test('정점 연결을 원위치로 돌리고 그림자·중첩 그림과 던져진 예외가 섞여도 상태가 새지 않는다', async () => {
  const { make, run, gl, renderer, sun, current, depth, known } = await trial(), a = make(1), b = make(2), c = make(3);
  const nested = () => renderer.render({ entries: [c], overrideMaterial: depth }, sun);
  const list = [a,b,nested,a,b,c];
  const first = run(list), second = run(list);
  equal(first, second);
  assert.deepEqual(second.normal, [a,c,a]);
  const original = gl.drawElements;
  gl.drawElements = function(...args) { if (current()[1] === known.get(b)) throw Error('시험 중단'); return original.apply(this,args); };
  assert.throws(() => run([a,b]), /시험 중단/);
  assert.equal(current()[0], current()[1]);
  gl.drawElements = original;
  equal(first,run(list));
  const shade = run([a,b,c],sun,depth);
  const quick = run([a,b,c],sun,depth);
  equal(shade,quick);
  assert.equal(quick.normal.length, 1);
});

test('꺼 둔 전투, 보조 카메라, 투명·특수 재질과 새 객체는 원래 경로를 거친다', async () => {
  const { make, run, sun, drawing, mat } = await trial(), set = [make(0), make(1)];
  run(set);
  assert.equal(run(set).normal.length, 1);
  drawing.drawing = false;
  assert.equal(run(set).normal.length, 2);
  drawing.drawing = true;
  assert.equal(run(set,sun).normal.length, 2);
  for (const key of ['transparent','wireframe']) {
    mat[key] = true;
    assert.equal(run(set).normal.length, 2);
    mat[key] = false;
  }
  set[1].isBatchedMesh = true;
  assert.equal(run(set).normal.length, 2);
  set[1].isBatchedMesh = false;
  set[1].geometry = new T.BoxGeometry();
  assert.equal(run(set).normal.length, 2);
});

test('정점 연결을 교체하고 돌려쓰며 전투가 닫히면 원래 함수를 복원한다', async () => {
  const { make, run, renderer, gl, old, known, work } = await trial(3);
  const objects = Array.from({ length: 27 }, (_, i) => make(i));
  for (let i = 0; i < 6; i++) {
    const check = run(objects);
    assert.equal(check.records.length, objects.length);
    assert.equal(new Set(check.records.map(r => r[1])).size, objects.length);
    gl.deleteVertexArray(known.get(objects.at(-1)));
  }
  const few = objects.slice(-3);
  run(few);
  assert.equal(run(few).normal.length, 1);
  work.dispose();
  assert.deepEqual([renderer.render, renderer.renderBufferDirect, gl.bindVertexArray, gl.deleteVertexArray],old);
  assert.equal(run(few).normal.length, 3);
});

test('물체가 그리기 직전에 재질 상태를 고치는 경우는 정점 연결만 보고 건너뛰지 않는다', async () => {
  const { make, run } = await trial(), a = make(1), b = make(2);
  run([a,b]);
  assert.equal(run([a,b]).normal.length, 1);
  b.onBeforeRender = function() { this.material.depthWrite = false; };
  assert.equal(run([a,b]).normal.length, 2);
});

test('첫 물체라도 속성을 다시 붙였으면 그 뒤 원래 속성으로 돌아올 때 새로 연결한다', async () => {
  const { make, run } = await trial(), a = make(1), b = make(2);
  const normal = b.geometry.attributes.normal;
  run([a,b]); run([a,b]);
  b.geometry.setAttribute('normal', normal.clone());
  run([b]);
  b.geometry.setAttribute('normal', normal);
  assert.equal(run([a,b]).normal.length, 2);
});

test('다른 재질이 끼거나 같은 재질을 쓴 첫 물체를 제출하지 않았으면 해당 준비에 기대지 않는다', async () => {
  const { make, run } = await trial(), a = make(1), b = make(2), other = make(3, new T.BoxGeometry(), new T.MeshBasicMaterial());
  run([a,b]);
  assert.equal(run([a,other,b]).normal.length, 3);
  a.suppressed = true;
  const turn = run([a,b]);
  assert.deepEqual(turn.normal, [a,b]);
  assert.equal(turn.calls, 1);
});

test('보조 카메라에서 정점 연결을 다시 붙인 뒤 원래 속성으로 돌아오면 새로 확인한다', async () => {
  const { make, run, sun } = await trial(), a = make(1), b = make(2);
  run([a,b]);
  assert.equal(run([a,b]).normal.length, 1);
  const normal = b.geometry.attributes.normal;
  b.geometry.setAttribute('normal', normal.clone());
  run([b], sun);
  b.geometry.setAttribute('normal', normal);
  assert.equal(run([a,b]).normal.length, 2);
  assert.equal(run([a,b]).normal.length, 1);
});

test('유니폼 버퍼와 그린 뒤 상태를 고치는 물체가 끼면 해당 묶음을 직접 보낸다', async () => {
  const { make, run, mat } = await trial(), a = make(1), b = make(2);
  run([a,b]);
  assert.equal(run([a,b]).normal.length, 1);
  mat.uniformsGroups = [{}];
  assert.equal(run([a,b]).normal.length, 2);
  mat.uniformsGroups = undefined;
  a.onAfterRender = function () { this.material.depthWrite = false; };
  assert.equal(run([a,b]).normal.length, 2);
});
