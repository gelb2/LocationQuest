// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 기종과 거리 단계마다 그릴 삼각형. 보이지 않는 면을 빼고 이웃 정점을 모은 목록을 미리 구워(tools/unit-factory/slim) 두고, 로딩에서 지은 부품에 입힌다.
import { BufferAttribute, BufferGeometry } from 'three';
import { zonesOf } from './skin.js';
import { facesOf, normalsOf, stretched, unpack } from '../../../../game-map/src/render/slim-list.js';

/** 줄이는 부품의 차례. 새기기만 하는 부품은 빼고, 궤도 띠는 맨 뒤에 둔다. */
export const piecesOf = yard => [...yard.parts.filter(part => !part.ink).map(part => ({ part, geo: part.geo })), ...(yard.bands ?? []).map(band => ({ geo: band.index ? band.toNonIndexed() : band }))];

/** 지은 모형에 구운 목록을 입힌다. 구울 때와 삼각형의 수가 다르면 지은 그대로 쓴다. */
export function slimYard(yard, sheet, text) {
  if (!text) return yard;
  const pieces = piecesOf(yard), starts = [0]; for (const { geo } of pieces) starts.push(starts.at(-1) + geo.attributes.position.count / 3);
  const baked = unpack(text), { spots, tris } = baked;
  if (baked.base !== starts.at(-1)) return yard;
  const normals = normalsOf(baked, facesOf(pieces, starts, baked)), parts = [], bands = [];
  for (let i = 0, k = 0; i < tris.length; k++) {
    const { part, geo } = pieces[k], head = i, from = []; for (; i < tris.length && tris[i] < starts[k + 1]; i += 4) from.push(tris[i] - starts[k]);
    if (!from.length) continue;
    const position = new Float32Array(from.length * 9), made = new BufferGeometry();
    for (let t = 0; t < from.length; t++) for (let c = 0; c < 3; c++) position.set(spots.subarray(tris[head + t * 4 + 1 + c] * 3, tris[head + t * 4 + 1 + c] * 3 + 3), t * 9 + c * 3);
    made.setAttribute('position', new BufferAttribute(position, 3)); made.setAttribute('normal', new BufferAttribute(normals.slice(head / 4 * 9, i / 4 * 9), 3));
    if (part) { const zones = sheet && zonesOf(part, sheet); parts.push({ ...part, geo: made, views: zones && from.map(t => zones[t]) }); }
    else { made.setAttribute('uv', new BufferAttribute(stretched(geo, from, position), 2)); bands.push(made); }
  }
  return { ...yard, parts, bands: yard.bands && bands };
}
