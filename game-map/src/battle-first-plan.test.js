// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { layerFile, tileLayers } from './mapped/load-tiles.js';
import { finePlans } from './world-real/tile-fine.js';
import { tileRequest } from './world-real/tile-request.js';
import { tileStaging } from './world-real/tile-staging.js';
import { canStartFine, closePlanWorker, drawTilePlan, planHelper } from './world-real/plan-textures.js';

const at = { x: 0, z: 0 }, camera = { isPerspectiveCamera: true, position: at };
const tick = () => new Promise(resolve => setImmediate(resolve));
const uniform = () => ({ texture: {}, paved: {}, plan: {}, planTexel: {} });
function center(slot = { near: uniform(), textures: uniform() }) {
  return slot.tile = { id: 'center', state: 'built', slot, planned: true, controller: new AbortController(),
    data: {}, names: {}, packedLayers: new Map([['held', 1]]), arriving: 0 };
}

/** 실제 배정기에서 두 작업자를 띄운다. 관찰하거나 준비를 취소해도 작업자를 더 만들지 않는다. */
async function workers(t) {
  const made = [], help = planHelper(), saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  t.mock.getter(navigator, 'hardwareConcurrency', () => 4);
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { made.push(this); }
    postMessage({ id }) { if (id) this.id = id; }
    reply() { this.onmessage({ data: { id: this.id, levels: { width: 1, data: new Uint8Array(4) } } }); }
    terminate() {}
  };
  t.after(() => {
    help(false);
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) if (saved[i] === undefined) delete globalThis[key]; else globalThis[key] = saved[i];
    assert.equal(made.length, 2);
  });
  help(true);
  assert.equal(canStartFine(), false);
  const draw = () => drawTilePlan({ width: 1, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], []);
  const jobs = [draw(), draw()];
  assert.equal(canStartFine(), false);
  made.forEach(item => item.reply());
  await Promise.all(jobs);
  assert.equal(canStartFine(), true);
}

function scene() {
  const orders = [], sent = [], uploads = [];
  let area = [center()], version = 0;
  const fine = finePlans({ anisotropy: 1, size: 960, texels: 1024, stopped: () => false,
    near: (x, z, reach) => x > reach ? [] : area, inView: () => true, letGo() {}, revision: () => version,
    draw(tile, textures, current, early) {
      if (!early) { orders.push({ tile, early: false }); return Promise.resolve(true); }
      return new Promise((resolve, reject) => orders.push({ tile, textures, current, early, reject, answer: () => resolve(current()) }));
    },
    send(tile, textures, use) {
      tile.arriving++;
      sent.push(tile);
      uploads.push(() => { tile.arriving--; use(); });
    },
  });
  const arrive = () => uploads.shift()?.();
  const begin = turn => fine.first(camera, at, area[0], turn.signal, () => true);
  const prepare = first => fine.prepare(camera, at, work => work(), arrive, undefined, undefined, first);
  return { fine, begin, prepare, orders, sent, area, replace() { area[0] = center(area[0].slot); }, move() { version++; } };
}

test('둘레를 짓는 중 중심 한 장만 먼저 그린다. 올리기와 화면 연결은 소품 준비가 끝난 뒤다', async t => {
  await workers(t);
  const { fine, area: [tile], prepare, sent, orders } = scene();
  const side = { ...center(), id: 'side', state: 'building' }, tiles = new Map([['center', tile], ['side', side]]);
  let steps = 0;
  const stage = tileStaging({ frame: { at: () => 'center', around: () => [{ id: 'center' }, { id: 'side' }] },
    index: { tiles: { center: {}, side: {} } }, tiles, slots: [tile.slot, side.slot], eye: at, reach: 500, fetching: 2,
    gaze: { through: () => work => work(), inView: () => true }, closed: () => false,
    ground: { far() {}, busy: () => false, arrive() {}, queuePieces() {}, firstPlan: fine.first,
      grow() {
        if (++steps !== 2) return;
        assert.equal(orders.length, 1);
        assert.ok(orders[0].early);
        orders[0].answer();
        side.state = 'built';
      },
      details() { assert.equal(sent.length, 0); assert.equal(tile.slot.near.plan.value, undefined); },
      plans: (camera, target, schedule, progress, from, first) => prepare(first),
    } });
  const covered = () => 'panel';
  covered.choosing = () => true;
  assert.equal(await stage.view(camera, at, work => work(), () => {}, at, new AbortController().signal, covered), tile);
  assert.deepEqual(sent, [tile]);
  assert.equal(tile.slot.near.plan.value, orders[0].textures.plan);
  assert.equal(tile.slot.near.planTexel.value, 960 / 2048);
  assert.equal(fine.pictures.length, 12);
  await prepare();
  assert.equal(orders.length, 1);
});

