// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { needFps, showFps } from '../fps-meter.mjs';
import { chooseBattle, homeReady } from '../mode-entry.mjs';
import { setClock } from '../set-clock.mjs';

const source = new URL('../../game-map/public/cities/seoul/tiles/index.json', import.meta.url);
const crossed = 4;

/** 작전 지도에서 -20_4 의 가운데와 가장 가까운 구역의 출발 자리를 고른다. 그 자리는 -19_5 에 있다. */
export async function nightStreets({ start, page, capture, record }) {
  const place = JSON.parse(readFileSync(source)).tiles['-20_4'].center.slice().reverse();
  await page.addInitScript(showFps);
  await start('/?debug&seed=1221');
  await homeReady(page);
  await chooseBattle(page, { origin: place });
  const from = await page.evaluate(() => { const { world, view } = window.__battle; return world.frame.at(view.tank.x, view.tank.z); });
  record('출발한 조각', from);
  assert.equal(from, '-19_5', '작전 지도에서 고른 출발점이 다름');
  await setClock(page, 1259);
  // 지날 조각은 게임이 지금 낸 작전 길에서 읽는다. 다리가 새로 이어지면 길과 조각이 함께 바뀐다.
  await page.waitForFunction(() => {
    const n = window.__battle.field.navigation;
    return n?.paths[0]?.length && !n.planning;
  }, null, { timeout: 90000 });
  const route = await page.evaluate(count => {
    const b = window.__battle, keys = [];
    const add = (x, z) => { const key = b.world.frame.at(x, z); if (keys.at(-1) !== key) keys.push(key); };
    let { x, z } = b.view.tank;
    add(x, z);
    for (const [px, pz] of b.field.navigation.paths[0]) {
      const steps = Math.max(1, Math.ceil(Math.hypot(px - x, pz - z) / 5));
      for (let i = 1; i <= steps; i++) add(x + (px - x) * i / steps, z + (pz - z) * i / steps);
      x = px; z = pz;
      if (keys.length >= count) break;
    }
    return keys.slice(0, count);
  }, crossed);
  record('작전 길에서 지날 조각', route);
  assert.equal(route.length, crossed, '작전 길에 지날 조각이 모자람');
  await needFps(page, '재기 전');
  await page.evaluate(() => {
    const b = window.__battle, world = b.world, scene = world.scene;
    b.rate = 4;
    const result = window.roadCheck = {
      frames: 0, gaps: 0, longestMs: 0, atPlayer: 0, near: 0, checks: 0, passes: [],
      peaks: { slots: 0, tiles: 0 }, samples: [], issues: [],
    };
    const camera = b.camera, point = camera.position.clone();
    let last = performance.now(), far, prior;
    // 다리가 끊기면 길이 돌아가 지날 조각과 시간이 전투에 따라 달라진다. 새로 열린 조각의 칸도 함께 세운다.
    const keepDecks = () => {
      for (const tile of b.field.tiles.values()) for (const bridge of tile.decks ?? []) for (const span of bridge.spans) span.lasting = true;
    };
    keepDecks();
    function check(now) {
      keepDecks();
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
        const { farAim, farInner, farOuter, farCellCorner, farCellSize, farCells, standRing } = uniforms, ring = standRing?.value;
        const distance = Math.hypot(u - farAim.value.x, v - farAim.value.y);
        if (distance > farOuter.value) return false;
        const i = Math.floor((u - farCellCorner.value.x) / farCellSize.value);
        const j = Math.floor((v - farCellCorner.value.y) / farCellSize.value);
        // 땅에서는 카메라 둘레의 원 안이 조각의 자리다(stand-ring.js).
        return (ring?.y ? Math.hypot(u - ring.x, v - ring.z) >= ring.y : distance >= farInner.value) || i < 0 || i > 4 || j < 0 || j > 4 ||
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
  await needFps(page, '재는 동안');
  const log = await page.evaluate(() => window.roadCheck);
  await capture('night');
  assert.ok(log.done && log.elapsed >= 315 && log.checks > 0 && log.frames > 0, '주행 또는 측정 누락');
  assert.deepEqual(log.passes.slice(0, route.length), route, '작전 길의 조각 누락');
  assert.equal(log.peaks.slots, 16);
  assert.ok(log.peaks.tiles > 0 && log.peaks.tiles <= log.peaks.slots, '지도 칸 수 초과');
  assert.equal(log.atPlayer, 0, '아직 준비되지 않은 조각에 진입');
  assert.equal(log.near, 0, '차량 주위에 원거리 지도 노출');
}
