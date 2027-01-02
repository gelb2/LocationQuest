// 정본: [뒤로 내렸다 돌아올 때](../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { tileFrame } from './mapped/tile-index.js';
import { roadGrid } from './battle/operation-plan.js';
import starts from './battle/starts.json' with { type: 'json' };

const index = JSON.parse(readFileSync(new URL('../public/tiles/index.json', import.meta.url)));
// 지도 창·지명 다운로드를 뺀 나머지는 전투와 같은 길이다.
const stubs = new Map([
  ['./navigation-maps.js', 'export const smallMap = () => ({ button: new EventTarget(), dispose() {} }), largeMap = () => ({ close() {}, dispose() {} });'],
  ['./navigation-dongs.js', 'export const loadDongs = async () => null, dongTracker = null, nextDong = null;'],
  ['./navigation-label.js', 'export const locationLabel = () => {};'],
]);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/navigation-hud.js') && stubs.has(id))
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs.get(id)) };
    return next(id, context);
  },
});
const { mountNavigation } = await import('./battle/navigation-hud.js').finally(() => hook.deregister());

function mount(t, region, to = '') {
  globalThis.window = new EventTarget();
  globalThis.document = { getElementById() {} };
  const grid = roadGrid(index, region);
  const nav = { grid, stops: [], showMap() {}, set(stops) { this.stops = stops; } };
  const field = { navigation: nav, clock: 0 };
  const hud = mountNavigation(field, { index, city: { id: 'gwangju', regions: [] } }, tileFrame(index, region), starts,
    { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } }, new URLSearchParams(to ? { to } : {}), null, () => true);
  t.after(() => { hud.dispose(); delete globalThis.window; delete globalThis.document; });
  /** 지역과 상관없이 같은 자리를 가리키는 좌표. */
  const places = () => nav.stops.map(({ name, at }) => ({ name, at: [Math.round(at[0] - grid[0]), Math.round(at[1] - grid[1])] }));
  return { hud, nav, grid, places };
}
const kept = hud => JSON.parse(JSON.stringify(hud.checkpoint()));

test('광주의 남은 두 목적지는 저장을 거쳐 다른 지역에서 연 전투에도 같은 자리와 이름으로 선다', t => {
  const live = mount(t, 'gyeongan');
  live.hud.start();
  live.nav.set(live.hud.presets.slice(1, 3).map(({ name, at }) => ({ name, at })));
  const saved = kept(live.hud), before = live.places();
  assert.equal(before.length, 2);
  const next = mount(t, 'gonjiam');
  assert.notDeepEqual(next.grid, live.grid);
  next.hud.start(undefined, saved);
  assert.deepEqual(next.places(), before);
});

test('목적지 없이 달리던 전투는 목적지 없이 잇고, 저장한 길이 주소의 to 보다 앞선다', t => {
  const free = mount(t, 'gyeongan');
  free.hud.start();
  assert.deepEqual(kept(free.hud), { stops: [] });
  const [x, z] = free.hud.presets[0].at, spot = tileFrame(index, 'gyeongan');
  // 주소의 좌표는 지도 틀에서 되짚어 만든다.
  const [ox, oz] = spot.point(127.25, 37.4), [px] = spot.point(127.26, 37.4), [, qz] = spot.point(127.25, 37.41);
  const to = `${37.4 + (z - oz) / (qz - oz) * .01},${127.25 + (x - ox) / (px - ox) * .01}`;
  const addressed = mount(t, 'gyeongan', to);
  addressed.hud.start();
  assert.equal(addressed.nav.stops.length, 1, '저장이 없으면 주소의 목적지를 쓴다');
  const resumed = mount(t, 'gyeongan', to);
  resumed.hud.start(undefined, kept(free.hud));
  assert.deepEqual(resumed.nav.stops, []);
});
