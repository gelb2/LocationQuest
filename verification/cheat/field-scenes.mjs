// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 고가역의 위와 밑, 비켜서는 보행자, 무전의 시작과 끝, 전투에서 나온 뒤의 방문 기록과 다시 투입하기, 탐색에서 투입할 때의 로딩 막과 셰이더를 본다.
import assert from 'node:assert/strict';
import { measureEffects } from './sound.mjs';
import { waitForFlight } from './argos-loop.mjs';

// 2호선 당산역. 승강장이 차도 위를 지나간다(지도 조각 -20_2).
const station = [126.90264, 37.53484], tile = '-20_2';
const fighting = () => Boolean(document.body.dataset.battle) && window.__battle?.field.ready && window.__battle.field.clock > 1;

/** 브라우저 안에서 돈다. 고가 위의 역 토막 가운데 밑으로 곧게 42m 를 갈 수 있는 자리와, 그 역의 선로를 따라 갈 자리를 고른다. */
export function railWays(id) {
  const { field } = window.__battle, home = field.tiles.get(id), halts = (home?.halts ?? []).filter(b => b.over && b.state === 'intact');
  const columns = [...field.tiles.values()].flatMap(each => (each.piers ?? []).flatMap(pier => pier.columns)).filter(each => !each.inRoad && each.state !== 'ruined');
  const open = (x, z) => field.ready2(x, z) && field.water(x, z) !== 1 && !columns.some(each => Math.hypot(each.x - x, each.z - z) < each.r + 6.8)
    && !field.near(x, z, 9).some(b => !b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) < 7);
  let under, above;
  for (const b of halts) {
    if (b.baseY - field.land(b.x, b.z) < 4.5) continue;
    for (let turn = 0; turn < 16 && !under; turn++) {
      const yaw = turn * Math.PI / 8, line = Array.from({ length: 15 }, (_, i) => [b.x + Math.sin(yaw) * (i - 7) * 3, b.z + Math.cos(yaw) * (i - 7) * 3]);
      if (line.every(([x, z], i) => open(x, z) && (!i || Math.abs(field.land(x, z) - field.land(...line[i - 1])) < .6))) under = { halt: b.id, high: b.baseY - field.land(b.x, b.z), at: line[0], yaw };
    }
    if (under) break;
  }
  for (const { strip, spans } of home?.decks ?? []) if (strip?.rail && !above) for (let i = 0; i < spans.length - 1; i++) {
    const [a, b] = [spans[i], spans[i + 1]];
    if (a.state !== 'intact' || b.state !== 'intact' || !halts.some(each => field.gap(a, each.x, each.z) < .3)) continue;
    const top = a.topAt(a.x, a.z);
    if (top - field.land(a.x, a.z) < 4.5) continue;
    above = { at: [a.x, a.z], y: top, yaw: Math.atan2(b.x - a.x, b.z - a.z), high: top - field.land(a.x, a.z) };
    break;
  }
  return { halts: halts.length, under, above };
}

/** 브라우저 안에서 돈다. 전차를 놓고, 그 자리에서 간 거리와 땅에서 잰 높이를 화면마다 적는다. */
export function follow({ at, y, yaw, halt }) {
  const battle = window.__battle, { field, tankRoot } = battle;
  battle.position({ at, y, yaw });
  const ride = window.ride = { metres: 0, low: Infinity, high: -Infinity, under: 0, pushed: 0, frames: 0 };
  const roof = halt && [...field.tiles.values()].flatMap(each => each.halts ?? []).find(b => b.id === halt && field.gap(b, ...at) < 60);
  (function look() {
    if (window.ride !== ride) return;
    const { x, y: height, z } = tankRoot.position, lift = height - field.land(x, z);
    ride.metres = (x - at[0]) * Math.sin(yaw) + (z - at[1]) * Math.cos(yaw);
    ride.low = Math.min(ride.low, lift); ride.high = Math.max(ride.high, lift); ride.frames++;
    if (roof) { if (field.gap(roof, x, z) === 0) ride.under++; ride.pushed = roof.pushed; ride.roof = roof.state; }
    requestAnimationFrame(look);
  })();
}

async function ride(page, way, metres) {
  await page.evaluate(follow, way);
  await page.keyboard.down('KeyW');
  try { await page.waitForFunction(far => window.ride.metres > far, metres, { timeout: 30000 }); }
  catch { /* 못 간 거리는 아래 판정에 적힌다 */ }
  finally { await page.keyboard.up('KeyW'); }
  return page.evaluate(() => window.ride);
}

