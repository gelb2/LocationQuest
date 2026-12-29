// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 전투의 장. 두 벌로 나눠 연다. 첫 벌은 극단시험과 같은 수(적 20기, 잔해 110기, 호위전차 4기, 부순 건물 40채)를 게임의 함수로 쌓고 치트빌드와 같은 여섯 구간을 돌며 센 뒤 물러나며 찍는다. 둘째 벌은 성문, 물, 상판처럼 자리를 옮겨야 나오는 것을 찍는다.
import { Frustum, Matrix4, Vector3 } from 'three';
import { averages, overBudget, shadowOf, tableOf, tally } from './counts.mjs';
import { openBoards } from './explore.mjs';

export const full = { foes: 20, wrecks: 110, escorts: 4, houses: 40 };
const mode = path => import(new URL('../../game-mode/src/' + path, import.meta.url));

/** 전투를 `home` 의 자리에 열고 적의 모형이 모두 온 뒤의 도구를 준다. */
async function arena(world, view, kit, load) {
  const { open, module, states, lengths, settle, shed, keep, rate, beat } = kit, boards = await openBoards(world, kit);
  await open.stay(keep[0]);
  shed();
  const battle = await open.openBattle({ at: kit.home(world.frame), yaw: 0, seed: 7 });
  const [{ late }, { enemies, crushedWrecks }, { damageEnemy }, { field }, { concreteDebris }, { fleet }] = await Promise.all(['late.js', 'enemies/assets.js', 'enemies/combat.js', 'field/hook.js', 'world/buildings.js', 'enemies/units/index.js'].map(mode));
  // 치트빌드의 극단시험이 적을 부르고 건물을 부수고 타격을 누르는 함수를 그대로 쓴다.
  const [{ openFoes }, { openGround }, { openStrikes }] = await Promise.all(['gate/foes.js', 'gate/ground.js', 'gate/strikes.js'].map(path => module('cheat/' + path)));
  const { camera } = battle, { game } = window.__battle, turns = { turns: 0 };
  const crowd = openFoes(turns), land = openGround({ presets: [] }), strikes = openStrikes(() => true), press = name => strikes.strike(name, strikes.block());
  view.draws(battle.drawn);
  states.push(object => {
    const house = open.owners.get(object)?.house;
    if (house?.isDeck && house.state !== 'intact') return 'deck';
    for (let up = object; up; up = up.parent) { if (open.thrown.has(up) && concreteDebris.some(({ mesh }) => mesh === up)) return 'wreck'; if (crushedWrecks.some(({ root }) => root === up)) return 'wreck'; }
  });

  let clock = 0, count = 0, look = { dist: 34, pitch: .36, turn: 0 }, guarded = false;
  const base = late.camYaw, seconds = () => clock / 1000;
  /** 적은 단계를 바꾸고 1.25초를 쉰 뒤 0.25초 동안 넘어간다(battle/unit-copy.js). 그 사이에 가장 가까웠던 거리의 단계까지는 게임이 정한 대로다. */
  const held = 1500, trails = new Map();
  function remember() {
    for (const root of trails.keys()) if (!enemies.some(enemy => enemy.root === root)) trails.delete(root);
    for (const { root, spec } of enemies) {
      const trail = trails.get(root) ?? [];
      trail.push([clock, camera.position.distanceTo(root.position)]);
      while (trail[0][0] <= clock - held) trail.shift();
      trails.set(root, trail);
      lengths.set(root, { size: spec.size.length ?? 8, metres: Math.min(...trail.map(([, away]) => away)) });
    }
  }
  /** `drawing` 이면 그리기 앞뒤의 일까지 한다. 장면을 쌓는 동안에는 뺀다. `ms` 는 한 장의 시간이다. */
  async function run(frames, drawing = true, ms = 1000 / rate) {
    beat.ms = ms;
    for (let i = 0; i < frames; i++) {
      Object.assign(late, { tgtDist: look.dist, camDist: look.dist, tgtPitch: look.pitch, camPitch: look.pitch, tgtYaw: base + look.turn, camYaw: base + look.turn });
      late.playerHp = late.playerMaxHp ?? late.playerHp;
      if (guarded) for (const enemy of enemies) if (enemy.alive) enemy.hp = enemy.maxHp;
      battle.step(clock += ms);
      remember();
      world.update(seconds(), camera, false, battle.target, true, battle.view);
      boards.update(clock, camera, false, false);
      if (drawing) { battle.drawn.begin(); battle.drawn.end(); }
      world.grow(performance.now() + 8);
      await settle();
      if (++count % 10 === 0) shed();
    }
  }
  const aim = (dist, pitch, turn = 0) => { look = { dist, pitch, turn }; };
  const wrecks = () => crushedWrecks.length, escorts = () => field.squad.units.filter(({ live }) => live).length, turrets = () => concreteDebris.filter(({ mesh }) => open.thrown.has(mesh)).length;
  const it = {
    battle, camera, field, game, land, press, base, seconds, run, aim, wrecks, escorts, turrets, steering: late,
    foes: () => crowd.alive(),
    /** 카메라를 옮기고 단계가 다 넘어간 뒤 한 장을 찍는다. 유닛은 단계를 바꾸고 1.25초를 쉰 뒤 0.25초 동안 점묘로 넘어가므로 1.6초를 기다린다. `frames` 를 주면 그만큼만 돌린다. */
    async shot(name, dist, pitch, turn, away, frames) { aim(dist, pitch, turn); if (frames) await run(frames); else await run(32, true, 50); view.add(world, camera, name, { spot: battle.target, away }); },
    /** 살아 있는 적의 체력을 지킨다. 호위전차가 다 잡아 버리면 적을 세지 못한다. */
    guard() { guarded = true; },
    /** 죽은 적을 목록에서 거두고 모자란 수를 다시 세운다. */
    feed() {
      for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) { const { root } = enemies[i]; if (!crushedWrecks.some(wreck => wreck.root === root)) root.visible = false; enemies.splice(i, 1); }
      for (let blocked = 0; blocked < 3 && crowd.alive() < load.foes;) { const kind = ['heavy', 'light', 'air'][turns.turns++ % 3]; if (crowd.spawn(kind, 1, { near: 30, far: 90 })) blocked = 0; else blocked++; }
    },
    /** 가라앉은 만큼 적을 부숴 잔해의 수를 지킨다. */
    fell() { if (wrecks() < load.wrecks) for (const enemy of enemies.filter(({ alive, isJet }) => alive && !isJet).slice(0, 4)) damageEnemy(enemy, enemy.hp); },
    /** 가까이 서 있는 건물 넷의 벽을 게임의 피격 함수로 때려 금을 낸다. 처음 맞은 건물은 다음 장에 층으로 나뉘고, 나뉜 벽에 다시 맞아야 금이 간다. */
    async crack() {
      const { x, z } = battle.target, houses = field.near(x, z, 70).filter(b => !b.isDeck && !b.lasting && !b.over && b.state === 'intact' && b.tile.state === 'built' && b.maxHp > 100).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 4);
      for (const share of [.1, 0]) {
        for (const b of houses) { const [px, pz] = field.turned(b, 0, b.d / 2); game.damageBuilding(b, Math.max(24, b.maxHp * share), new Vector3(px, b.baseY + Math.min(4, b.h / 2), pz)); }
        await run(20, false);
      }
    },
    /** 하늘 광고는 한 대씩 떠서 카메라 앞을 지나간다. 놓인 자리로 찾아가면 이미 지나가고 없다. 화면에 들 때까지 낮게 보며 기다린다. */
    async flyby() {
      const from = new Vector3(), sees = ({ projectionMatrix, matrixWorldInverse }) => new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(projectionMatrix, matrixWorldInverse));
      aim(34, .12);
      for (let i = 0; i < 400; i++) { await run(10, false, 50); const flying = boards.opened?.sky?.flying; if (flying && sees(camera).containsPoint(from.fromArray(flying.at))) return; }
    },
    /** 전차를 옮기고 그 둘레의 조각이 설 때까지 돌린다. */
    async move(at) {
      battle.position({ at, yaw: 0 });
      for (let i = 0; i < 1500 && !field.ready2(...at); i += 10) await run(10, false);
      battle.position({ at, yaw: 0 });
      await run(20);
    },
  };

  battle.enter(); battle.activate();
  // 소리는 대역이다.
  const { audio } = await mode('audio/index.js');
  audio.lib.prepareEffects = async told => { told?.({ done: 1, total: 1 }); };
  // 적의 모형은 작업 스레드가 만든다. 기종마다 한 벌씩 온 뒤에 세워야 같은 전투가 된다. 적을 세우지 않는 벌은 기다리지 않는다.
  if (load.foes) {
    for (let i = 0; i < 3; i++) { shed(); await battle.prepareEntry(); }
    const lacking = () => Object.values(fleet).flat().filter(spec => field.unitAvailability(spec)).length;
    for (let turn = 0; lacking(); turn++) { if (turn > 3000) throw new Error(`적의 모형 ${lacking()}종이 오지 않았습니다.`); await settle(); world.grow(performance.now() + 30); }
  }
  shed();
  crowd.clear();
  await run(30, false);
  return it;
}

