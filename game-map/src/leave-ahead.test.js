// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { returnToExplore } from './battle/on-map/leave.js';
import { behindMenu } from './battle/on-map/rest.js';
import { mapFrames } from './world-real/map/frames.js';

const settle = () => new Promise(resolve => setImmediate(resolve));

/** 멈춘 전투. `turns` 에 쌓인 일은 `run()` 할 때 하나씩 돈다. */
function battle({ broken = 0, holdUploads = false } = {}) {
  const log = [], turns = [], uploads = [], camera = { position: new Vector3(0, 40, 60), aspect: 2 };
  const session = { now: { point: [0, 0], camera, target: new Vector3(), previewLights() {} } };
  const world = {
    film: { warmTarget: () => ({ dispose: () => log.push('놓음') }), render: () => log.push('그림') }, scene: {},
    async prepareExploreView(eye, target, whole, step) { await step(() => log.push('조각')); },
    async prepareExploreDetails(eye, step) { await step(() => log.push('소품')); if (broken-- > 0) throw new Error('소품을 만들지 못했습니다.'); return []; },
    async warmExplore(eye, output, step) { await step(() => log.push('셰이더')); },
  };
  const prepare = work => new Promise((done, fail) => turns.push(() => { try { done(work()); } catch (error) { fail(error); } }));
  const back = returnToExplore({ world, prepare, ground: () => 0, places: { space: { topAt: () => 0 } }, explored: () => true }, session, async () => {
    log.push('보냄');
    if (holdUploads) await new Promise(done => uploads.push(done));
  });
  return {
    back, log, session,
    async run(count = 1) { for (let i = 0; i < count; i++) { turns.shift()?.(); await settle(); } },
    async finishUpload() {
      const done = uploads.shift();
      assert.ok(done, '그래픽 제출을 기다리고 있어야 한다');
      done();
      await settle();
    },
  };
}

test('결산 판이 떠 있는 동안 준비를 마치면 나가기를 누른 뒤에는 기다리지 않는다', async () => {
  const { back, log, run } = battle(), steps = [];
  back.begin(); back.begin();
  assert.deepEqual([back.readying, back.leaving], [true, false]);
  await run(4);
  assert.deepEqual(log, ['소품', '셰이더', '그림', '보냄', '놓음']);
  await back.stage(part => steps.push(part));
  assert.deepEqual([steps, log.length, back.readying, back.leaving], [[.66, 1], 5, false, false]);
});

test('준비하는 도중에 누르면 처음부터 다시 하지 않고 이어받는다', async () => {
  const { back, log, run } = battle(), steps = [];
  back.begin();
  await run(1);
  const leaving = back.stage(part => steps.push(part));
  assert.equal(back.leaving, true);
  await run(3);
  await leaving;
  assert.deepEqual([steps, log], [[.66, 1], ['소품', '셰이더', '그림', '보냄', '놓음']]);
});

test('판을 닫고 이어 싸우면 하던 준비를 멈추고, 다시 나갈 때는 그 자리에서 새로 한다', async () => {
  const { back, log, run } = battle();
  back.begin();
  await run(1);
  back.drop();
  assert.equal(back.readying, false);
  await run(3);
  assert.deepEqual(log, ['소품', '놓음'], '닫은 뒤에는 더 만들지 않는다');
  const leaving = back.stage(() => {});
  await run(4);
  await leaving;
  assert.deepEqual(log.slice(2), ['소품', '셰이더', '그림', '보냄', '놓음']);
});

test('미리 하던 준비가 실패했으면 누를 때 처음부터 한다', async () => {
  const { back, log, run } = battle({ broken: 1 });
  back.begin();
  await run(1);
  assert.equal(back.readying, false);
  const leaving = back.stage(() => {});
  await run(4);
  await leaving;
  assert.equal(log.filter(each => each === '그림').length, 1);
});

