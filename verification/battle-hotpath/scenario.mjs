// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
import assert from 'node:assert/strict';
import { chooseBattle, daylight, homeReady, turnClock } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';

export const address = '/game-map/home.html?debug&seed=2';
/** 작전 지도에서 고를 남부순환로 출발점 [위도, 경도]. 공용 지도 -18_8 조각의 봉림교 중심까지 약 84m다. */
export const origin = [37.483637, 126.925526];

// Playwright가 이 함수를 문서로 보낸다. 대상은 조각에 실제로 연결된 원본만 보관한다.
function selectSite() {
  const battle = window.__battle;
  const { field, tankRoot } = battle;
  if (!field.ready || !field.driveLocked() || !field.driven() || !field.stats.spawned) return false;
  const { x, z } = tankRoot.position;
  const built = tile => tile?.state === 'built' && !tile.arriving && field.tiles.get(tile.id) === tile;
  const distance = object => Math.hypot(object.x - x, object.z - z);
  let house, deck;
  for (const b of field.near(x, z, 145)) {
    if (b.isDeck || !b.key || !b.item || b.lasting || b.state !== 'intact' || !built(b.tile)) continue;
    if (distance(b) <= 145 && (!house || distance(b) < distance(house))) house = b;
  }
  for (const tile of field.tiles.values()) {
    if (!built(tile)) continue;
    for (const bridge of tile.decks ?? []) {
      if (!bridge.deck?.crossesWater || bridge.deck.role !== 'official_deck_outline') continue;
      for (const b of bridge.spans) {
        if (!b.isDeck || b.bridge !== bridge || b.lasting || b.state !== 'intact' || distance(b) > 220) continue;
        if (!deck || distance(b) < distance(deck)) deck = b;
      }
    }
  }
  if (!house || !deck) return false;
  const site = {
    house: { tile: house.tile.id, id: house.item.id, key: house.key, x: house.x, z: house.z, distance: distance(house) },
    deck: { tile: deck.bridge.tile.id, id: deck.bridge.deck.id, name: deck.name, part: deck.part, x: deck.x, z: deck.z, distance: distance(deck) },
  };
  window.hotpathSite = { battle, house, deck, site };
  return { ...site, seed: field.seed, clock: field.clock, tick: field.tick, locked: true, x, z };
}

/** 연 첫 화면에서 출발점을 골라 투입하고, 낮으로 시계를 돌린 뒤 잴 건물과 다리를 고른다. */
export async function prepareScenario(page) {
  await homeReady(page, { timeout: 120000 });
  await page.evaluate(skipOpening);
  await chooseBattle(page, { origin, wait: { timeout: 120000 } });
  await turnClock(page, daylight);
  await page.waitForFunction(() => window.__battle?.field.ready && window.__battle.field.clock > 0 &&
    document.querySelector('#overlay')?.hidden, null, { timeout: 120000 });
  // 직접 조종 확정은 설정 변경이므로 전투 측정 전에 끝낸다. Shift 입력은 음향 잠금을 푼다.
  await page.evaluate(() => window.__battle.field.lockDrive(true));
  await page.keyboard.press('Shift');
  // 워밍업의 종료 기준은 시간이나 메모리 값이 아닌 출발점에 실제로 요청한 조각의 조립·업로드 완료다.
  await page.waitForFunction(() => {
    const { field, world } = window.__battle;
    return !world.growingTiles && !world.roadPending && field.tiles.size > 0 &&
      [...field.tiles.values()].every(tile => tile.state === 'built' && !tile.arriving && !tile.resumed?.length);
  }, null, { timeout: 60000, polling: 200 });
  const handle = await page.waitForFunction(selectSite, null, { timeout: 45000, polling: 200 });
  try {
    const site = await handle.jsonValue();
    assert.equal(site.seed, 2);
    return site;
  } finally { await handle.dispose(); }
}

