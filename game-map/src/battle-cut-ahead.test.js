// 정본: [큰 건물은 미리 잘라 둔다](../../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다)
// 전용 모형이 선 큰 건물 넷을 실제 조각에서 부순다. 자르는 계산은 작업 스레드가 하고, 걸린 조각은 화면에서 한 번에 자른 것과 같아야 한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';

/** 작업 스레드를 대신한다. 답은 `reply` 를 부를 때 온다. 실제 스레드처럼 배열을 넘기고 받는다. */
const threads = [];
globalThis.Worker = class {
  jobs = []; ended = false;
  constructor(url) { this.url = String(url); threads.push(this); }
  postMessage(data, transfer) { this.jobs.push(structuredClone(data, { transfer })); }
  terminate() { this.ended = true; }
  async reply(run) {
    for (const job of this.jobs.splice(0)) {
      if (job.spent) continue;
      const made = run(job);
      this.onmessage({ data: structuredClone({ id: job.id, ...made }, { transfer: [made.buffer] }) });
    }
  }
};
const { battle, seedRandom } = await import('../../verification/cut-alloc/fixture.mjs');
seedRandom();
const site = await battle(), { field, cut, scene } = site;
const { modelTile } = await import('../../verification/cut-alloc/tile.mjs');
const { cutJob } = await import('./battle/cut-job.js');
const { battleWork } = await import('./battle/work.js');
const { walkShown } = await import('./battle/shown.js');
Object.assign(field, { puff() {}, grain() {}, crack() {} });
const falls = [];
field.onCollapse = b => falls.push(b);

const thread = () => threads.find(({ url }) => url.includes('cut-worker'));
const hall = ['평화의전당', '-6_-5', 'gis_buildings/11230000232350:0'];
const sights = [['국회의사당', '-19_3', 'gis_buildings/11560000261600:0'], ['롯데월드몰', '-2_5', 'ngii/B0010000000RHQV16:0'], ['KBS홀', '-19_3', 'gis_buildings/11560000254080:0'], hall];
// 먼저 부숴 절단 칸을 채울 건물들. 한 조각은 한 번만 세운다.
const office = ['한화', '-7_-3', 'gis_buildings/11230000138760:0'], crowdOf = sight => sight === hall ? [office] : [hall, office, sights[sight === sights[1] ? 0 : 1]];
/** 칸이 모자라 거둔 것과 나눠 담은 것의 수. */
const crammed = () => Object.values(cut.cutEvictions()).reduce((sum, count) => sum + count, 0);
const stand = ([, id, key]) => { const made = modelTile(site, id, item => item.id === key); return { ...made, b: made.find(key) }; };
const push = new T.Vector3(1, 0, 0), hit = b => field.beforeCollapse(b, push, new T.Vector3(b.x, b.baseY + 2, b.z));
const reset = () => { field.restoreBuildings(); for (const tile of [...field.tiles.values()]) { field.closeBuildings(tile); field.tiles.delete(tile.id); } };

// 게임과 같은 장면 훑기로 본다. 조각을 직접 켜지 않으므로, 걸려 있지만 그려지지 않는 조각은 빠진다.
const screen = new T.Scene();
screen.add(scene.rubbleGroup);
function drawn(b) {
  walkShown(screen);
  return b.tiers.map(({ grp }) => {
    const box = new T.Box3(), shown = grp.userData.cuts.filter(mesh => mesh.visible && mesh.parent.visible);
    for (const mesh of shown) box.union(mesh.geometry.boundingBox);
    return [shown.reduce((sum, mesh) => sum + mesh.geometry.drawRange.count, 0) / 3, ...box.min, ...box.max];
  });
}
/** 조각의 값과 자리. 거둬진 것이 없으면 두 방법에서 같아야 한다. */
const marks = () => { const { used, hash } = site.shapes(); return `${used} ${hash}`; };
/** 작업 스레드가 실패했다고 답해 화면에서 한 번에 자르게 한다. 앞 방법과 같은 길이다. */
function cutHere(b) {
  hit(b);
  for (const { id } of thread()?.jobs.splice(0) ?? []) if (id) thread().onmessage({ data: { id, error: 'RangeError' } });
  if (!b.group) site.step(1);
}

