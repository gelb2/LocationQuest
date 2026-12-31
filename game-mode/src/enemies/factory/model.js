// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도)
import { BufferAttribute, BufferGeometry } from 'three';
import { marksOf } from './marks.js';
import { raise } from './skeletons.js';
import { coordinates, layout, paintSkin } from './skin.js';
import { slimYard } from './slim.js';

export function paintModel(spec, [size, detail], make) {
  const yard = raise(spec.kind, spec, 0), sheet = layout(yard.parts, size);
  const art = paintSkin(sheet, yard.parts, spec.paint, marksOf(yard.spots ?? [], spec), make, detail);
  return { sheet, yard, art };
}

function tireUV({ geo, wheel }) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const angle = j => Math.atan2(p.getY(j) - wheel.y, p.getZ(j) - wheel.z) / (2 * Math.PI);
    const start = angle(i);
    for (let j = i; j < i + 3; j++) {
      const turn = angle(j) - start;
      uv[2 * j] = p.getX(j) * 2;
      uv[2 * j + 1] = start + turn - Math.round(turn);
    }
  }
  return uv;
}

// 이 부품은 위치·법선·그림 좌표가 모두 Float32다. mergeVertices(1e-4)와
// 같은 눈금으로 비교하고 처음 나온 정점의 원래 값과 순서를 유지한다.
const cell = value => Math.trunc(value * 10000 + .5);
const triple = (x, y, z) => (x * 31 + y) * 31 + z;

/** 조립 중에만 쓰는 세 배열의 앞쪽에 고유 정점을 모은다. */
export function indexModel(position, normal, uv) {
  const count = position.length / 3;
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(1, count * 1.5))));
  const mask = slots.length - 1;
  const index = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let used = 0;
  for (let i = 0; i < count; i++) {
    const p = i * 3, t = i * 2;
    const x = cell(position[p]), y = cell(position[p + 1]), z = cell(position[p + 2]);
    const nx = cell(normal[p]), ny = cell(normal[p + 1]), nz = cell(normal[p + 2]);
    const u = cell(uv[t]), v = cell(uv[t + 1]);
    const pair = Math.imul(triple(x, y, z), 31 ** 3) + triple(nx, ny, nz);
    const key = Math.imul(pair, 31 ** 2) + u * 31 + v;
    let slot = (key ^ (key >>> 16)) & mask;
    // 같은 칸에 들어온 정점도 모서리와 무늬의 이음새를 따로 확인한다.
    while (slots[slot]) {
      const j = slots[slot] - 1, a = j * 3, b = j * 2;
      if (x === cell(position[a]) && y === cell(position[a + 1]) && z === cell(position[a + 2]) &&
          nx === cell(normal[a]) && ny === cell(normal[a + 1]) && nz === cell(normal[a + 2]) &&
          u === cell(uv[b]) && v === cell(uv[b + 1])) break;
      slot = (slot + 1) & mask;
    }
    if (!slots[slot]) {
      if (used !== i) {
        position.copyWithin(used * 3, p, p + 3);
        normal.copyWithin(used * 3, p, p + 3);
        uv.copyWithin(used * 2, t, t + 2);
      }
      slots[slot] = ++used;
    }
    index[i] = slots[slot] - 1;
  }
  const compact = (values, size) => new BufferAttribute(used === count ? values : values.slice(0, used * size), size);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', compact(position, 3));
  geometry.setAttribute('normal', compact(normal, 3));
  geometry.setAttribute('uv', compact(uv, 2));
  geometry.setIndex(new BufferAttribute(used <= 65535 && count > 65535 ? new Uint16Array(index) : index, 1));
  return geometry;
}

/** 한 무리에서 재질이 같은 부품을 한 지오메트리로 잇는다. */
function merged(parts, sheet, tread) {
  let n = 0; for (const { geo } of parts) n += geo.attributes.position.count;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2); let at = 0;
  for (const part of parts) { const { position: p, normal: q } = part.geo.attributes; position.set(p.array, at * 3); normal.set(q.array, at * 3); uv.set(tread ? tireUV(part) : coordinates(part, sheet), at * 2); at += p.count; }
  return indexModel(position, normal, uv);
}

/** `slim` 은 이 기종의 이 단계에 구운 목록(slim.json)이다. 없으면 지은 부품을 그대로 묶는다. */
export function modelParts(spec, tier, sheet, made = raise(spec.kind, spec, tier), slim) {
  const bins = new Map(), yard = slimYard(made, sheet, slim);
  for (const part of yard.parts) {
    if (part.ink) continue;
    const w = part.wheel, tag = w ? w.y.toFixed(3) + ',' + w.z.toFixed(3) + ',' + Math.sign(part.geo.attributes.position.getX(0)) : '';
    const key = [part.frame, part.mat, part.cast, tag].join('|');
    if (!bins.has(key)) bins.set(key, { tag, parts: [] });
    bins.get(key).parts.push(part);
  }
  const meshes = [];
  for (const { tag, parts } of bins.values()) {
    const { frame, mat, cast, wheel } = parts[0], tread = spec.kind === 'carrier' && spec.has?.wheeled && wheel && mat === 'rubber';
    const geometry = merged(parts, sheet, tread);
    if (wheel) geometry.translate(0, -wheel.y, -wheel.z);
    meshes.push({ frame, mat, cast, wheel, tag, tread: Boolean(tread), geometry });
  }
  const { parts, ...shape } = yard;
  return { meshes, shape };
}