// 모형을 만들거나 수치에 대입하지 않는다. 탄약·격파·붕괴는 전투 모듈에서 처리한다.
async function run(seconds) {
  const { battle, house, deck, site } = window.hotpathSite;
  const { game, field, renderer } = battle;
  const stats = field.stats;
  const total = values => Object.values(values).reduce((sum, n) => sum + n, 0);
  const before = {
    shots: { ...stats.shots }, kills: total(stats.kills), spawned: total(stats.spawned),
    buildings: stats.buildings, decks: stats.decks, tick: field.tick, frame: renderer.info.render.frame, clock: field.clock,
  };
  const tickets = { house: { ...site.house, before: house.state }, deck: { ...site.deck, before: deck.state }, enemies: [] };
  const began = performance.now();
  const check = () => {
    if (window.__battle !== battle || !field.ready || !field.driveLocked() || !field.driven() ||
        (battle.rate ?? 1) !== 1 || (battle.hudRate ?? 1) !== 1 || document.hidden) throw Error('전투 교체·잠금 해제·배속·비활성');
  };
  check();
  if (house.state !== 'intact' || deck.state !== 'intact' || deck.lasting || house.tile.state !== 'built' ||
      deck.bridge.tile.state !== 'built') throw Error('측정 시작 전에 파괴 대상이 바뀌었습니다.');
  let nextShot = 0, nextPod = .25, nextHit = .6, fired = 0, firstShot, lastShot;
  let longestGap = 0, direct = 0;
  await new Promise((resolve, reject) => {
    let raf;
    const timeout = setTimeout(() => {
      cancelAnimationFrame(raf);
      reject(Error('전투 시계 또는 화면 정지'));
    }, (seconds + 25) * 1000);
    function tick() {
      try {
        check();
        const at = field.clock - before.clock;
        if (performance.now() - began >= seconds * 1000 && at >= 30) {
          clearTimeout(timeout);
          resolve();
          return;
        }
        if (at >= nextShot) {
          const n = stats.shots.main ?? 0;
          game.fireMainBarrel(fired % 3);
          if (stats.shots.main !== n + 1) throw Error('실제 주포 발사 누락');
          longestGap = Math.max(longestGap, at - (lastShot ?? 0));
          firstShot ??= at;
          lastShot = at;
          fired++;
          nextShot = at + .22;
        }
        if (at >= nextPod) {
          game.fireTurretMissilePod();
          nextPod = at + 1;
        }
        if (at >= nextHit) {
          // 웨이브가 생성한 실제 적에게만 피해를 준다. 자동 포격의 전과는 별도로 집계한다.
          const enemy = game.enemies.find(e => e.alive && e.hp > 0 && Number.isFinite(e.hp));
          if (enemy) {
            const { id, kind, name, hp } = enemy;
            game.damageEnemy(enemy, hp + 1, enemy.root.position);
            if (enemy.alive || enemy.hp > 0) throw Error('격파 처리 실패 ' + id);
            tickets.enemies.push({ id, kind, name, hp, at });
            direct++;
          }
          nextHit = at + .55;
        }
        if (at >= 2 && tickets.house.at === undefined) {
          tickets.house.at = at;
          tickets.house.method = house.state === 'intact' ? 'collapseBuilding' : 'combat';
          if (house.state === 'intact') game.collapseBuilding(house);
        }
        if (at >= 5 && tickets.deck.at === undefined) {
          tickets.deck.at = at;
          tickets.deck.method = deck.state === 'intact' ? 'collapseBuilding' : 'combat';
          if (deck.state === 'intact') game.collapseBuilding(deck);
        }
        raf = requestAnimationFrame(tick);
      } catch (error) { clearTimeout(timeout); reject(error); }
    }
    raf = requestAnimationFrame(tick);
  });
  const elapsed = field.clock - before.clock;
  tickets.house.after = house.state;
  tickets.house.fallen = battle.hooks.fallen.get(site.house.tile)?.has(site.house.id) === true;
  tickets.deck.after = deck.state;
  tickets.deck.split = deck.bridge.split;
  tickets.deck.landed = deck.halves.filter(half => half.slab && field.slabs.includes(half.slab)).length;
  const byShot = Object.fromEntries(Object.entries(stats.shots).map(([name, n]) => [name, n - (before.shots[name] ?? 0)]));
  return {
    durationMs: performance.now() - began, seconds: elapsed, frames: renderer.info.render.frame - before.frame,
    ticks: field.tick - before.tick, shots: total(byShot), main: byShot.main ?? 0, missiles: byShot.podMissile ?? 0, byShot,
    fired, firstShot, lastShot, longestGap: Math.max(longestGap, elapsed - (lastShot ?? 0)),
    spawned: total(stats.spawned) - before.spawned, kills: total(stats.kills) - before.kills, direct,
    buildings: stats.buildings - before.buildings, decks: stats.decks - before.decks, tickets,
  };
}

export async function exercise(page, seconds = 32) {
  if (!Number.isFinite(seconds) || seconds < 30) throw RangeError('30초 이상 연속 전투가 필요합니다.');
  try { return await page.evaluate(run, seconds); }
  finally { if (!page.isClosed()) await page.evaluate(() => { delete window.hotpathSite; }); }
}

export function assertScenario(row) {
  assert.ok(row.durationMs >= 30000 && row.seconds >= 30 && row.ticks > 0 && row.frames > 0, '실시간 연속 전투 30초 미달');
  assert.ok(row.fired >= 100 && row.main >= row.fired && row.shots >= row.main + row.missiles &&
    row.firstShot < .5 && row.seconds - row.lastShot < .5 && row.longestGap < .5, '연속 주포 발사 미확인');
  assert.ok(row.missiles > 0, '미사일 발사 미확인');
  const { house, deck, enemies } = row.tickets;
  assert.ok(row.kills >= 10 && row.kills >= row.direct && enemies.length === row.direct &&
    new Set(enemies.map(e => e.id)).size === row.direct, '전투 중 실제 적 격파 부족 또는 중복');
  assert.ok(row.buildings > 0 && house.before === 'intact' && house.after === 'ruined' && house.fallen, '건물 붕괴 미확인');
  assert.ok(row.decks > 0 && deck.before === 'intact' && deck.after === 'ruined' && deck.split && deck.landed === 2, '교량 경간 낙하 미확인');
}
