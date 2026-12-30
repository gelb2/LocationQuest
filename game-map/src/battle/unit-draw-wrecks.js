// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 잔해의 중간과 먼 모형을 기종과 단계를 가리지 않고 한 번에 그린다. 모든 기종의 도형을 버퍼 하나에 잇고, 명령 하나에 기체마다 제 구간을 담는다(WEBGL_multi_draw).
// 몇 번째 구간인지(gl_DrawID)로 자세 표의 줄을 찾는다. 이 확장이 없으면 three.js 가 구간마다 따로 그린다.
import * as T from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { unitLayer } from '../shared/unit-layers.js';
import { dropVertices } from '../webgl-resources.js';

/** 이은 도형 하나를 옮겨 적는다. 올린 정점은 버리므로 올리기 전에 부른다. 자리는 풀에서 빌리고 `join` 이 돌려준다. */
export function rawOf({ attributes, index }) {
  const copy = array => { const own = mapBuffers.array(array.constructor, array.length); own.set(array); return own; };
  return { index: copy(index.array), attributes: Object.entries(attributes).map(([name, attr]) => ({ name, array: copy(attr.array), itemSize: attr.itemSize, normalized: attr.normalized, half: Boolean(attr.isFloat16BufferAttribute) })) };
}

/** `most` 는 한 장에 그리는 구간의 한도(단계를 바꾸는 잔해는 둘), `paint(잔해의 재질 쌍, 줄 번호의 표, 단계를 바꾸는 동안인지)` 는 재질, `stand` 는 무리에 세우는 함수(unit-draw-list.js), `own` 은 전투를 닫을 때 놓을 것을 받아 적는다. */
export function wreckHeap({ most, paint, stand, own, anchor, pieceView }) {
  const shapes = [], sets = new Map(), all = [];
  let ready = false;
  /** 재질의 쌍 하나를 그리는 [평소, 단계를 바꾸는 동안] 메시. */
  const setOf = (charred, geometry) => [0, 1].map(fade => {
    const rows = own(new T.DataTexture(new Float32Array(most * 2), most, 1, T.RGFormat, T.FloatType)), mesh = new T.Mesh(geometry, paint(charred, rows, fade));
    rows.needsUpdate = true;
    // three.js 는 BatchedMesh 로 적힌 메시를 구간의 목록으로 그린다. 자리와 색은 자세 표에서 읽으므로 제 표는 비워 둔다.
    Object.assign(mesh, { isBatchedMesh: true, _matricesTexture: null, _indirectTexture: null, _colorsTexture: null, _multiDrawStarts: new Int32Array(most), _multiDrawCounts: new Int32Array(most), _multiDrawCount: 0, boundingSphere: new T.Sphere(), receiveShadow: true });
    mesh.name = 'Wrecks together' + (fade ? ' fade' : '');
    stand(mesh, mesh.name, unitLayer);
    const each = { mesh, rows, box: new T.Box3() };
    all.push(each);
    return each;
  });
  return {
    /** 묶어 그릴 수 있는지. 모든 기종을 담고 나서 켜진다. 그 전에는 기종마다 따로 그린다. */
    get ready() { return ready; },
    /** 기종의 단계 하나를 담고 번호를 준다. 로딩에서만 부른다. */
    hold(raw, charred, plainWreck) {
      const kindOf = ({ attributes }) => attributes.map(({ name, array, itemSize }) => name + array.constructor.name + itemSize).join();
      // 다 이은 뒤에 왔거나 정점의 꼴이 다르면 한 버퍼에 담을 수 없다. 그 기종은 따로 그린다.
      return raw && !ready && (!shapes.length || kindOf(raw) === kindOf(shapes[0].raw)) ? shapes.push({ raw, charred, spans: plainWreck ? raw.spans : undefined, start: 0, count: raw.index.length, set: undefined }) - 1 : -1;
    },
    /** 담은 것을 버퍼 하나에 잇고, 로딩에서 셰이더와 버퍼를 올릴 때 그릴 것을 준다. */
    join() {
      if (ready || !shapes.length) return [];
      const [{ raw: { attributes: first } }] = shapes, geometry = own(new T.InstancedBufferGeometry()), size = shapes.reduce((sum, { raw: { attributes: [{ array, itemSize }] } }) => sum + array.length / itemSize, 0);
      for (const { name, array, itemSize, normalized, half } of first) {
        const attribute = new T.BufferAttribute(mapBuffers.array(half ? Uint16Array : array.constructor, size * itemSize), itemSize, normalized);
        if (half) attribute.isFloat16BufferAttribute = true;
        geometry.setAttribute(name, attribute);
      }
      const order = mapBuffers.array(Uint32Array, shapes.reduce((sum, { count }) => sum + count, 0));
      let at = 0, to = 0;
      for (const shape of shapes) {
        const { raw: { attributes, index }, charred } = shape;
        for (const { name, array, itemSize } of attributes) geometry.attributes[name].array.set(array, at * itemSize);
        for (let i = 0; i < index.length; i++) order[to + i] = index[i] + at;
        shape.start = to * 4; to += index.length;
        at += attributes[0].array.length / attributes[0].itemSize;
        // 그을린 장갑이 같은 기종은 한 명령을 나눠 쓴다.
        if (!sets.has(charred[1])) sets.set(charred[1], setOf(charred, geometry));
        shape.set = sets.get(charred[1]); shape.raw = undefined;
        for (const array of [index, ...attributes.map(({ array }) => array)]) mapBuffers.recycle(array);
      }
      geometry.setIndex(new T.BufferAttribute(order, 1)); geometry.instanceCount = 1; geometry.boundingSphere = new T.Sphere();
      dropVertices(geometry);
      ready = true;
      for (const { mesh } of all) { mesh._multiDrawCount = 1; mesh._multiDrawCounts[0] = 3; }
      return all.map(({ mesh }) => ({ object: mesh, geometry, material: mesh.material, start: 0 }));
    },
    begin() { for (let i = 0; i < all.length; i++) { all[i].mesh._multiDrawCount = 0; all[i].box.makeEmpty(); } },
    /** `shape` 는 `hold` 가 준 번호, `fade` 는 단계를 바꾸는 동안이면 1이다. `row`, `way`, `bounds` 는 unit-draw-list.js 와 같다. */
    enter(shape, fade, row, way, bounds) {
      const { start, count, set, spans } = shapes[shape], { mesh, rows, box: { min, max } } = set[fade], at = mesh._multiDrawCount++, { data } = rows.image;
      mesh._multiDrawStarts[at] = start; mesh._multiDrawCounts[at] = count;
      if (spans) pieceView.trim(spans, row, mesh, at);
      min.x = Math.min(min.x, bounds[0]); min.y = Math.min(min.y, bounds[1]); min.z = Math.min(min.z, bounds[2]);
      max.x = Math.max(max.x, bounds[3]); max.y = Math.max(max.y, bounds[4]); max.z = Math.max(max.z, bounds[5]);
      if (data[at * 2] === row && data[at * 2 + 1] === way) return;
      data[at * 2] = row; data[at * 2 + 1] = way;
      rows.needsUpdate = true;
    },
    end() {
      for (let i = 0; i < all.length; i++) {
        const { mesh, box } = all[i];
        // 뒤에 다른 행이 없는 빈 구간은 버려도 자세 표의 줄 번호가 바뀌지 않는다.
        while (mesh._multiDrawCount && !mesh._multiDrawCounts[mesh._multiDrawCount - 1]) mesh._multiDrawCount--;
        mesh.visible = mesh._multiDrawCount > 0;
        if (mesh.visible) box.getBoundingSphere(mesh.boundingSphere).center.sub(anchor);
      }
    },
  };
}