test('양도 중 취소하면 작업자 응답을 기다리지 않고 끝낸다. 같은 칸을 다시 쓴 뒤 늦게 온 답은 버린다', { timeout: 3000 }, async t => {
  await workers(t);
  const { begin, prepare, orders, sent, replace, area } = scene(), turn = new AbortController();
  const first = begin(turn), old = orders[0], waiting = prepare(first);
  await tick();
  assert.equal(sent.length, 0);
  turn.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  replace();
  const next = begin(new AbortController());
  assert.equal(orders[1].textures, old.textures);
  assert.equal(old.current(), false);
  old.answer();
  orders[1].answer();
  await prepare(next);
  assert.deepEqual(sent, [area[0]]);
});

test('같은 번호의 다른 세대, 바뀐 촬영 지점, 선행 실패는 원래 준비 차례를 거친다', async t => {
  await workers(t);
  for (const why of ['generation', 'places', 'error']) {
    const { begin, prepare, orders, area, sent, replace, move } = scene();
    const first = begin(new AbortController());
    if (why === 'generation') replace();
    if (why === 'places') move();
    if (why === 'error') orders[0].reject(new Error('작업자 중단'));
    else orders[0].answer();
    await prepare(first);
    assert.deepEqual(orders.map(each => each.early), [true, false]);
    assert.deepEqual(sent, [area[0]]);
  }
});

test('취소하거나 시야 밖이면 그림을 붙이지 않는다. 먼저 그린 배열은 취소 때 돌려준다', async t => {
  await workers(t);
  const { fine, begin, orders, area: [tile], sent } = scene(), turn = new AbortController();
  assert.equal(fine.first(camera, at, tile, turn.signal, () => false), undefined);
  assert.equal(fine.first({ ...camera, position: { x: 201, z: 0 } }, at, tile, turn.signal, () => true), undefined);
  assert.equal(orders.length, 0);
  begin(turn);
  const { textures, answer } = orders[0], image = new ArrayBuffer(32768);
  textures.buffers = [image];
  answer();
  await tick();
  turn.abort();
  assert.equal(textures.buffers, undefined);
  if (image.transfer) assert.equal(image.byteLength, 0);
  assert.equal(sent.length, 0);
});

test('일곱 층을 처음 연 이름으로 다시 검증한다. 한 층이라도 없으면 선행 요청을 보내지 않는다', async () => {
  const tile = center(), unpacked = [], digest = '0123456789abcdef';
  const layers = Object.fromEntries(tileLayers.map(name => [name, [digest, 1]]));
  tile.names = { layers };
  const { requestFineLayers } = tileRequest('/', { tiles: {} }, {
    shelf: { fetch: () => assert.fail('저장한 층 외에는 요청하지 않는다') },
    unpack: layer => { unpacked.push(layer.digest); return layer.packed.slice(); },
  });
  assert.equal(await requestFineLayers(tile, true), undefined);
  assert.equal(unpacked.length, 0);
  for (const name of tileLayers) tile.packedLayers.set('/tiles/center/' + name + '-' + layerFile(layers[name]), Uint8Array.of(7));
  const input = await requestFineLayers(tile, true);
  assert.equal(input.entry, tile.names);
  assert.deepEqual(unpacked, tileLayers.map(() => digest));
  assert.deepEqual(Object.keys(input.bytes), tileLayers);
});
