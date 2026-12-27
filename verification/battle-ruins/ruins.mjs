// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// ruins.mjs의 같은 집 여덟 채를 앞·직후·위·가까이에서 찍는다. 여덟 채와 눈높이를 두 판이 함께 쓴다.
// node verification/battle-ruins/ruins.mjs 주소 a 을지로 summer [pilotis]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { runChrome, ready, choose, aim, fell, output, save, read } from './browser.mjs';

const [origin, side, place, season = 'summer', kind] = process.argv.slice(2);
const pilotis = kind === 'pilotis';
const group = [place, pilotis ? '필로티' : '외벽'].join('-');
const name = [group, season, side].join('-');

// 지도 공장의 front와 같이 외곽의 가장 긴 변을 앞면으로 삼는다. 주 출입구의 위치를 추정하지 않는다.
function sides(b, ring, focus) {
  let longest = 0, nx, nz;
  for (let i = 1; i < ring.length; i++) {
    const [x, z] = ring[i - 1], [u, v] = ring[i], span = Math.hypot(u - x, v - z);
    if (span <= longest) continue;
    const outward = (v - z) * (x - b.x) - (u - x) * (z - b.z) < 0 ? -1 : 1;
    nx = (v - z) * outward / span;
    nz = (x - u) * outward / span;
    longest = span;
  }
  assert.ok(longest > 0);
  const radius = Math.max(...ring.map(([x, z]) => Math.hypot(x - b.x, z - b.z)));
  const length = Math.max(14, 8 + radius), height = Math.max(8, .52 * length);
  const look = (x, z) => [[b.x + length * x, b.y + height, b.z + length * z], focus];
  return { 앞면: look(nx, nz), 모서리: look((nx - nz) * Math.SQRT1_2, (nx + nz) * Math.SQRT1_2), 뒷면: look(-nx, -nz) };
}

await runChrome(origin, name, false, async (page, browser) => {
  const stats = await ready(page, origin, place, season);
  const picked = await choose(page, group + '-사진-건물', 8, pilotis);
  const b = picked[0], mx = picked.reduce((s, p) => s + p.x, 0) / picked.length, mz = picked.reduce((s, p) => s + p.z, 0) / picked.length;
  const focus = [b.x, b.y + 1, b.z], at = [mx, b.y + 5, mz];
  const ring = await page.evaluate(() => window.__fell[0].ring);
  const eyes = read(group + '-사진-시점') || {
    위: [[mx - 60, b.y + 58, mz + 62], at],
    가까이: [[b.x - 17, b.y + 11, b.z + 19], focus],
    ...sides(b, ring, focus),
    수직: [[b.x, b.y + 46, b.z + 1], focus],
    먼곳: [[mx - 84, b.y + 98, mz + 102], at],
  };
  save(group + '-사진-시점', eyes);
  const report = { name, picked, ring, eyes, browser, stats, shots: [] };
  console.log(name, picked.map(b => b.key));
  async function capture(label) {
    const shot = await page.evaluate(() => {
      const { renderer, camera, field, scene } = window.__battle;
      const wall = scene.getObjectByName('Ruin walls');
      return { camera: camera.position.toArray(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        errors: field.stats.errors, wall: wall?.geometry.groups.map(g => g.count), status: window.__fell.map(b => b.state) };
    });
    assert.deepEqual(shot.errors, []);
    await page.screenshot({ path: join(output, name + '-' + label + '.png'), animations: 'disabled', scale: 'device' });
    report.shots.push({ label, ...shot });
    console.log(name, label, shot.calls, shot.triangles, shot.wall);
  }
  await aim(page, eyes.위);
  await capture('무너지기전');
  report.ruined = await fell(page, picked.length, () => capture('직후'));
  if (pilotis) assert.equal(report.ruined.walls, 0);
  else assert.ok(report.ruined.walls > 0);
  for (const [label, eye] of Object.entries(eyes)) {
    await aim(page, eye);
    await capture(label);
  }
  save(name, report);
});
