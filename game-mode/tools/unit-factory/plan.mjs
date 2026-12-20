// 게임과 같은 근거리 메시를 원근 없이 투영한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { Euler, Vector3 } from 'three';
import { airBody } from '../../src/enemies/factory/form.js';
import { raise } from '../../src/enemies/factory/skeletons.js';
import { bounds, fill, flatten, posed, project, shade } from './raster.mjs';

const [, , input, output] = process.argv;
const { spec, plan, panels, photos } = JSON.parse(readFileSync(input));
const get = (obj, path) => path.reduce((value, key) => value[key], obj);
const form = ['jet', 'heli'].includes(spec.kind) ? { ...spec.form, body: airBody(spec.form) } : spec.form;
const yard = raise(spec.kind, spec);
const rotorFrames = ['rotor', 'rotorUpper', 'tail'];
const mesh = flatten(yard, { skip: p => {
  if (p.loose) return true;
  if (spec.kind === 'heli' && rotorFrames.includes(p.frame)) return Boolean(plan.sideSurvey);
  return p.thin;
} });
const xyz = posed(mesh, plan.turn);
const axes = { top: [2, -1, 0, 1], side: [2, -1, 1, -1], front: [0, 1, 1, -1] };
const pair = (xyz, [x, sx, y, sy], start = 0) => [xyz[start + x] * sx, xyz[start + y] * sy];

function landmark({ part, section, corner, vertex, point, mirror }) {
  const shape = get(form, part ?? []);
  if (section !== undefined) {
    const ring = shape.sections[section];
    point = [...ring.outline[corner], ring.z];
  }
  const radians = angle => angle * Math.PI / 180;
  if (vertex !== undefined) {
    const [x, z] = shape.plan.at(vertex);
    const width = Math.max(...shape.plan.map(([a]) => Math.abs(a)));
    point = [x, x * Math.tan(radians(shape.dihedral ?? 0)) - (shape.droop ?? 0) * (x / width) ** 2, z];
  }
  const model = new Vector3(...point).applyEuler(new Euler(...(shape.rot ?? [0, 0, 0]).map(radians)));
  model.add(new Vector3(...(shape.at ?? [0, 0, 0])));
  if (mirror) model.x *= -1;
  return model.toArray();
}

const length = spec.size.length;
const result = {};
for (const [view, { w, h, k, tx, ty, path }] of Object.entries(panels)) {
  const axis = axes[view], flat = new Float32Array(xyz.length / 3 * 2);
  for (let i = 0, j = 0; i < xyz.length; i += 3, j += 2) {
    flat[j] = xyz[i + axis[0]] * axis[1];
    flat[j + 1] = xyz[i + axis[2]] * axis[3];
  }
  writeFileSync(path, fill(flat, k / length, tx, ty, w, h));
  result[view] = Object.fromEntries(Object.entries(plan.views[view].points ?? {}).map(([name, { model }]) =>
    [name, pair(landmark(model), axis).map(v => v / length)]));
}

const full = flatten(yard, { skip: p => p.loose });
const lo = [Infinity, Infinity, Infinity], hi = lo.map(v => -v);
for (let i = 0; i < xyz.length; i++) {
  const a = i % 3;
  lo[a] = Math.min(lo[a], xyz[i]);
  hi[a] = Math.max(hi[a], xyz[i]);
}
const middle = lo.map((v, i) => (v + hi[i]) / 2), span = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
for (const { pose, w, h, path } of photos) {
  const points = posed(full, pose), [x0, y0, x1, y1] = bounds(project(points, pose, middle, span));
  const k = Math.min(w * .92 / (x1 - x0), h * .88 / (y1 - y0));
  const light = shade(points, full.tones, pose, middle, span, k, (w - (x0 + x1) * k) / 2, (h - (y0 + y1) * k) / 2, w, h);
  writeFileSync(path, Uint8Array.from(light, v => v > 0 ? Math.round(42 + Math.min(v, 1) * 178) : 244));
}
writeFileSync(output, JSON.stringify(result));
