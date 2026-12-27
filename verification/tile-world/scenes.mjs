// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각을 여닫는 장면. 장면마다 일어난 일을 차례대로 돌려준다.
import * as THREE from 'three';
import { unitLayer } from '../../game-map/src/shared/unit-layers.js';
import { at, battle, flyOver, openWorld } from './world.mjs';

const between = (from, to, share) => from.clone().lerp(to, share);
/** `count` 장을 그린다. 통신은 `every` 장마다 답한다. */
async function run(map, target, count, options = {}, every = 1) {
  for (let i = 0; i < count; i++) {
    map.look(target);
    await map.frame(target, options);
    if (i % every === every - 1) await map.answerAll();
  }
}

const units = new THREE.Layers();
units.enable(unitLayer);
/** 준비할 때 다르게 다루는 물체를 하나씩 둔다: 숨긴 것, 그림자를 지는 것, 아래에 물체가 달린 것, 묶음, 빈 모형, 가림을 나눠 그리는 것, 전투 차량. */
function models() {
  const box = () => new THREE.BoxGeometry(), paint = new THREE.MeshStandardMaterial(), named = (name, mesh, more = {}) => Object.assign(mesh, { name }, more);
  const empty = named('빈 모형', new THREE.InstancedMesh(new THREE.BufferGeometry(), Object.assign(new THREE.MeshStandardMaterial(), { name: '빈 모형' }), 4), { count: 0 });
  empty.userData.make = () => {};
  const split = named('가림', new THREE.Mesh(box(), paint)), unit = named('차량', new THREE.Mesh(box(), paint), { castShadow: true }), away = named('숨긴 차량', new THREE.Mesh(box(), paint), { visible: false });
  split.userData.solid = true;
  for (const each of [unit, away]) each.layers.set(unitLayer);
  const pieces = new THREE.InstancedBufferGeometry().copy(box());
  pieces.instanceCount = 9;
  return [named('상자', new THREE.Mesh(box(), paint)), named('같은 상자', new THREE.Mesh(box(), paint)), named('숨긴 상자', new THREE.Mesh(box(), paint), { visible: false }), named('그림자', new THREE.Mesh(box(), paint), { castShadow: true }),
    named('부모', new THREE.Mesh(box(), paint)).add(named('자식', new THREE.Mesh(box(), paint))), named('묶음', new THREE.InstancedMesh(box(), paint, 5)), named('빈 묶음', new THREE.InstancedMesh(box(), paint, 5), { count: 0 }), named('조각 묶음', new THREE.Mesh(pieces, paint)), empty, split, unit, away];
}

