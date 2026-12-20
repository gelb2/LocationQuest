import { BufferAttribute, BufferGeometry } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { marksOf } from './marks.js';
import { raise } from './skeletons.js';
import { coordinates, layout, paintSkin } from './skin.js';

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

/** 한 무리에서 재질이 같은 부품을 한 지오메트리로 잇는다. */
function merged(parts, sheet, tread) {
  let n = 0; for (const { geo } of parts) n += geo.attributes.position.count;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2); let at = 0;
  for (const part of parts) { const { position: p, normal: q } = part.geo.attributes; position.set(p.array, at * 3); normal.set(q.array, at * 3); uv.set(tread ? tireUV(part) : coordinates(part, sheet), at * 2); at += p.count; }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(position, 3)); geo.setAttribute('normal', new BufferAttribute(normal, 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2));
  return mergeVertices(geo, 1e-4);
}

export function modelParts(spec, tier, sheet, yard = raise(spec.kind, spec, tier)) {
  const bins = new Map();
  for (const part of yard.parts) {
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