/** 브라우저 안에서 돈다. 걷는 사람은 지도 전체를 한 묶음으로 그린다(world-real/tile-crowd.js). 자리 번호는 장마다 바뀌므로 그린 자리만 읽는다.
 * 그 묶음이 없는 빌드에서는 아무것도 돌려주지 않는다. */
export function readWalkers() {
  let crowd;
  window.__battle.scene.traverse(mesh => { if (mesh.isBatchedMesh && mesh.name === 'Walkers') crowd = mesh; });
  if (!crowd) return undefined;
  const drawn = [], cells = crowd.matrixWorld.clone();
  if (crowd.visible) for (let i = 0; i < crowd.instanceCount; i++) if (crowd.getVisibleAt(i)) {
    const { elements } = crowd.getMatrixAt(i, cells) ?? cells;
    drawn.push([elements[12], elements[14]]);
  }
  return drawn;
}

/** 브라우저 안에서 돈다. 화면에 있는 사람 옆 5m 에서 전차를 놓을 만한 자리를 가까운 것부터 고른다. */
export function walkerSpots(people) {
  const { field, tankRoot: { position: { x, z } } } = window.__battle, spots = [];
  const open = (a, b) => field.ready2(a, b) && !field.water(a, b) && !field.near(a, b, 9).some(each => !each.isDeck && !each.over && each.state === 'intact' && field.gap(each, a, b) < 7);
  for (const [px, pz] of people.toSorted((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))) {
    if (spots.some(({ at }) => Math.hypot(at[0] - px, at[1] - pz) < 25)) continue;
    for (let turn = 0; turn < 16; turn++) {
      const yaw = turn * Math.PI / 8, at = [px + Math.sin(yaw) * 5, pz + Math.cos(yaw) * 5];
      if (open(...at)) { spots.push({ at, yaw, person: [px, pz] }); break; }
    }
    if (spots.length === 4) break;
  }
  return spots;
}

/** 전차 가운데에서 가장 가까운 사람까지의 거리와, 물러선 사람이 서는 12~27m 안의 수. */
export function walkersAway(people, [x, z]) {
  const away = people.map(([a, b]) => Math.hypot(a - x, b - z));
  return { drawn: away.length, nearest: away.length ? Math.min(...away) : null, around: away.filter(each => each > 11 && each < 27).length };
}

/** 걷는 사람이 없는 빌드면 `없음`을 적는다. 전체 검증(run.py)은 이것을 통과로 세지 않는다. */
async function watchWalkers(page) {
  if (!await page.evaluate(readWalkers)) return '없음';
  const seen = async () => { const people = await page.evaluate(readWalkers); return people.length ? page.evaluate(walkerSpots, people) : []; };
  let spots = [];
  for (let tries = 0; tries < 40 && !spots.length; tries++) { spots = await seen(); if (!spots.length) await page.waitForTimeout(1000); }
  const looks = [];
  for (const { at, yaw, person } of spots) {
    await page.evaluate(spot => window.__battle.position(spot), { at, yaw });
    await page.waitForTimeout(1000);
    const [people, tank] = await Promise.all([page.evaluate(readWalkers), page.evaluate(() => { const { x, z } = window.__battle.tankRoot.position; return [x, z]; })]);
    looks.push({ before: Math.hypot(tank[0] - person[0], tank[1] - person[1]), ...walkersAway(people, tank) });
    // 물러선 자리가 건물 안이면 그 사람은 그리지 않는다. 비켜선 사람이 보이는 자리까지 옮겨 본다.
    if (looks.at(-1).around) break;
  }
  return { looks };
}

export function checkRails({ under, above, people, radio }) {
  assert.ok(under.metres > 38 && under.under > 0, '고가역 밑을 지나가지 못함 ' + under.metres.toFixed(1) + 'm');
  assert.ok(under.high < 1.5 && !under.pushed, '고가역 밑에서 역에 막히거나 위로 올라감');
  assert.ok(above.metres > 15 && above.low > 3, '고가 선로 위에서 떨어지거나 멈춤');
  if (people !== '없음') {
    assert.ok(people.looks.length, '전차를 놓을 만한 보행자가 없음');
    assert.ok(people.looks.every(look => look.before < 7 && (look.nearest === null || look.nearest > 7)) && people.looks.at(-1).around > 0, '보행자가 전차에서 비키지 않음');
  }
  assert.ok(radio.open > 0 && radio.close > 0, '무전의 시작음과 끝음이 나지 않음');
}

