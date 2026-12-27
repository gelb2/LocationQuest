// 정본: [숨긴 풀](../../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
// 전투의 본 화면에서 같은 재질의 벽·단면을 이어 그린다. 그림자, 포신 화면, 충돌 판정은 각각 원본을 쓴다.
import { Frustum, Matrix4 } from 'three';
import { unitLayer } from '../shared/unit-layers.js';

import { poses, rows } from './far-pose.js';

const frustum = new Frustum(), view = new Matrix4();

function prepare({ mesh, source, kind }) {
  const { material, geometry } = mesh, { attributes } = geometry;
  const transforms = poses();
  transforms.paint(material, source);
  mesh.name = 'Battle pieces';
  mesh.layers.set(unitLayer);
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const names = Object.keys(attributes).filter(name => name !== 'pieceNumber');
  const uploads = Object.values(attributes).map(attribute => ({ attribute, range: { start: 0, count: 0 } }));
  return {
    mesh, kind, transforms, attributes, names, uploads,
    last: new Array(rows), positions: new Float64Array(rows), owners: new Float64Array(rows), counts: new Uint32Array(rows),
    limit: attributes.position.count, first: Infinity, count: 0, used: 0,
  };
}

function write(page, object, camera) {
  const { geometry } = object, from = geometry.attributes, length = geometry.drawRange.count;
  const { attributes, last, counts, owners, positions, names, used: start } = page;
  const index = page.count++;
  page.transforms.write(index, object, camera);
  page.used += length;
  if (page.first === Infinity && last[index] === geometry && counts[index] === length &&
    positions[index] === from.position.version && owners[index] === from.coverOwner.version) return;
  page.first = Math.min(start, page.first);
  last[index] = geometry;
  counts[index] = length;
  positions[index] = from.position.version;
  owners[index] = from.coverOwner.version;
  attributes.pieceNumber.array.fill(index, start, start + length);
  // 바뀐 칸부터 뒤를 다시 쓴다. 원본의 빈 꼬리는 다음 칸이 덮는다. 마지막에 자리가 모자라면 그릴 만큼만 옮긴다.
  for (let i = 0; i < names.length; i++) {
    const name = names[i], data = from[name].array, { array, itemSize } = attributes[name], at = start * itemSize;
    if (at + data.length <= array.length) array.set(data, at);
    else for (let k = 0; k < length * itemSize; k++) array[at + k] = data[k];
  }
}

function finish(page) {
  const { mesh, count, used, uploads, first } = page;
  if (count < rows) page.last[count] = undefined;
  mesh.geometry.setDrawRange(0, used);
  if (first === Infinity) return;
  for (let i = 0; i < uploads.length; i++) {
    const { attribute, range } = uploads[i];
    range.start = first * attribute.itemSize;
    range.count = (used - first) * attribute.itemSize;
    attribute.clearUpdateRanges();
    attribute.updateRanges.push(range);
    attribute.needsUpdate = true;
  }
}

/** 준비한 칸을 넘기거나 조건이 다르면 원래 메시가 그대로 남는다. */
export function farDraws(camera, prepared, instances, units) {
  const pages = prepared.map(prepare), byMaterial = new Map(), picture = [];
  for (let i = 0; i < prepared.length; i++) {
    const { source } = prepared[i];
    if (!byMaterial.has(source)) byMaterial.set(source, []);
    byMaterial.get(source).push(pages[i]);
  }
  return function project(flat) {
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      page.count = page.used = 0;
      page.first = Infinity;
    }
    let end = 0;
    for (let i = 0; i < flat.length; i++) {
      const object = flat[i], geometry = object.geometry;
      if (object.userData.charred && units?.take(object, camera, frustum)) continue;
      if (object.name === 'Battle batch' && instances?.take(object, picture, end, frustum)) continue;
      const choices = geometry?.userData.cutSlot && byMaterial.get(object.material);
      if (choices && object.receiveShadow && !object.renderOrder && !object.children.length && object.layers.test(camera.layers) &&
        !geometry.index && !geometry.drawRange.start && geometry.drawRange.count > 0 && object.material.visible) {
        if (object.frustumCulled && !frustum.intersectsObject(object)) continue;
        let page;
        for (let k = 0; k < choices.length; k++) {
          const next = choices[k];
          if (next.kind === geometry.userData.kind && next.count < rows && next.used + geometry.drawRange.count <= next.limit) { page = next; break; }
        }
        if (page) {
          if (!page.count) picture[end++] = page.mesh;
          write(page, object, camera);
          continue;
        }
      }
      picture[end++] = object;
    }
    instances?.finish();
    if (units) end = units.finish(picture, end, camera);
    for (let i = 0; i < pages.length; i++) if (pages[i].count) finish(pages[i]);
    picture.length = end;
    return picture;
  };
}