export const scenes = {
  async '탐색하며 멀리 옮기면 먼 조각을 닫고 새 조각을 연다'(module) {
    const map = await openWorld(module);
    await run(map, at(6, 6), 30);
    map.note('첫 자리');
    for (let i = 1; i <= 24; i++) await run(map, between(at(6, 6), at(10, 6), i / 24), 2, {}, 2);
    map.note('네 칸 옮긴 뒤');
    await run(map, at(1, 1), 30);
    map.note('건너뛴 뒤');
    await map.close();
    return map.take();
  },

  async '통신이 끊기면 한 번 더 받고, 또 끊기면 쉬었다가 다시 요청한다'(module) {
    const map = await openWorld(module), here = at(6, 6);
    map.look(here);
    await map.frame(here);
    const refuse = async () => { for (const turn of [...map.asks.values()]) turn.refuse(); await map.settle(); };
    await refuse(); map.note('한 번 끊김');
    await refuse(); map.note('두 번 끊김');
    await run(map, here, 3, {}, 99); map.note('쉬는 동안');
    map.wait(600);
    await run(map, here, 20); map.note('쉬고 난 뒤');
    await map.close();
    return map.take();
  },

  async '받는 중에 떠나면 요청을 취소하고 칸을 돌려준다'(module) {
    const map = await openWorld(module);
    await run(map, at(2, 2), 2, {}, 99);
    map.note('요청만 한 때');
    await run(map, at(11, 11), 2, {}, 99);
    map.note('떠난 뒤');
    await run(map, at(11, 11), 12);
    await map.close();
    return map.take();
  },

  async '만드는 중에 떠나면 만들던 것까지 놓는다'(module) {
    const map = await openWorld(module);
    await run(map, at(2, 2), 7, { ms: 2 });
    map.note('만드는 중');
    await run(map, at(11, 11), 10, { ms: 2 });
    map.note('떠난 뒤');
    await map.close();
    return map.take();
  },

  async '전투는 붙든 조각을 남기고 한 번에 하나씩 닫는다'(module) {
    const map = await openWorld(module, { battle: true });
    await run(map, at(3, 6), 30, { fighting: true });
    battle.held.add('3_6').add('2_5');
    battle.route = ['4_6', '5_6', '6_6'];
    map.note('출발');
    for (let i = 1; i <= 40; i++) await run(map, between(at(3, 6), at(9, 6), i / 40), 1, { fighting: true });
    map.note('여섯 칸 달린 뒤');
    battle.held.clear();
    await run(map, at(9, 6), 12, { fighting: true });
    map.note('놓은 뒤');
    battle.route = [];
    await run(map, at(9, 6), 8);
    map.note('탐색으로 돌아온 뒤');
    await map.close();
    return map.take();
  },

  // 자리가 다 찬 전투에서 조각이 드나드는 동안 목록 넷에 든 조각의 수를 장마다 센다. 바뀐 장만 적는다.
  async '칸이 다 찬 전투에서 조각이 드나들 때 목록에 든 수'(module) {
    const map = await openWorld(module, { battle: true });
    let last;
    const count = () => { const { tiles, built, slots } = map.world.count(), line = `열림 ${tiles} 완성 ${built} 칸 ${slots} | ${map.held()}`; if (line !== last) map.say('셈', last = line); };
    async function drive(from, to, frames, options) { for (let i = 1; i <= frames; i++) { await run(map, between(from, to, i / frames), 1, options); count(); } }
    for (const x of [2, 3, 4]) for (const y of [5, 6, 7]) battle.held.add(x + '_' + y);
    battle.route = ['5_6', '6_6', '7_6'];
    await drive(at(3, 6), at(3, 6), 40, { fighting: true });
    await drive(at(3, 6), at(7, 6), 80, { fighting: true });
    battle.held.clear();
    await drive(at(7, 6), at(7, 11), 80, { fighting: true });
    battle.route = [];
    await drive(at(7, 11), at(3, 11), 60);
    await map.close();
    return map.take().filter(line => /^(셈|장|#)/.test(line)).filter((line, i, all) => !line.startsWith('장') || all[i + 1] && !all[i + 1].startsWith('장'));
  },

  async '첫 화면에서 내려앉아 전투를 연다'(module) {
    const flight = flyOver(), map = await openWorld(module, { flight, start: flight.target.clone() }), landing = at(8, 8);
    map.prompt();
    await map.answerAll();
    await map.world.warmFlight(flight);
    map.note('첫 화면 준비');
    const reserved = map.world.reserveFlightView([landing], landing);
    map.say('붙든 자리', ...reserved);
    for (let i = 0; i < 60; i++) await map.fly(flight, i / 2);
    map.note('첫 화면 30초');
    for (let id; (id = map.world.nextFlightTile());) {
      await map.world.warmFlightTile(map.world.flightReady(id), flight.camera, null, work => map.turn(work));
      map.say('비행에 세움', id);
    }
    map.world.approach(landing);
    map.say('내릴 자리', ...map.world.reserveLandingView(landing));
    for (let i = 0; i < 20; i++) { map.look(landing); map.world.fly(map.camera, landing, 31 + i / 60, true, landing); map.wait(16); map.world.prepareFlight(performance.now() + 6); await map.settle(); }
    map.note('내려앉음');
    map.look(landing);
    const tile = await map.world.prepareBattleView(map.camera, landing, work => map.turn(work), () => {});
    map.say('전투 출발 조각', tile.id);
    map.world.approach();
    map.world.releaseLaunch?.();
    map.world.reserveLandingView();
    await run(map, landing, 40, { fighting: true });
    map.note('전투');
    await map.close();
    return map.take();
  },

  // 전투의 앞길을 더 받던 때에 첫 화면으로 돌아온다. 메뉴 뒤에서는 요청하거나 닫는 줄이 나오지 않아야 한다.
  async '전투에서 첫 화면으로 돌아와 서 있는 조각을 내려다본다'(module) {
    const map = await openWorld(module, { battle: true }), here = at(6, 6);
    battle.route = ['7_6', '8_6'];
    await run(map, here, 40, { fighting: true });
    map.note('전투');
    const ids = map.world.openTiles(), whole = ids.filter(map.world.standsWhole);
    map.say('메뉴를 띄움', '열림 ' + ids.length, '다 선 것', ...whole.sort());
    for (let i = 0; i < 120; i++) { map.look(at(...whole[i % 2].split('_').map(Number)), [0, 525, 330]); await map.hover(whole[i % 2]); }
    map.note('메뉴 뒤 120장');
    battle.route = [];
    await run(map, here, 10, { fighting: true });
    map.note('다시 투입');
    await map.close();
    return map.take();
  },

  async '무너진 건물을 되돌리려고 조각을 다시 짓는다'(module) {
    const map = await openWorld(module, { battle: true }), here = at(6, 6);
    await run(map, here, 25, { fighting: true });
    map.take();
    map.world.again('6_6');
    map.note('다시 짓기 시작');
    await run(map, here, 12, { fighting: true });
    map.note('다시 지음');
    await map.close();
    return map.take();
  },

  async '셰이더를 한 물체씩 엮고 그린 뒤 물체를 되돌린다'(module) {
    const lines = [];
    for (const tells of [true, false]) {
      const map = await openWorld(module, { battle: true, drawing: { tells } }), here = at(6, 6), { world, renderer, camera } = map;
      await run(map, here, 25);
      map.take();
      const made = models(), group = new THREE.Group().add(...made, new THREE.PointLight()), picture = { name: '필름' }, schedule = work => map.turn(work);
      world.scene.add(group);
      const looks = () => made.map(({ geometry, children, visible, frustumCulled, count }) => [geometry.drawRange.count, geometry.instanceCount ?? '-', children.length, visible, frustumCulled, count ?? '-'].join('/')).join(' ');
      const before = looks(), same = () => map.say('그대로인가', looks() === before, renderer.getRenderTarget(), renderer.sortObjects);
      const step = async (name, work) => { map.say('#', name, tells); await work(); same(); };
      await step('소품만', () => world.warmExplore(camera, picture, schedule, [group]));
      await step('전투 소품', () => world.prepareBattleDetails(here, schedule));
      await step('전투 소품 다시', () => world.prepareBattleDetails(here, schedule));
      await step('전투', () => world.warmBattleScene(camera, picture, schedule, false, () => map.say('여덟 개 끝')));
      await step('전투 다시', () => world.warmBattleScene(camera, picture, schedule, false, () => map.say('여덟 개 끝')));
      made[0].material = new THREE.MeshBasicMaterial();
      await step('재질을 바꾼 뒤', () => world.warmBattleScene(camera, picture, schedule));
      await step('전투 차량만', () => world.warmBattleScene(Object.assign(camera.clone(), { layers: units }), picture, schedule, true));
      await step('탐색', () => world.warmExplore(camera, picture, schedule));
      let left = 3;
      await step('준비하다 닫기', () => world.warmExplore(camera, picture, async work => { if (!left--) await map.close({ note: false }); return map.turn(work); }));
      lines.push(...map.take());
    }
    return lines;
  },

  async '편집기가 건물 하나의 설정을 바꿔 보고 되돌린다'(module) {
    const map = await openWorld(module), here = at(6, 6), { world } = map;
    map.house('6_6');
    await run(map, here, 25);
    map.take();
    // 화면에 보이는 6_6의 벽과 기초. 한 벌만 보여야 하고, 옛 조각과 새 조각은 묶음의 번호로 가린다.
    const seen = new Map(), number = group => seen.get(group) ?? (seen.set(group, seen.size + 1), seen.size);
    const walls = () => { const found = []; world.scene.traverseVisible(({ name, userData, parent }) => { if (!['facade', 'foundation'].includes(userData.part)) return; let top = parent; while (top.parent && top.parent !== world.scene && top.parent.parent !== world.scene) top = top.parent; found.push(name + '@' + number(top)); }); return found.join(' ') || '없음'; };
    let drawn = 0;
    world.onDrawn((key, seq, row) => { drawn = seq; map.say('다시 그림', key, seq, row && '새 설정'); });
    // 바뀐 장만 적는다. 한 장이라도 벽이 빠지거나 겹치면 줄이 늘어난다.
    const until = async seq => { let frames = 0, last = walls(); while (drawn !== seq && frames++ < 200) { await run(map, here, 1); if (walls() !== last) map.say('보이는 벽', last = walls()); } };
    map.say('없는 건물', world.redraw('없음', {}, 1));
    map.say('처음', walls());
    map.say('바꿔 보기', world.redraw('집', { floors: 9 }, 2), walls());
    map.say('짓는 중에 또', world.redraw('집', { floors: 5 }, 3), world.redraw('집', { floors: 3 }, 4), walls());
    await until(4);
    map.say('되돌리기', world.redraw('집', null, 5), walls());
    await until(5);
    await run(map, here, 3);
    map.say('되돌림', walls());
    world.redraw('집', { floors: 2 }, 6);
    await run(map, here, 2);
    await map.close();
    return map.take();
  },
};
