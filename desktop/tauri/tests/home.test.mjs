import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const text = readFileSync(new URL('../probe/home.js', import.meta.url), 'utf8');
function trial(fault, camera = false) {
  const events = [], poses = [], shots = [], canvas = {}, player = { hidden: true, dataset: { playing: 'true' } };
  let combat = false, home, loading, rest = false;
  const probe = {
    run: work => work(probe), draws: 1, links: 0,
    loading: () => ({ links: probe.links }),
    async wait() { if (fault !== 'still' || !rest) probe.draws++; },
    async until(name, condition) {
      for (let i = 0; i < 12; i++) {
        const found = condition();
        if (found) return found;
      }
      throw new Error(name);
    },
    enter() { combat = true; },
    tell(event, data) { events.push({ event, ...data }); },
    ask(name) { shots.push(name); },
  };
  const field = { ready: true, get clock() { return ++this.age; }, age: 4, stats: { errors: [] } };
  const page = {
    __probe: probe, innerWidth: 1600, innerHeight: 900, fetch() {}, URL, location: { href: 'tauri://localhost/game-map/home.html' + (camera ? '?measure=1' : '') },
    performance: { now: () => 0, getEntriesByName: () => [{ detail: { tiles: ['start'] } }] },
    MutationObserver: class {
      constructor(reset) { loading = reset; }
      observe() {} disconnect() {}
    },
    addEventListener(name, listener) { if (name === 'lq:home') home = listener; },
    __flightPose(second) { poses.push(second); probe.draws++; },
    __view: () => ({ tiles: 1, built: 1, made: fault === 'tile' ? {} : { start: { state: 'built' } } }),
    __battle: { field, audioInventory: () => ({ peak: 4, played: 8, active: combat || fault === 'effects' ? 1 : 0 }) },
    document: {
      body: { hasAttribute: () => combat },
      querySelector(selector) {
        if (selector === '#scene canvas') return fault === 'map' && rest ? {} : canvas;
        if (selector === '#boot') return { hasAttribute: key => key === 'data-live' || (key === 'data-rest' && rest) };
        if (selector === '#overlay') return { hidden: true };
        if (selector === '.music-player') return player;
        return {
          getClientRects: () => [{}],
          click() {
            if (selector.includes('debrief-go')) {
              combat = false;
              rest = true;
              home();
              if (fault !== 'song') player.dataset.playing = 'false';
              if (fault === 'shader') probe.links++;
              if (fault === 'loading') loading([{ oldValue: null }, { oldValue: '' }]);
              if (fault === 'file') page.fetch('/game-map/tiles/more.json');
            } else if (selector.includes('data-go')) combat = true;
          },
        };
      },
    },
  };
  page.window = page;
  const result = runInNewContext(text, page);
  return { result, events, shots, poses };
}

test('비행 대본은 첫 화면의 여섯 구도만 확인한다', async () => {
  const { result, shots, poses } = trial(null, true);
  await result;
  assert.deepEqual(poses, [20, 60, 100, 140, 180, 220, null]);
  assert.equal(shots.length, 7);
});

test('음악 재생기와 함께 여는 대본은 돌아온 지도로 재투입한다', async () => {
  const { result, events, shots, poses } = trial();
  await result;
  assert.deepEqual(poses, []);
  assert.equal(shots.length, 5);
  assert.equal(events.at(-1).event, 'reentered');
  assert.equal(events.find(item => item.event === 'returned').after, 0);
});

test('덜 지은 조각, 지도 교체, 로딩, 추가 요청, 셰이더, 멈춘 지도와 남은 소리를 각각 찾는다', async () => {
  await assert.rejects(trial('tile', true).result, /조각/);
  for (const fault of ['map', 'loading', 'file', 'shader', 'still', 'effects', 'song']) await assert.rejects(trial(fault).result, /복귀할 때/);
});