async function rails({ page, start, record, capture }) {
  await start('/game-map/index.html?city=seoul&view=3d&battle=1&debug&light=day&seed=2&at=' + station[1] + ',' + station[0]);
  await page.waitForFunction(fighting, null, { timeout: 90000 });
  // 전투는 가장 가까운 구역의 출발 자리에서 열린다. 자동 주행을 끄고 역 옆으로 옮겨 조각이 열리기를 기다린다.
  const begun = await page.evaluate(lngLat => {
    const { field, tankRoot, world, position } = window.__battle, { x, z } = tankRoot.position, at = world.frame.point(...lngLat);
    field.lockDrive(true);
    position({ at, yaw: 0 });
    return { from: [x, z], at };
  }, station);
  const opened = await page.waitForFunction(({ id, at }) => window.__battle.field.tiles.get(id)?.halts?.length && window.__battle.field.ready2(...at), { id: tile, at: begun.at }, { timeout: 60000 }).then(() => true, () => false);
  record('역까지 옮기기', { ...begun, opened, tiles: await page.evaluate(() => [...window.__battle.field.tiles.values()].map(({ id, state, halts }) => [id, state, halts?.length ?? 0])) });
  assert.ok(opened, '역이 있는 조각이 열리지 않음');
  const ways = await page.evaluate(railWays, tile);
  record('고가역에서 고른 자리', ways);
  assert.ok(ways.under && ways.above, '고가역에서 지나갈 자리를 찾지 못함');
  const under = await ride(page, ways.under, 38);
  record('고가역 밑으로 지나가기', under);
  await capture('under');
  const above = await ride(page, ways.above, 15);
  record('고가 선로 위로 달리기', above);
  await capture('above');
  const people = await watchWalkers(page);
  record('비켜선 보행자', people);
  await capture('people');
  // 방송이 끝나야 끝음이 난다. 4배로 돌려 기다리는 시간을 줄인다.
  await page.evaluate(() => { window.__battle.rate = 4; });
  const heard = () => { const { sounds } = window.__battle.audioInventory(); return { open: sounds.RadioSquelch_open?.played ?? 0, close: sounds.RadioSquelch_close?.played ?? 0 }; };
  await page.waitForFunction(() => { const { sounds } = window.__battle.audioInventory(); return sounds.RadioSquelch_open?.played && sounds.RadioSquelch_close?.played; }, null, { timeout: 90000 }).catch(() => {});
  const radio = await page.evaluate(heard);
  record('무전의 시작음과 끝음', radio);
  assert.deepEqual(await page.evaluate(() => window.__battle.field.stats.errors), []);
  checkRails({ under, above, people, radio });
}

export function checkReturn({ first, out, back, again }) {
  assert.ok(!out.battle && !out.address, '전투에서 나온 주소에 전투가 남음');
  assert.ok(!back.battle && !back.address && back.clock === out.clock, '뒤로 가기로 전투가 되살아남');
  assert.ok(again.same && again.clock > first.clock && again.shots > first.shots, '다시 투입한 전투가 이어지지 않음');
  assert.ok(Math.abs(again.lift) < 1.5 && !again.queue, '다시 투입한 전차의 높이나 남은 예약 사격이 틀림');
  assert.deepEqual(again.errors, []);
}