/** 외벽, 지붕, 구조, 높이, 무너지는 방식마다 아직 부순 적 없는 것을 하나씩 고른다. 가까운 40채만 부수면 드문 재질의 잔해를 한 번도 세지 못한다. */
export function assorted(houses) {
  const seen = new Set(), traits = b => [b.collapseMode, b.item.roof, b.item.structure, b.item.settings?.facade?.preset, b.item.settings?.roof?.material, b.h > 40 ? '40m 위' : b.h > 16 ? '16m 위' : '낮은 것'].map((value, i) => i + ' ' + value), fresh = b => traits(b).some(each => !seen.has(each)), take = b => { for (const each of traits(b)) seen.add(each); };
  for (const house of houses) if (house.state === 'ruined') take(house);
  return houses.filter(house => house.state === 'intact' && fresh(house) && (take(house), true));
}

/** 첫 벌. `load` 는 쌓을 수, `lapSeconds` 는 도는 시간, `aways` 는 물러나며 찍는 거리(m), `turns` 는 낮게 둘러보는 쪽이다. 시험만 이 값들을 줄인다. */
export async function lap(world, view, kit) {
  const { load = full, aways = [9, 16, 28, 50, 90, 130, 185], turns = [0, Math.PI / 2, Math.PI, -Math.PI / 2], say, touch, rate, frameOf, shadowsOf } = kit, it = await arena(world, view, kit, load), { battle, camera, field, game, land, press, run, aim, shot, feed, fell, seconds } = it, { events, lapSeconds, viewAt } = await kit.module('cheat/parts/route.js'), end = kit.lapSeconds ?? lapSeconds;
  const falling = land.fell(load.houses);
  for (let i = 0; i < 900 && !falling.again(); i += 10) await run(10, false);
  press('escortDeploy');
  // 호위전차를 실은 수송함은 내려오는 동안에만 있다.
  for (const [away, frames] of [[34, 40], [90, 20], [185, 20]]) await shot(`내려오는 수송함 ${away}m`, away, .5, 0, undefined, frames);
  for (let i = 0; i < 1500 && (it.wrecks() < load.wrecks || it.foes() < load.foes || it.escorts() < load.escorts); i += 5) { feed(); fell(); await run(5, false); }
  const counts = () => `적 ${it.foes()}, 잔해 ${it.wrecks()}, 호위전차 ${it.escorts()}, 부순 건물 ${falling.down}, 떨어진 포탑 ${it.turrets()}`;
  say('쌓은 장면: ' + counts());
  if (it.foes() < load.foes || it.wrecks() < load.wrecks || falling.down < load.houses || !it.turrets()) view.lack(`정한 전투를 쌓지 못했습니다: ${counts()}`);

  // 여섯 구간. 15초를 그 기기가 지켜야 하는 초당 장 수로 돌며 0.5초마다 한 장이 보내는 것을 모두 센다. 그림자는 서 있는 것까지 다시 그리는 장이 언제 오는지 알아야 하므로 장마다 센다.
  const frames = [], acts = events.filter(([, name]) => ['cruiseSalvo', 'rodsFromGod', 'fell'].includes(name)), about = { scene: world.scene, born: view.born };
  shadowsOf(world, camera);
  for (let i = 0, next = 0; i < end * rate; i++) {
    const at = i / rate, { name: phase, dist, pitch, turn } = viewAt(at);
    aim(dist, pitch, turn);
    if (i % (rate / 4) === 0) { fell(); feed(); }
    if (acts[next]?.[0] <= at) { const [, act] = acts[next++]; if (act === 'fell') land.fell(1).again(); else press(act); }
    await run(1, false);
    battle.drawn.begin();
    if (i % (rate / 2) !== 14) { frames.push({ phase, shadow: shadowOf(shadowsOf(world, camera), about) }); battle.drawn.end(); continue; }
    const draws = frameOf([
      ['water', () => world.beforePicture(camera)], ['film', () => world.film.render(world.scene, camera, seconds(), battle.target)], ['gun-camera', () => { battle.drawn.end(); battle.picture(); }],
    ]);
    frames.push({ phase, shadow: shadowOf(draws, about), sums: tally(draws, about) });
  }
  say('한 바퀴 뒤: ' + counts());
  const rows = averages(frames);
  view.report(tableOf(rows, { touch }), overBudget(rows, { touch }));

  // 재질과 크기가 다른 건물을 하나씩 더 부순다.
  const others = assorted([...field.near(battle.target.x, battle.target.z, 260)].filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built'));
  for (const house of others) game.damageBuilding(house, house.maxHp * 4, new Vector3(house.x, house.baseY + 3, house.z));
  await run(60, false);
  say(`더 부순 건물 ${others.length}채`);
  field.knock(battle.target.x, battle.target.z, 90, true);
  feed(); it.guard();
  await it.crack();
  await run(5);
  view.skip(world, camera, '', { spot: battle.target });
  for (const away of aways) await shot(`${away}m`, away, .95, 0, away);
  for (const turn of turns) await shot(`낮고 멀리 ${Math.round(turn * 180 / Math.PI)}도`, 34, .12, turn);
  aim(60, .36);
  await view.covered(() => run(20), world, camera, '60m', { spot: battle.target });
  press('cruiseSalvo');
  for (const [away, frames] of [[40, 20], [40, 40], [185, 60]]) await shot(`순항 미사일 ${away}m`, away, .5, 0, undefined, frames);
  press('rodsFromGod');
  for (const [away, frames] of [[40, 15], [40, 25], [185, 60]]) await shot(`신의 지팡이 ${away}m`, away, .5, 0, undefined, frames);
  // 여섯 구간의 성능 표를 닫은 뒤, 다섯 번째 단추로 부른 기체도 장면 검사에 넣는다.
  if (!press('precisionStrike').used) throw new Error('장면 검사에서 정밀공습을 시작하지 못했다.');
  await shot('정밀공습 진입', 185, .95, 0, undefined, rate * 3);
  await shot('정밀공습 통과', 90, .95, 0, undefined, rate / 2);
  await shot('정밀공습 이탈', 185, .95, 0, undefined, rate);
  say('다 찍은 뒤: ' + counts());
  view.survey(world);
}

/** 둘째 벌. 성문, 물, 끊긴 상판, 그리고 첫 벌에서 보이지 않던 종류는 그 앞으로 전차를 옮겨 찍는다. */
export async function sights(world, view, kit) {
  const { open, say, spots } = kit, it = await arena(world, view, kit, { foes: 0, wrecks: 0 }), { battle, field, game, run, shot, move, base, steering } = it;
  // 성문은 무너뜨리지 않은 채로 찍는다. 전차는 숭례문의 동쪽에 서서 서쪽을 본다.
  for (const away of [9, 34, 100, 185]) await shot(`숭례문 ${away}m`, away, .4, Math.PI / 2 - base);
  const [x, z] = open.world.frame.middle(spots.stream), toDeck = b => Math.hypot(b.x - battle.target.x, b.z - battle.target.z);
  await move([x, z + 45]);
  const wet = []; for (let dx = -480; dx < 480; dx += 8) for (let dz = -480; dz < 480; dz += 8) if (field.waterBody(x + dx, z + dz) === 1 && field.waterDepth(x + dx, z + dz) > .8) wet.push([x + dx, z + dz]);
  if (wet.length) { await move(wet[Math.floor(wet.length / 2)]); for (const away of [20, 120]) { steering.steeringPolicy.linearVel = 4; await shot(`도하 ${away}m`, away, .5, 0); } }
  const decks = field.near(battle.target.x, battle.target.z, 480).filter(({ isDeck, lasting, state }) => isDeck && !lasting && state === 'intact').sort((a, b) => toDeck(a) - toDeck(b)), way = new Vector3(0, 0, 1);
  if (decks.length) { await move([decks[0].x + 30, decks[0].z + 30]); for (const deck of decks.slice(0, 2)) game.damageBuilding(deck, 5000, new Vector3(deck.x, deck.deckY, deck.z), way); for (const [away, frames] of [[40, 15], [150, 30]]) await shot(`떨어진 상판 ${away}m`, away, .5, Math.PI / 4, undefined, frames); }
  say(`물 ${wet.length}곳, 상판 ${decks.length}칸`);
  if (view.missing().includes('airship')) { await it.flyby(); await shot('지나가는 하늘 광고', 34, .12, 0, undefined, 1); }
  if (view.missing().length) await move(open.world.frame.middle(spots.rails));
  for (const [kind, places] of view.places(world, battle.target)) for (const { at, face = 0 } of places) {
    if (!view.missing().includes(kind)) break;
    await move([at.x + Math.sin(face) * 8, at.z + Math.cos(face) * 8]);
    for (const away of [14, 40]) await shot(`${view.rules[kind].label} ${away}m`, away, .3, face - base);
  }
  await run(1);
  view.survey(world);
}