for (const sight of sights) test(`${sight[0]}: 미리 자른 조각은 그 자리에서 자른 것과 층마다 같고, 다음 장면에서 모두 그려진다`, async t => {
  t.after(reset);
  for (const full of [false, true]) {
    let rows;
    for (const way of ['그 자리에서', '미리']) {
      reset();
      const crowd = full ? crowdOf(sight).map(other => stand(other).b) : [], { b } = stand(sight);
      for (const other of crowd) { cutHere(other); site.step(20); walkShown(screen); }
      const before = crammed();
      if (way === '미리') {
        hit(b);
        site.step(2);
        walkShown(screen);
        assert.ok(!b.group, '조각이 오기 전에 떼어 냈다');
        await thread()?.reply(cutJob);
        for (let i = 0; !b.group && i < 4; i++) { site.step(1); }
      } else cutHere(b);
      assert.ok(b.group, way);
      if (full) assert.ok(crammed() > before, '칸이 차지 않았다');
      const now = { tiers: drawn(b), marks: full ? '' : marks() };
      assert.ok(now.tiers.length > 1 && now.tiers.every(([triangles]) => triangles > 0), `${way}: 벽이 없는 층이 있다 ${JSON.stringify(now.tiers.map(([n]) => n))}`);
      if (rows) assert.deepEqual(now, rows, `${full ? '찬' : '빈'} 칸`); else rows = now;
    }
  }
});

test('부순 장부터 층 묶음을 걸 때까지 화면은 모형을 읽거나 자르지 않는다', async t => {
  t.after(reset);
  const { b } = stand(hall), work = battleWork(), { open } = work;
  let opened = 0;
  t.after(() => { work.open = open; });
  work.open = () => { opened++; return open(); };
  falls.length = 0;
  hit(b);
  site.step(1);
  await thread()?.reply(cutJob);
  for (let i = 0; !b.group && i < 4; i++) site.step(1);
  assert.equal(opened, 0, `화면에서 ${opened}번 잘랐다`);
  assert.ok(!b.model?.length, '모형을 화면에서 읽었다');
  assert.equal(falls.length, 0, '떼어 낸 장에 무너졌다');
  site.step(1);
  assert.ok(falls.length === 1 && falls[0] === b);
  assert.ok(drawn(b).every(([triangles]) => triangles > 0));
});

test('조각이 제때 오지 않거나 스레드가 실패하면 그 자리에서 자르고, 늦게 온 조각은 버린다', async t => {
  t.after(reset);
  const { b } = stand(hall);
  hit(b);
  let steps = 0;
  while (!b.group && steps < 120) { site.step(1); steps++; }
  assert.ok(steps > 6 && steps <= 32, `${steps}장`);
  const whole = drawn(b), { late } = field.cutsAhead();
  assert.ok(late > 0);
  await thread().reply(cutJob);
  assert.ok(!b.ahead);
  assert.deepEqual(drawn(b), whole);
  assert.equal(field.cutsAhead().held, 0);
  reset();
  site.step(1);
  const again = stand(hall).b;
  hit(again);
  thread().onmessage({ data: { id: thread().jobs.findLast(job => job.id).id, error: 'RangeError' } });
  site.step(1);
  assert.ok(again.group, '실패를 받고도 기다렸다');
  assert.deepEqual(drawn(again), whole);
});

test('45m 안에 들면 맞기 전에 맡기고, 맞은 장에 바로 떼어 낸다', async t => {
  t.after(() => { reset(); Object.assign(site.tank.position, { x: 0, z: 0 }); });
  const { b } = stand(hall), jobs = thread().jobs.length;
  Object.assign(site.tank.position, { x: b.x + b.w / 2 + 30, z: b.z });
  site.step(13);
  assert.ok(thread().jobs.length > jobs && b.ahead, '맡기지 않았다');
  site.step(30);
  assert.equal(thread().jobs.length, jobs + 1, '같은 건물을 두 번 맡겼다');
  await thread().reply(cutJob);
  assert.ok(field.cutsAhead().held > 1e6);
  hit(b);
  assert.ok(b.group, '맞은 장에 떼어 내지 않았다');
  assert.ok(drawn(b).every(([triangles]) => triangles > 0));
  assert.equal(field.cutsAhead().held, 0, '걸고 난 자리를 돌려주지 않았다');
});

test('전차가 지나친 건물의 조각은 버리고, 다시 다가오면 다시 맡긴다', async t => {
  t.after(() => { reset(); Object.assign(site.tank.position, { x: 0, z: 0 }); });
  const { b } = stand(hall), near = { x: b.x + b.w / 2 + 30, z: b.z };
  Object.assign(site.tank.position, near);
  site.step(13);
  await thread().reply(cutJob);
  assert.ok(b.ahead.made);
  Object.assign(site.tank.position, { x: near.x + 400, z: b.z });
  site.step(13);
  assert.ok(!b.ahead);
  assert.equal(field.cutsAhead().held, 0);
  Object.assign(site.tank.position, near);
  site.step(13);
  assert.ok(b.ahead && !b.ahead.made);
});

