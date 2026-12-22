// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = new URL('../../game-map/public/cities/seoul/tiles/index.json', import.meta.url);
const route = ['-19_5', '-19_4', '-19_3', '-20_3'];

/** The URL requests a point in -20_4. The normal start selection puts the player in -19_5. */
export async function nightStreets({ start, page, capture, record }) {
  const at = JSON.parse(readFileSync(source)).tiles['-20_4'].center.slice().reverse().join(',');
  await start('/game-map/index.html?city=seoul&view=3d&region=yeongdeungpo&battle=1&at=' + at + '&debug&seed=1221');
  await page.waitForFunction(() => window.__battle?.field.clock > .05, null, { timeout: 90000 });
  await page.locator('#timeline input').evaluate(input => {
    input.value = '1259';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.evaluate(() => {
    const b = window.__battle, world = b.world, scene = world.scene;
    b.rate = 4;
    const result = window.roadCheck = {
      frames: 0, gaps: 0, longestMs: 0, atPlayer: 0, near: 0, checks: 0, passes: [],
      peaks: { slots: 0, tiles: 0 }, samples: [], issues: [],
    };
    const camera = b.camera, point = camera.position.clone();
    let last = performance.now(), far, prior;
    function check(now) {
      const { x, y, z } = b.view.tank, key = world.frame.at(x, z);
      const tile = b.field.tiles.get(key);
      result.frames++;
      result.elapsed = b.field.clock;
      const gap = now - last;
      if (gap > 250) result.gaps++;
      result.longestMs = Math.max(result.longestMs, Math.round(gap));
      last = now;
      if (prior !== key || result.frames % 120 === 0) {
        const { slots, tiles } = world.count();
        result.peaks.slots = Math.max(result.peaks.slots, slots);
        result.peaks.tiles = Math.max(result.peaks.tiles, tiles);
        result.samples.push([Math.round(result.elapsed), key, slots, tiles, b.renderer.info.memory.geometries]);
        if (prior !== key) result.passes.push(key);
      }
      prior = key;
      far ??= scene.getObjectByName('Far buildings');
      const active = far?.visible && far.parent?.visible;
      const uniforms = active && b.renderer.properties.get(far.material).uniforms;
      if (active && !uniforms?.farCells) throw new Error('원거리 지도 표시값 누락');
      const distant = (u, v) => {
        if (!active) return false;
        result.checks++;
        const { farAim, farInner, farOuter, farCellCorner, farCellSize, farCells } = uniforms;
        const distance = Math.hypot(u - farAim.value.x, v - farAim.value.y);
        if (distance > farOuter.value) return false;
        const i = Math.floor((u - farCellCorner.value.x) / farCellSize.value);
        const j = Math.floor((v - farCellCorner.value.y) / farCellSize.value);
        return distance >= farInner.value || i < 0 || i > 4 || j < 0 || j > 4 ||
          (farCells.value & (1 << (j * 5 + i))) === 0;
      };
      const hidden = !tile?.group.visible || tile.state !== 'built' || !tile.planned || distant(x, z);
      if (hidden) result.atPlayer++;
      let near = false;
      if (active) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const eye = camera.position;
        point.set(i * .42, j * .42, .5).unproject(camera).sub(eye);
        if (point.y >= 0) continue;
        point.multiplyScalar((y - eye.y) / point.y).add(eye);
        if (Math.hypot(point.x - x, point.z - z) <= 320 && distant(point.x, point.z)) near = true;
      }
      if (near) result.near++;
      if ((hidden || near) && result.issues.length < 10)
        result.issues.push({ key, time: b.field.clock, hidden, near, state: tile?.state });
      if (b.renderer.getContext().isContextLost()) throw new Error('WebGL 지도 중단');
      if (b.field.clock < 315) requestAnimationFrame(check);
      else result.done = true;
    }
    requestAnimationFrame(check);
  });
  try {
    await page.waitForFunction(() => window.roadCheck.done, null, { timeout: 180000 });
  } finally {
    record('서울 야간 주행', await page.evaluate(() => window.roadCheck));
  }
  const log = await page.evaluate(() => window.roadCheck);
  await capture('night');
  assert.ok(log.done && log.elapsed >= 315 && log.checks > 0 && log.frames > 0, '주행 또는 측정 누락');
  assert.deepEqual(log.passes.slice(0, route.length), route, '신길동과 영등포동7가 구간 누락');
  assert.equal(log.peaks.slots, 16);
  assert.ok(log.peaks.tiles > 0 && log.peaks.tiles <= log.peaks.slots, '지도 칸 수 초과');
  assert.equal(log.atPlayer, 0, '아직 준비되지 않은 조각에 진입');
  assert.equal(log.near, 0, '차량 주위에 원거리 지도 노출');
}
