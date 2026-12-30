// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 실제 서울 조각 두 개를 오가며 전투를 되풀이하고, 회차마다 느는 객체·수신기·빌린 풀이 있으면 이름과 만든 자리를 찍고 실패한다.
// 사용: node --expose-gc verification/check-leaks.mjs [첫 회차를 뺀 회차 수] [싸울 조각,떠날 조각] [explore]   explore 는 싸우지 않고 탐색 모드의 지도를 오간다.
import { census, heard, lent, listening, places, watchPools } from './leaks/counts.mjs';
import { growing, growingKinds } from './leaks/growth.mjs';

// three는 만든 자리를 적는 고리(counts.mjs)를 건 뒤에 읽어야 한다. 위에서 import로 적으면 그보다 먼저 읽힌다.
const { openMap } = await import('./leaks/open-map.mjs');

const [rounds = 3, tiles = '-9_-3,-3_-3', mode] = process.argv.slice(2), [HOME, AWAY] = tiles.split(','), fights = mode !== 'explore', began = Date.now();
const shells = ['main', 'missile', 'enemyShell', 'enemyRocket', 'grenade', 'flak20'];
const say = (...words) => console.log(((Date.now() - began) / 1000).toFixed(1).padStart(6), ...words);
const pause = ms => new Promise(done => setTimeout(done, ms));

await watchPools();
const { module, stay, roam, openBattle, hooks } = await openMap({ keep: [HOME, AWAY], region: 'mapo', fights });
const [{ Vector3 }, { field }, { mapBuffers }] = await Promise.all([import('three'), import('../game-mode/src/field/hook.js'), module('mapped/buffer-pool.js')]);
listening(globalThis, 'window');
listening(document, 'document');
listening(document.body, 'body');
for (const name of ['createElement', 'getElementById']) {
  const make = document[name];
  document[name] = (...given) => listening(make(...given), name === 'createElement' ? 'element' : '#' + given[0]);
}
const home = await stay(HOME), start = { at: home, yaw: 0, seed: 7 }, battle = fights && await openBattle(start);
const { enemies } = await import('../game-mode/src/enemies/assets.js'), { game } = window.__battle ?? {}, at = new Vector3(), north = new Vector3(0, 0, 1);
let clock = 0;
async function run(frames) {
  for (let i = 0; i < frames; i++) {
    battle.step(clock += 1000 / 60);
    if (i % 30 === 0) await pause(0);
  }
}
/** 길은 작업 스레드가 실제 시간으로 셈하므로 적이 설 때까지 기다린다. */
async function untilEnemies() {
  const from = field.clock;
  for (const end = Date.now() + 20_000; !enemies.length && Date.now() < end;) { await run(5); await pause(40); }
  if (enemies.length) return;
  const { waves, spawned, spawnFailures, spawnReservationFailures, spawnSlots, roadRestarts } = field.stats;
  throw new Error('적이 20초 안에 나오지 않았습니다. ' + JSON.stringify({
    게임초: +(field.clock - from).toFixed(1), 길준비: field.roadsReady(), 길모으는중: field.gatheringRoads(), 자동웨이브: Boolean(field.tour.fight), 직접조종: field.driven(),
    waves, spawned, spawnFailures, spawnReservationFailures, spawnSlots, roadRestarts,
  }));
}
async function fight() {
  battle.enter();
  battle.activate();
  // 새 작전처럼 첫 웨이브부터 센다. 첫 무리의 모형만 만들어 두었으므로 회차마다 같은 적이 나온다.
  field.restartWaves();
  await run(30);
  game.spawnEnemyWave();
  await untilEnemies();
  await run(30);
  const met = enemies.length;
  for (const kind of shells) for (let i = 0; i < 6; i++) game.spawnProjectile({ pos: at.set(home[0], 25, home[1]), vel: new Vector3(Math.sin(i) * 60, 8, Math.cos(i) * 60), kind, life: 2 });
  for (const enemy of [...enemies]) if (enemy.alive) game.damageEnemy(enemy, 9999, enemy.root.position);
  game.spawnImpactExplosion(at.set(home[0] + 9, 2, home[1]), 1);
  const houses = field.near(home[0], home[1], 160).filter(house => house.state === 'intact').slice(0, 6);
  for (const house of houses) game.damageBuilding(house, 1e9, at.set(house.x, 6, house.z), north);
  await run(150);
  battle.dispose();
  return `적 ${met}, 무너뜨린 건물 ${houses.length}`;
}
/** 이름 → 수. 버퍼는 상한이 있는 되쓰는 자리를 빼고 MB로 센다. */
function count() {
  const live = census(), now = places();
  for (const [name, works] of heard()) now.set(name, works);
  for (const { at, active, size } of lent()) now.set(`빌린 풀(${size}칸) | ${at}`, active);
  now.set('무너진 건물 기록', [...hooks.fallen.values()].reduce((sum, set) => sum + (set.size ?? set.length ?? 0), 0));
  globalThis.gc?.();
  const bytes = process.memoryUsage().arrayBuffers - mapBuffers.held - mapBuffers.surplusHeld;
  return { now, live, buffers: Math.round(bytes / 1e6) };
}

// 배열과 함수의 수는 최적화와 캐시로 몇 백 개씩 오르내려 찍기만 하고 판정하지 않는다.
const judged = ['Mesh', 'InstancedMesh', 'Group', 'BufferGeometry', 'Material', 'Texture', 'Map', 'Set', 'AbortController'];
const seen = [], totals = [];
for (let round = 0; round <= rounds; round++) {
  if (round && fights) battle.position(start);
  const did = fights ? await fight() : '탐색';
  await roam(home[0] - 420, home[1] - 420, 45);
  await roam(home[0] + 420, home[1] + 420, 45);
  await roam(home[0] - 420, home[1] - 420, 45);
  await stay(AWAY);
  if (fights) field.restore();
  await stay(HOME);
  const { now, live, buffers } = count();
  // Map이나 배열로 쌓으면 이 검사가 회차마다 늘리는 것까지 세게 된다.
  seen.push(JSON.stringify([...now]));
  totals.push(JSON.stringify(judged.map(kind => [kind, live[kind]])));
  say(`회차 ${round}: ${did}, Mesh ${live.Mesh}, 재질 ${live.Material}, 그림 ${live.Texture}, Map ${live.Map}, 배열 ${live.Array}, 버퍼 ${buffers}MB`);
}
const [atPlaces, atKinds] = [seen, totals].map(list => list.map(rows => new Map(JSON.parse(rows))));
const found = growing(atPlaces), kinds = growingKinds(atKinds, atPlaces), errors = field.stats?.errors ?? [];
for (const { name, counts } of found) say(`느는 것: ${counts.join(' → ')}  ${name}`);
for (const { name, counts, places: where } of kinds) {
  say(`합계가 느는 종류: ${name} ${counts.join(' → ')}`);
  for (const { place, more } of where) say(`  +${more}  ${place}`);
}
if (errors.length) say('게임 오류:', errors.slice(0, 3));
const failed = Boolean(found.length || kinds.length || errors.length || process.exitCode);
say(failed ? '실패' : '통과: 회차마다 느는 것이 없습니다.');
process.exit(failed ? 1 : 0);
