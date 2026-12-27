// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// still-fell.mjs의 여섯 방향을 유지한다. FELL=0,20,40,100,128이면 같은 전투 안에서 건물을 더 무너뜨린다.
// FELL=0,20,40,100,128 node verification/battle-ruins/still-fell.mjs 1 을지로 a=http://127.0.0.1:포트
import assert from 'node:assert/strict';
import { runChrome, ready, choose, aim, fell, save } from './browser.mjs';
import { surfaceAt, surfaces, validate } from './materials.mjs';
import { timers, sample, viewpoints } from './timers.mjs';

const [run, place, variant] = process.argv.slice(2), [side, origin] = variant.split('=');
const steps = (process.env.FELL || '0,20,40,100,128').split(',').map(Number);
const name = [place, run, side].join('-');
const head = '자리-' + place, store = { place, side, run, steps, groups: [], rows: [] };
const directions = 6, skip = 60, take = 160;
const median = v => v.sort((x, y) => x - y)[v.length >> 1];
assert.ok(steps.every((n, i) => Number.isInteger(n) && n >= 0 && (!i || steps[i - 1] < n)));

// 재는 구간과 분리한다. 그리기 직전의 콜백에서 실제 화면에 낸 벽과 파편만 센다.
async function submitted() {
  const { scene, camera } = window.__battle;
  const list = new Map(), original = new Map(), materials = new Set();
  for (const b of window.__fell) {
    const data = b.rubbleMesh?.userData;
    if (!data) continue;
    for (const wall of data.cuts) if (wall.isMesh) list.set(wall, 'wall');
    for (const slot of data.scraps) if (slot?.set) {
      list.set(slot.set.mesh, 'ground');
      for (const page of slot.set.lent || []) if (page) list.set(page, 'ground');
    }
  }
  const walls = scene.getObjectByName('Ruin walls');
  if (walls) list.set(walls, 'wall');
  const seen = { wall: 0, ground: 0, instances: 0, wallTriangles: 0 };
  await new Promise(resolve => requestAnimationFrame(resolve));
  for (const [mesh, kind] of list) {
    const old = mesh.onBeforeRender;
    original.set(mesh, old);
    mesh.onBeforeRender = function (renderer, world, eye, geometry, material, group) {
      if (eye === camera && !world.overrideMaterial) {
        seen[kind]++;
        if (kind === 'ground') seen.instances += mesh.count;
        else {
          materials.add(material);
          seen.wallTriangles += (group?.count ?? geometry.drawRange.count) / 3;
        }
      }
      return old.apply(this, arguments);
    };
  }
  await new Promise(resolve => requestAnimationFrame(resolve));
  for (const [mesh, old] of original) mesh.onBeforeRender = old;
  const e = camera.matrixWorld.elements;
  return { ...seen, wallMaterials: materials.size, yaw: Math.round(Math.atan2(e[8], e[10]) * 180 / Math.PI) };
}

await runChrome(origin, name, true, async (page, version) => {
  store.browser = version;
  store.utc = new Date().toISOString();
  const comparing = side === 'old' || side === 'now';
  if (comparing) {
    assert.deepEqual(steps, [40]);
    assert.equal(surfaceAt(Number(run)), side);
    await page.addInitScript(old => { window.__formerSurface = old; }, side === 'old');
  }
  await timers(page);
  const initial = store.start = await ready(page, origin, place);
  const eyes = store.eyes = viewpoints(initial, head);
  await choose(page, head + '-건물', 128);
  console.log(name, version, initial);
  for (const n of steps) {
    await page.evaluate(() => {
      const L = window.__still;
      L.watch = true;
      L.allocated = {};
    });
    const group = await fell(page, n);
    group.allocations = await page.evaluate(() => {
      const L = window.__still;
      L.watch = false;
      return L.allocated;
    });
    if (comparing) {
      store.surfaces = await page.evaluate(surfaces);
      const counts = validate(store.surfaces, side);
      console.log(name, '재질이 달라지는 집', counts, '모양·배치', store.surfaces.hash);
    }
    store.groups.push(group);
    console.log(name, n, '무너진 건물', group.n, '남은 벽', group.walls, '파편', group.ground.active, '생성', group.allocations);
    for (const [k, eye] of eyes.entries()) {
      await aim(page, eye);
      const rows = await page.evaluate(sample, { skip, take });
      assert.equal(rows.length, take);
      const row = { n, k, ...await page.evaluate(submitted), frames: rows.length, programs: rows.reduce((s, r) => s + r.p, 0) };
      if (side === 'b') assert.equal(row.wall, row.wallMaterials, '보이는 외벽 재질마다 한 번만 그린다');
      for (const key of ['gpu', 'w', 'd', 't', 'gap']) {
        const values = rows.map(r => r[key]);
        assert.ok(values.every(x => Number.isFinite(x) && x > 0), '비어 있는 측정값 ' + key);
        row[key] = median(values);
        if (!['d', 't'].includes(key)) row[key + 'Over'] = values.filter(t => t > 16.7).length;
      }
      store.rows.push(row);
      console.log(name, n, k, row.yaw, 'GPU', row.gpu.toFixed(2), '계산', row.w.toFixed(2), '드로우콜', row.d, '벽', row.wall, '파편', row.ground, '16.7ms 초과', row.gapOver);
      save(name + '-진행', store);
      save([name, n, k, '원본'].join('-'), rows);
    }
  }
  for (const n of steps) {
    const views = store.rows.filter(row => row.n === n);
    assert.equal(new Set(views.map(r => r.yaw)).size, directions, '여섯 방향');
    if (n > 0) assert.ok(views.some(r => r.wall) && views.some(r => r.ground), '실제 벽과 바닥 파편 제출 확인');
  }
  const last = await page.evaluate(() => ({ errors: window.__battle.field.stats.errors, enemies: window.__battle.game.enemies.length, lost: window.__still.gl.isContextLost() }));
  assert.deepEqual(last, { errors: [], enemies: 0, lost: false });
});
save(name, store);
