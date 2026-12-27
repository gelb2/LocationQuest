// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 한 기종의 부품을 거리 단계마다 한 도형으로 잇는다. 부품의 도형은 같은 버퍼에서 제 구간만 그리므로 정점을 두 벌 두지 않는다.
import * as T from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { dropVertices } from '../webgl-resources.js';

/** 한 기의 움직이는 무리는 이 수를 넘지 않는다. 자세 표의 너비가 여기에서 정해진다. */
export const mostBones = 6;
/** 정점의 `receives` 한 바이트: 그림자를 받는지(1), 잔해에서 어두운 강철인지(2), 잔해에서 그림자를 받지 않는지(4), 나머지는 무리의 번호다. */
export const marks = { dark: 2, sunless: 4, bone: 8 };

/** `parts` 를 차례대로 잇는다. 부품마다 { geometry, bone, dark, sunless } 이고, 이은 뒤의 구간을 `start` 와 `count` 에 적는다. */
export function* joinParts(parts, lifetime) {
  let vertices = 0, indices = 0;
  for (const { geometry } of parts) { vertices += geometry.attributes.position.count; indices += geometry.index.count; }
  const { receives, ...plain } = parts[0].geometry.attributes, joined = new T.BufferGeometry();
  const room = (Type, count) => lifetime ? mapBuffers.array(Type, count) : new Type(count);
  for (const [name, { array, itemSize }] of Object.entries(plain)) joined.setAttribute(name, new T.BufferAttribute(room(array.constructor, vertices * itemSize), itemSize));
  const notes = room(Uint8Array, vertices), order = room(vertices > 65535 ? Uint32Array : Uint16Array, indices);
  joined.setAttribute('receives', new T.BufferAttribute(notes, 1));
  joined.setIndex(new T.BufferAttribute(order, 1));
  let at = 0, to = 0;
  for (const part of parts) {
    const { geometry, bone, dark, sunless } = part, { attributes, index, groups } = geometry, { count } = attributes.position;
    for (const name of Object.keys(plain)) joined.attributes[name].array.set(attributes[name].array, at * attributes[name].itemSize);
    const note = bone * marks.bone + (dark ? marks.dark : 0) + (sunless ? marks.sunless : 0);
    for (let i = 0; i < count; i++) notes[at + i] = note + (receives ? attributes.receives.array[i] : 0);
    // 합친 장갑은 재질 0의 구간이 어두운 강철이다(merge.js).
    for (const { start, count, materialIndex } of groups) if (!materialIndex) for (let i = start; i < start + count; i++) notes[at + index.array[i]] |= marks.dark;
    for (let i = 0; i < index.count; i++) order[to + i] = index.array[i] + at;
    Object.assign(part, { start: to, count: index.count });
    at += count; to += index.count;
    yield 'join';
  }
  for (const { geometry, start, count } of parts) {
    // 이은 뒤에는 정점이 기체의 것이라 부품의 상자를 셈할 수 없다.
    geometry.boundingBox ?? geometry.computeBoundingBox();
    for (const { array } of [...Object.values(geometry.attributes), geometry.index]) mapBuffers.recycle(array);
    for (const [name, attribute] of Object.entries(joined.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(joined.index);
    geometry.setDrawRange(start, count);
    for (const group of geometry.groups) group.start += start;
  }
  return lifetime ? dropVertices(joined) : joined;
}

const lengthOf = ({ x, y, z }) => Math.hypot(x, y, z), widest = ({ x, y, z }) => Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
/** 무리가 어느 쪽으로 돌아도 `anchor` 의 점에서 `far` 안에 있는 것이 `root` 에서 가장 멀어지는 거리. */
function stretch(anchor, root, far) {
  for (let at = anchor; at !== root; at = at.parent) far = far * widest(at.scale) + lengthOf(at.position);
  return far * widest(root.scale);
}

/** `links` 는 가까운 모형의 부품과 단계별 도형 { mesh, levels }, `dark` 는 잔해가 될 때 검은 강철이 되는 재질인지 답한다.
 * 단계마다 이은 도형과, 재질이 같은 구간의 목록을 준다. 투명한 부품은 끝에 모은다. 살아 있을 때는 묶지 않고 잔해가 되면 함께 그린다. */
export function* unitShape(unit, links, { dark, fused, lifetime }) {
  const bones = [...new Set(links.map(({ mesh }) => mesh.parent))], { root } = unit;
  if (bones.length > mostBones) throw new Error('움직이는 무리가 자세 표의 자리보다 많습니다: ' + bones.length);
  const paintOf = ({ material }) => material === fused.gear ? fused.material : material;
  const turn = mesh => mesh.material.transparent ? 2 : paintOf(mesh) === fused.material ? 0 : 1;
  const full = links.filter(({ mesh }) => !mesh.userData.shadowOnly).sort((a, b) => turn(a.mesh) - turn(b.mesh) || paintOf(a.mesh).id - paintOf(b.mesh).id);
  const tiers = [];
  for (let tier = 0; tier < 3; tier++) {
    const parts = full.filter(({ levels }) => levels[tier]).map(({ mesh, levels }) => ({ mesh, geometry: levels[tier], bone: bones.indexOf(mesh.parent), dark: !mesh.userData.charred && dark(mesh.material), sunless: !mesh.receiveShadow }));
    if (!parts.length) { tiers.push(undefined); continue; }
    const geometry = yield* joinParts(parts, lifetime), spans = [];
    for (const { mesh, start, count } of parts) {
      if (mesh.material.transparent) continue;
      const paint = paintOf(mesh), last = spans.at(-1);
      if (last?.paint === paint && last.receive === mesh.receiveShadow) last.count += count;
      else spans.push({ paint, receive: mesh.receiveShadow, start, count });
    }
    tiers.push({ geometry, spans, count: geometry.index.count });
  }
  const casts = links.filter(({ mesh }) => mesh.userData.shadowOnly).map(({ mesh }) => ({ geometry: mesh.geometry, bone: bones.indexOf(mesh.parent) }));
  const cast = casts.length ? yield* joinParts(casts, lifetime) : undefined;
  let reach = 0;
  for (const { mesh, levels } of links) for (const geometry of levels) if (geometry) reach = Math.max(reach, stretch(mesh.parent, root, lengthOf(geometry.boundingSphere.center) + geometry.boundingSphere.radius));
  const { hpGroup } = unit;
  if (hpGroup) for (const { position, geometry } of hpGroup.children) reach = Math.max(reach, stretch(hpGroup, root, lengthOf(position) + Math.hypot(geometry.parameters.width, geometry.parameters.height) / 2));
  return { bones, links, tiers, cast, castCount: cast?.index.count ?? 0, reach };
}