async function comeBack({ page, start, record, capture }) {
  await start('/?debug&seed=2');
  await waitForFlight(page);
  await page.locator('[data-entry=explore]').first().click();
  await page.waitForFunction(() => !document.body.hasAttribute('data-boot') && document.querySelector('#mode-switch')?.checkVisibility(), null, { timeout: 90000 });
  // 전투 화면의 단추는 포인터를 움직여야 나온다.
  const press = async selector => { await page.mouse.move(600 + Math.random() * 40, 400); await page.locator(selector).click(); };
  const deploy = async () => {
    await press('#mode-switch');
    await page.locator('.argos-operation[open] [data-go]:enabled').click();
    await page.waitForFunction(() => document.body.hasAttribute('data-battle') && window.__battle?.field.ready, null, { timeout: 90000 });
  };
  const leave = async () => {
    await press('#mode-switch');
    const report = page.locator('#battle-debrief[data-modal] footer button:last-child');
    await page.waitForFunction(() => !document.body.hasAttribute('data-battle') || document.querySelector('#battle-debrief[data-modal]')?.checkVisibility());
    if (await report.isVisible()) await report.click();
    await page.waitForFunction(() => !document.body.hasAttribute('data-battle') && !document.querySelector('#mode-switch[aria-busy=true]'), null, { timeout: 60000 });
  };
  const now = () => page.evaluate(() => ({ battle: document.body.hasAttribute('data-battle'), address: new URLSearchParams(location.search).has('battle'),
    clock: window.__battle?.field.clock, entries: history.length }));
  const fight = async seconds => {
    const from = await page.evaluate(() => window.__battle.field.clock);
    await page.waitForFunction(until => window.__battle.field.clock > until && Object.values(window.__battle.field.report().shots).some(Boolean), from + seconds, { timeout: 90000 });
    return page.evaluate(() => {
      const { field, tankRoot: { position: { x, y, z } } } = window.__battle;
      return { clock: field.clock, shots: Object.values(field.report().shots).reduce((sum, n) => sum + n, 0), lift: y - field.height(x, z, y), errors: [...field.stats.errors].map(String), same: window.firstBattle === window.__battle };
    });
  };
  await deploy();
  await page.evaluate(() => { window.firstBattle = window.__battle; });
  const first = await fight(8);
  record('첫 투입', first);
  await leave();
  const out = { ...await now(), queue: await page.evaluate(() => window.__battle.field.queue.length) };
  record('전투에서 나옴', out);
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForTimeout(4000);
  const back = await now();
  record('뒤로 가기', back);
  await capture('back');
  assert.ok(!back.battle, '뒤로 가기로 전투가 되살아남');
  await deploy();
  const again = { ...await fight(8), queue: out.queue };
  record('다시 투입', again);
  const sound = await page.evaluate(measureEffects);
  record('다시 투입한 전투의 효과음', sound);
  await capture('again');
  assert.ok(sound.nonSilent >= 3 && sound.peak > .001, '다시 투입한 전투에서 효과음이 나지 않음');
  checkReturn({ first, out, back, again });
}

/** 브라우저 안에서 돈다. 투입하는 동안 로딩 막이 보이면 그때의 문구를 적는다. 페이지를 새로 열면 이 목록도 사라진다. */
export function watchCurtain() {
  const seen = window.curtains = [];
  const look = () => { for (const screen of document.querySelectorAll('#boot')) if (screen.checkVisibility()) { const said = screen.querySelector('.boot-phase')?.textContent ?? ''; if (seen.at(-1) !== said) seen.push(said); } };
  look();
  new MutationObserver(look).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}

export const shaderFault = /Shader Error|셰이더|컴파일할 수 없/i;

export function checkDeploy({ reloaded, curtains, shaders, clock }) {
  assert.deepEqual(shaders, [], '셰이더 오류가 남');
  assert.ok(!reloaded, '투입하며 페이지를 새로 엶');
  assert.deepEqual(curtains, [], '투입할 때 로딩 막이 다시 뜸');
  assert.ok(clock > 1, '투입한 전투가 시작하지 않음');
}

/** 로딩 막은 터치 기기에서만 덮는다. 휴대폰 가로 화면으로 탐색을 바로 열고 투입한다. */
async function deployFromExplore({ page, start, record, capture }) {
  const shaders = [];
  page.on('console', line => { if (shaderFault.test(line.text())) shaders.push(line.text().slice(0, 300)); });
  await start('/game-map/index.html?city=seoul&view=3d&debug&light=day&seed=2');
  await page.waitForFunction(() => document.querySelector('#mode-switch')?.checkVisibility() && !document.body.hasAttribute('data-boot') && ![...document.querySelectorAll('#boot')].some(screen => screen.checkVisibility()), null, { timeout: 120000 });
  record('탐색이 열림', { touch: await page.evaluate(() => matchMedia('(pointer: coarse)').matches), shaders: [...shaders] });
  await capture('explore');
  await page.evaluate(watchCurtain);
  await page.locator('#mode-switch').click();
  await page.locator('.argos-operation[open] [data-go]:enabled').click();
  await page.waitForFunction(fighting, null, { timeout: 90000 });
  const deployed = await page.evaluate(() => ({ reloaded: !window.curtains, curtains: window.curtains ?? [], clock: window.__battle.field.clock }));
  record('탐색에서 투입', { ...deployed, shaders });
  await capture('battle');
  checkDeploy({ ...deployed, shaders });
}

export const deployScenes = { id: 'deploy', title: '휴대폰 가로 화면의 탐색에서 바로 투입', conditions: { width: 844, height: 390, touch: true, seed: 2, rate: 1 }, run: deployFromExplore };
export const railScenes = { id: 'rails', title: '고가역 위와 밑, 비켜서는 보행자와 무전음', conditions: { width: 1280, height: 800, seed: 2, rate: 1 }, run: rails };
export const returnScenes = { id: 'return', title: '전투에서 나와 뒤로 가기와 다시 투입', conditions: { width: 1280, height: 800, seed: 2, rate: 1 }, run: comeBack };
