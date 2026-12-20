// 앞뒤를 뒤집어 맞추지 않는지 본다. 모형을 앞과 뒤에서 그린 그림을 사진 대신 주고, 찾은 카메라가 같은 쪽인지 확인한다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { raise } from '../../../src/enemies/factory/skeletons.js';
import { bounds, fill, flatten, posed, project, shade } from '../raster.mjs';

const cases = { tank: { size: { hull: 7.9, length: 9.8, width: 3.66, height: 2.44, calibre: .12 }, has: { turretShape: 'long' }, count: { wheels: 7 } }, round: { kind: 'tank', size: { hull: 6.86, length: 9.63, width: 3.78, height: 2.22, calibre: .125 }, has: { turretShape: 'round', vee: true, era: true }, count: { wheels: 6 } }, carrier: { size: { length: 7.65, width: 2.9, height: 2.5, calibre: .03 }, has: { wheeled: true, turret: true, hull: 'boat', turretShape: 'cone' }, count: { wheels: 4 } } };
for (const [name, { kind = name, ...spec }] of Object.entries(cases)) test(`${name}: 앞에서 본 것과 뒤에서 본 것을 가린다`, () => {
  const dir = mkdtempSync(join(tmpdir(), 'facing-')), flat = flatten(raise(kind, spec, 1)), points = posed(flat), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; points.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const middle = lo.map((v, i) => (v + hi[i]) / 2), span = Math.max(hi[0] - lo[0], hi[2] - lo[2]), boards = [15, 40, 325, 140, 165, 215].map((deg, i) => {
    const pose = { az: deg * Math.PI / 180, el: .12, far: 6 }, at = project(points, pose, middle, span), b = bounds(at), k = 296 / Math.max(b[2] - b[0], b[3] - b[1]), w = Math.round((b[2] - b[0]) * k) + 24, h = Math.round((b[3] - b[1]) * k) + 24, tx = 12 - b[0] * k, ty = 12 - b[1] * k, board = `${i}.bin`;
    writeFileSync(join(dir, board), fill(at, k, tx, ty, w, h)); writeFileSync(join(dir, `${i}.gray`), Uint8Array.from(shade(points, flat.tones, pose, middle, span, k, tx, ty, w, h), v => Math.max(0, Math.min(255, v * 200 + 20))));
    return { board, path: join(dir, board), w, h, own: true, front: Math.cos(pose.az) > 0, place: { k: 1, x: 0, y: 0 } };
  });
  writeFileSync(join(dir, 'job.json'), JSON.stringify({ kind, spec, boards })); execFileSync('node', ['--no-warnings', new URL('../fit.mjs', import.meta.url).pathname, 'pose', join(dir, 'job.json'), join(dir, 'out.json')]);
  for (const view of JSON.parse(readFileSync(join(dir, 'out.json'))).views) assert.equal(Math.cos(view.pose.az) > 0, boards.find(b => b.board === view.board).front, `${view.board}: ${view.view}`);
});
