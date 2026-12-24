// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각을 여닫는 장면. 장면마다 일어난 일을 차례대로 돌려준다.
import { at, battle, flyRound, openWorld } from './world.mjs';

const between = (from, to, share) => from.clone().lerp(to, share);
/** `count` 장을 그린다. 통신은 `every` 장마다 답한다. */
async function run(map, target, count, options = {}, every = 1) {
  for (let i = 0; i < count; i++) {
    map.look(target);
    await map.frame(target, options);
    if (i % every === every - 1) await map.answerAll();
  }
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

  async '첫 화면을 날다가 내려앉아 전투를 연다'(module) {
    const flight = flyRound(), map = await openWorld(module, { flight, start: flight.target.clone() }), landing = at(8, 8);
    map.prompt();
    await map.answerAll();
    await map.world.warmFlight(flight);
    map.note('비행 준비');
    const reserved = map.world.reserveFlightView([landing], landing);
    map.say('붙든 자리', ...reserved);
    for (let i = 0; i < 60; i++) await map.fly(flight, i / 2);
    map.note('30초 비행');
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
};