test('낮은 큰 건물을 옆으로 미끄러지며 밀어도 다시 맡기느라 미뤄지지 않는다', async t => {
  t.after(reset);
  const { b } = stand(hall);
  Object.assign(b, { h: 12, isTall: false });
  // 모형의 높이는 스레드가 돌려준다. 여기서는 낮은 채로 두고 맡긴 횟수만 센다.
  const before = field.cutsAhead().asked;
  for (let i = 0; i < 8; i++) { b.push = [Math.cos(i / 9), Math.sin(i / 9)]; field.part(b); site.step(1); }
  assert.equal(field.cutsAhead().asked, before + 1);
  assert.ok(!b.group);
  await thread().reply(cutJob);
  field.part(b);
  assert.ok(b.group);
});

test('맡긴 건물의 조각이 닫히거나 도시를 복구하면 온 답을 버린다', async t => {
  t.after(reset);
  for (const way of ['닫기', '복구']) {
    const { b, tile } = stand(hall);
    hit(b);
    if (way === '닫기') { b.state = 'intact'; field.restoreBuildings(); hit(b); field.closeBuildings(tile); field.tiles.delete(tile.id); } else field.restoreBuildings();
    await thread().reply(cutJob);
    assert.ok(!b.ahead, way);
    assert.equal(field.cutsAhead().held, 0, way);
    assert.equal(field.cutsAhead().waiting, 0, way);
    reset();
  }
});

// 7a29457e2 에는 전투를 나갈 때 놓는 길이 없어 field.clearCuts 에서 실패한다.
test('전투를 나가면 잘라 둔 조각을 놓고, 스레드에 남은 일의 답도 버린다', async t => {
  t.after(() => { reset(); Object.assign(site.tank.position, { x: 0, z: 0 }); });
  const { b } = stand(hall);
  Object.assign(site.tank.position, { x: b.x + b.w / 2 + 30, z: b.z });
  site.step(13);
  await thread().reply(cutJob);
  const { buffer } = b.ahead.made;
  assert.ok(buffer.byteLength > 1e6);
  field.clearCuts();
  assert.ok(!b.ahead && b.model === undefined);
  assert.equal(field.cutsAhead().held, 0);
  assert.equal(buffer.byteLength, 0, '자리를 바로 놓지 않았다');
  // 무너지는 중에 나갔다. 늦게 온 답은 쌓이지 않고, 돌아오면 다시 맡겨 마저 무너진다.
  hit(b);
  field.clearCuts();
  await thread().reply(cutJob);
  assert.equal(field.cutsAhead().held, 0);
  site.step(1);
  assert.ok(!b.group && b.ahead, '돌아와서 다시 맡기지 않았다');
  await thread().reply(cutJob);
  site.step(1);
  assert.ok(b.group);
  assert.ok(drawn(b).every(([triangles]) => triangles > 0));
});

// 7a29457e2 는 무너진 채의 수만큼 한꺼번에 맡겨 첫 확인에서 실패한다.
test('큰 건물 다섯 채가 한꺼번에 무너져도 세 채씩만 맡기고 모두 떼어 낸다', async t => {
  t.after(reset);
  const river = [sights[0][2], sights[2][2]], { find } = modelTile(site, '-19_3', item => river.includes(item.id));
  const large = [...river.map(key => find(key)), ...[sights[1], office, hall].map(sight => stand(sight).b)], { asked } = field.cutsAhead();
  for (const b of large) hit(b);
  assert.equal(field.cutsAhead().asked - asked, 3);
  const parted = new Set();
  for (let i = 0; parted.size < 5 && i < 40; i++) {
    await thread().reply(cutJob);
    const { waiting, shelf } = field.cutsAhead();
    assert.ok(waiting + shelf <= 3, `${waiting + shelf}채`);
    site.step(1);
    for (const b of large) if (b.group) parted.add(b);
  }
  assert.equal(parted.size, 5);
  assert.equal(field.cutsAhead().held, 0);
});

// 7a29457e2 는 GPU에만 있는 배열을 바로 읽어, 휴대폰에서 페이지가 GPU를 기다린다. 첫 확인에서 실패한다.
test('배열이 GPU에만 있으면 읽을 자리로 다 옮겨진 뒤에 넘긴다', async t => {
  t.after(reset);
  const { b, tile } = stand(hall), { attributes: { position } } = tile.owned.get(b.item.id)[0].mesh.geometry;
  let moved = false;
  position.ahead = () => moved;
  thread().jobs.length = 0;
  hit(b);
  site.step(2);
  assert.equal(thread().jobs.length, 0, '옮겨지기 전에 읽었다');
  moved = true;
  site.step(1);
  assert.equal(thread().jobs.length, 1);
  await thread().reply(cutJob);
  site.step(1);
  assert.ok(b.group);
});

