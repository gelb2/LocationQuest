// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 페이지 안에서 돈다. 한 장에 GPU로 보낸 드로우콜과 삼각형을 재질의 종류별로 센다. 화면은 바꾸지 않는다.
export function countInPage() {
  const gl = WebGL2RenderingContext.prototype, triangles = 4, count = window.__drawn = { on: false, kinds: {}, kind: '' };
  const add = (mode, points, copies = 1) => {
    if (!count.on) return;
    const row = count.kinds[count.kind] ??= { triangles: 0, calls: 0 };
    row.calls++;
    if (mode === triangles) row.triangles += points / 3 * copies;
  };
  const watch = (target, name, told) => { const real = target[name]; target[name] = function (...given) { told(...given); return real.apply(this, given); }; };
  watch(gl, 'drawElements', (mode, points) => add(mode, points));
  watch(gl, 'drawArrays', (mode, _, points) => add(mode, points));
  watch(gl, 'drawElementsInstanced', (mode, points, _type, _from, copies) => add(mode, points, copies));
  watch(gl, 'drawArraysInstanced', (mode, _, points, copies) => add(mode, points, copies));
  const plain = gl.getExtension, seen = new WeakSet();
  gl.getExtension = function (name) {
    const found = plain.call(this, name);
    if (found && name === 'WEBGL_multi_draw' && !seen.has(found)) {
      seen.add(found);
      watch(found, 'multiDrawElementsWEBGL', (mode, counts, at, _type, _offsets, _from, parts) => { let points = 0; for (let i = 0; i < parts; i++) points += counts[at + i]; add(mode, points); });
    }
    return found;
  };
  /** 드로우콜마다 어느 물체의 것인지 적게 한다. */
  window.__nameDrawn = renderer => {
    const real = renderer.renderBufferDirect;
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      let named = object;
      while (named && !named.name) named = named.parent;
      count.kind = `${camera.isOrthographicCamera ? '그림자 ' : ''}${(named?.name ?? object.type).replace(/[-_]?\d+(_-?\d+)?/g, '#')} · ${material.name || material.type}`;
      real.call(this, camera, scene, geometry, material, object, group);
      count.kind = '';
    };
  };
  /** 이어진 `frames` 장의 한 장 평균. 그림자는 몇 장에 한 번 그린다. */
  window.__countDrawn = frames => new Promise(done => {
    let left = frames;
    count.kinds = {};
    count.on = true;
    const step = () => {
      if (left--) return requestAnimationFrame(step);
      count.on = false;
      for (const row of Object.values(count.kinds)) { row.triangles /= frames; row.calls /= frames; }
      done(count.kinds);
    };
    requestAnimationFrame(step);
  });
}
