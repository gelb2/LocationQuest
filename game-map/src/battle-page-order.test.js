import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('서울 신규 전투는 작전 화면에서 고른 자리를 준비하고, 직접 진입과 비행은 첫 그림을 준비한다', () => {
  const page = read('./battle/on-page/page.js'), map = read('./world-real/map.js');
  assert.match(page, /direct = !seoul \|\| Boolean\(recovery\?\.start \|\| operation\)/);
  assert.match(page, /battle: direct,[^\n]+deferOpening: !direct/);
  assert.doesNotMatch(page, /candidate\.mode\.prepareBattle\(/);
  assert.match(page, /await map\.choose\('3d'\)[\s\S]*if \(!direct\) await navigation\.deploy\(\)/);
  assert.match(map, /if \(tiles\.deferOpening\) return;[\s\S]*await world\.opening\(/);
  assert.match(map, /const beyond = !deferred && !flyover && !guest\?\.now && world\.receiveFar/);
  assert.match(map, /if \(!deferred\) \{[\s\S]*?await firstPicture\(/);
  assert.match(map, /if \(deferred\) gate\.veil\(true, 'opening'\)/);
  assert.match(map, /if \(deferred && on\) veil\(false, 'opening'\)/);
});

test('작전 화면은 고른 출발지의 땅을 먼저 준비하고 투입에 그 결과를 넘긴다', async () => {
  const { battleStarts } = await import('./battle/on-map/starts.js');
  const at = [840, 210], events = [], session = { recall: () => false };
  const starts = battleStarts({
    tiles: { battleReady: true, deferOpening: true }, lifetime: { defer() {} }, gate: {}, cameras: {},
    spots: { point: ([x, z], into) => into.set(x, 0, z) }, flight: { aim() {} }, session,
    world: {
      async prepareBattle(point) { assert.deepEqual(point, at); events.push('tiles'); },
      releaseBattleView: () => assert.fail('선택한 출발지 반납'),
    },
    warmth: {
      covered: () => 'panel',
      async load(start) {
        assert.deepEqual(start.at, at);
        events.push('scene');
        session.prepared = { position: () => events.push('position') };
      },
      async staged() { events.push('picture'); },
    },
  });
  const preview = starts.preview(at);
  assert.equal(await starts.take({ at }), true);
  await preview;
  assert.deepEqual(events, ['tiles', 'scene', 'position', 'picture']);
});

test('신규 모바일 투입은 고른 자리의 준비를 이어받고 첫 투입 때만 풀과 메모리를 비운다', async t => {
  const before = { document: globalThis.document, matchMedia: globalThis.matchMedia };
  Object.assign(globalThis, { document: new EventTarget(), matchMedia: () => ({ matches: true }) });
  t.after(() => Object.assign(globalThis, before));
  const [{ battleStage }, { mapBuffers }] = await Promise.all([
    import('./battle/on-map/stage.js'), import('./mapped/buffer-pool.js'),
  ]);
  t.after(() => mapBuffers.clear());

  const events = [], operation = { fresh: false }, start = { at: [12, 34], yaw: 1 };
  const prepared = {
    position: which => { assert.equal(which, start); events.push('position'); },
    deploy: which => { assert.equal(which, operation); events.push('deploy'); },
  };
  const world = {
    prepareBattle: () => assert.fail('출발지 재준비'),
    prepareBattlePlans: async () => { events.push('plans'); },
    settleBattle: async () => { events.push('battle'); },
    async settleMemory() { assert.equal(mapBuffers.counts().held, 0); events.push('memory'); },
  };
  const prepare = deferOpening => battleStage({
    world, tiles: { deferOpening }, cameras: {}, flight: {}, hold: work => work(),
    session: { prepared, recall: () => false }, spots: { planned: () => start },
    warmth: { behind: work => work() },
    starts: { take: async which => { assert.deepEqual(which, { ...start, fresh: false }); events.push('take'); return true; } },
  });
  const preload = () => { mapBuffers.give(mapBuffers.take(65536)); assert.ok(mapBuffers.counts().held > 0); };
  const staged = prepare(true), ready = () => {};
  preload();
  await staged.to(undefined, ready, operation);
  assert.deepEqual(events.splice(0), ['take', 'position', 'deploy', 'plans', 'battle', 'memory']);

  preload();
  await staged.to(undefined, ready, operation);
  await prepare(false).to(undefined, ready, operation);
  assert.deepEqual(events, ['take', 'position', 'deploy', 'plans', 'battle', 'take', 'position', 'deploy', 'plans', 'battle']);
  assert.ok(mapBuffers.counts().held > 0);
});
