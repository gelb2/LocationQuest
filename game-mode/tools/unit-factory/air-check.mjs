// 정본: [적 기종과 3면도](../../../design/BATTLE-CANON.md#적-기종과-3면도)
import { Box3, Vector3 } from 'three';
import { raise } from '../../src/enemies/factory/skeletons.js';

export const airMinimum = { heli: 25000, jet: 18000 };
export const airLimits = { heli: [45000, 10000, 3000], jet: [40000, 9000, 2500] };

export function airCheck(spec, yards = [0, 1, 2].map(tier => raise(spec.kind, spec, tier))) {
  const [yard] = yards, body = new Box3(), point = new Vector3(), swept = new Box3();
  const measure = ({ frame, geo, loose, thin }) => {
    const p = geo.attributes.position, rotating = ['rotor', 'rotorUpper', 'tail'].includes(frame);
    if (loose || thin && !rotating) return;
    const anchor = new Vector3();
    for (let f = frame; f; f = yard.frames[f].parent) anchor.add(point.fromArray(yard.frames[f].at));
    let radius = 0;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      if (rotating) radius = Math.max(radius, frame === 'tail' ? Math.hypot(point.y, point.z) : Math.hypot(point.x, point.z));
      const box = rotating ? swept : body;
      box.expandByPoint(point.add(anchor));
    }
    if (rotating) {
      const r = frame === 'tail' ? [0, radius, radius] : [radius, 0, radius];
      swept.expandByPoint(point.fromArray(r).add(anchor));
      swept.expandByPoint(point.fromArray(r).negate().add(anchor));
    }
    return frame === 'rotor' ? radius : 0;
  };
  const rotor = Math.max(...yard.parts.map(part => measure(part) ?? 0)) * 2;
  const hull = body.getSize(new Vector3());
  const height = Math.max(body.max.y, swept.max.y) - (spec.form.ground ?? body.min.y);
  const length = spec.form.lengthWithRotor ? body.clone().union(swept).getSize(point).z : hull.z;
  const made = { length, height, ...(spec.kind === 'jet' ? { span: hull.x } : { rotor }) };
  const gaps = Object.fromEntries(Object.entries(made).map(([name, found]) => [name, Math.abs(found - spec.size[name]) / spec.size[name]]));
  const triangles = yards.map(y => y.parts.reduce((n, { geo }) => n + geo.attributes.position.count / 3, 0));
  return { made, gaps, triangles };
}