// 옮겨지기를 기다리던 건물이 맡긴 목록에 남으면 한 번에 한 채만 미리 맡기는 규칙에 걸려 뒤의 건물을 하나도 맡기지 못한다. 7a29457e2 는 기다리지 않고 바로 넘겨 첫 확인에서 실패한다.
test('배열이 옮겨지기 전에 전차가 지나치면 맡긴 것에서 뺀다', t => {
  t.after(() => { reset(); Object.assign(site.tank.position, { x: 0, z: 0 }); });
  const { b, tile } = stand(hall), near = { x: b.x + b.w / 2 + 30, z: b.z }, { attributes: { position } } = tile.owned.get(b.item.id)[0].mesh.geometry;
  position.ahead = () => false;
  thread().jobs.length = 0;
  Object.assign(site.tank.position, near);
  site.step(13);
  assert.deepEqual([thread().jobs.length, field.cutsAhead().waiting], [0, 1]);
  Object.assign(site.tank.position, { x: near.x + 400, z: b.z });
  site.step(13);
  assert.equal(field.cutsAhead().waiting, 0);
  assert.ok(!b.ahead);
});

test('반정밀도 실수를 three.js 와 같은 값으로 적는다', async () => {
  const { toHalf } = await import('./battle/cut-job.js'), { toHalfFloat } = T.DataUtils;
  for (let i = 0; i < 65536; i++) { const value = T.DataUtils.fromHalfFloat(i); if (Number.isFinite(value)) assert.equal(toHalf(value), toHalfFloat(value), String(value)); }
  for (let i = -40; i < 16; i++) for (const k of [1, 1.0004, 1.37, 1.9999, -1.2]) assert.equal(toHalf(k * 2 ** i), toHalfFloat(k * 2 ** i), `${k} * 2^${i}`);
});

test('작업 스레드는 절단 칸의 크기를 나누는 상자를 적는다', async () => {
  const { boxStep } = await import('./battle/cut-job.js');
  for (const [kind, room] of cut.stock) if (kind === 'detail') assert.equal(room % boxStep, 0, String(room));
});

test('작업 스레드는 로딩에서 데운 상자를 보내고, 화면은 그것을 한 번 걸었다가 되돌린다', async t => {
  t.after(() => { delete globalThis.self; reset(); });
  const sent = [];
  globalThis.self = { postMessage: (data, transfer) => sent.push(structuredClone(data, { transfer })) };
  await import('./battle/cut-worker.js');
  const [{ ready }] = sent.splice(0);
  assert.ok(ready.rows.length > 0 && ready.rows.every(row => row.count > 0));
  thread().onmessage({ data: { ready } });
  await field.cutsReady;
  const ring = [[0, 0], [14, 0], [14, 12], [0, 12]];
  const { houses: [b] } = site.open('plain', [{ id: 'plain:0', ring, holes: [], heightM: 21, floors: 6, use: '공동주택', baseY: 0 }]);
  const active = () => field.cutCounts().reduce((sum, bin) => sum + bin.active, 0), before = active(), { h, isTall } = b;
  const hung = new Set();
  for (const row of ready.rows) { const { count } = row; Object.defineProperty(row, 'count', { get() { hung.add(row); return count; } }); }
  field.rehearseCut(b.x, b.z);
  field.finishRuins();
  assert.ok(hung.size > 0, '데운 상자를 걸지 않았다');
  assert.ok(!b.group && b.h === h && b.isTall === isTall && b.state === 'intact');
  assert.equal(active(), before, '칸을 돌려주지 않았다');
  // 일을 받으면 같은 계산의 답을, 못 풀면 까닭을 보낸다.
  const { b: big } = stand(hall);
  hit(big);
  const job = thread().jobs.splice(0).find(each => each.id), made = cutJob(job);
  globalThis.self.onmessage({ data: job });
  assert.equal(sent[0].id, job.id);
  assert.deepEqual(sent[0].rows, made.rows);
  assert.ok(Buffer.from(sent[0].buffer).equals(Buffer.from(made.buffer)));
  globalThis.self.onmessage({ data: { id: 7, parts: null } });
  assert.ok(sent[1].id === 7 && sent[1].error);
});