test('나가기를 누른 뒤에는 멈춘 전투를 다시 그리지 않는다', () => {
  const drawn = [], mode = { now: { step() {}, camera: {} }, leaving: false };
  const frames = mapFrames({ world: { grow: () => true, nextFlightTile() {} }, tiles: {}, cameras: { flying: false }, flight: { now: undefined }, hover: {}, warm: { busy: false }, gate: { mark() {} }, reduced: false, marks: {},
    light: {}, picture: { draw: now => drawn.push(now) }, mode: () => mode });
  frames.frame(16); mode.leaving = true; frames.frame(32); frames.frame(48); mode.leaving = false; frames.frame(64);
  assert.deepEqual(drawn, [16, 64]);
});

test('메인화면으로 나가는 판에서 준비를 마쳤으면 첫 화면의 둘러보기가 기다리지 않고, 못 마쳤으면 그때 한 번 준비한다', async () => {
  for (const turns of [4, 1]) {
    const { back, log, session, run } = battle();
    back.begin();
    await run(turns);
    back.drop();
    back.left();
    session.now = undefined;
    await run(1);
    log.length = 0;
    const looking = back.stage(() => {});
    await run(4);
    await looking;
    assert.deepEqual(log, turns === 4 ? [] : ['소품', '셰이더', '그림', '보냄', '놓음'], `준비 ${turns}몫`);
  }
});

test('준비를 마친 뒤 판을 닫고 더 달렸으면 옛 자리의 그림을 쓰지 않는다', async () => {
  const { back, log, session, run } = battle();
  back.begin();
  await run(4);
  back.drop();
  session.now.point[0] += 40;
  back.left();
  session.now = undefined;
  log.length = 0;
  const looking = back.stage(() => {});
  await run(4);
  await looking;
  assert.equal(log.filter(each => each === '그림').length, 1);
});

test('작전 창에서 돌아온 뒤 취소된 배경 준비가 늦게 끝나도 새 준비를 지우지 않는다', async () => {
  const { back, log, session, run } = battle();
  back.left();
  session.now = undefined;
  back.rebuilt();
  const menu = behindMenu({
    back,
    veil() {},
    hover: { now: false, start() { log.push('배경 시작'); return true; } },
  });

  const old = menu.soar();
  menu.hush();
  const current = menu.soar();
  await run();
  assert.equal(await old, false);
  assert.deepEqual([back.readying, back.leaving], [true, true]);
  assert.deepEqual(log, ['놓음']);
  await run(4);
  assert.equal(await current, true);
  assert.deepEqual(log, ['놓음', '조각', '소품', '셰이더', '그림', '보냄', '놓음', '배경 시작']);
  assert.deepEqual([back.readying, back.leaving], [false, false]);
});

test('그래픽 제출을 기다리다가 취소되면 늦게 도착한 그림을 복구한 조각의 첫 그림에 쓰지 않는다', async () => {
  const { back, log, session, run, finishUpload } = battle({ holdUploads: true });
  const oldProgress = [], currentProgress = [];
  back.left();
  session.now = undefined;
  back.rebuilt();
  const old = back.stage(part => oldProgress.push(part)).then(() => undefined, error => error.name);
  await run(4);
  assert.deepEqual(oldProgress, [.66]);
  back.rebuilt();
  await finishUpload();
  assert.equal(await old, 'AbortError');
  assert.deepEqual(oldProgress, [.66]);

  const current = back.stage(part => currentProgress.push(part));
  assert.deepEqual([back.readying, back.leaving], [true, true]);
  await run(4);
  assert.deepEqual(currentProgress, [.66]);
  assert.deepEqual(log, ['조각', '소품', '셰이더', '그림', '보냄', '놓음', '조각', '소품', '셰이더', '그림', '보냄']);
  await finishUpload();
  await current;
  assert.deepEqual(currentProgress, [.66, 1]);
  assert.equal(log.at(-1), '놓음');
});
