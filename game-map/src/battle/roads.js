// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 적의 길과 등장, 움직임을 잇는다. 상태는 roads/ 의 모듈이 저마다 갖고, 여기서는 서로에게 필요한 함수만 건넨다.
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { spawnFighterJetSortie } from '../../../game-mode/src/enemies/jets.js';
import { addEnemyInstance } from '../../../game-mode/src/enemies/meshes.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { foesBack, foesLeft } from './left-foes.js';
import { attackerList } from './roads/attackers.js';
import { enemyDriving, lanePath } from './roads/drive.js';
import { roadNets } from './roads/nets.js';
import { withdrawals } from './roads/retire.js';
import { seat } from './roads/seat.js';
import { waveSpawns } from './roads/spawns.js';
import { spawnSpots } from './roads/spots.js';
import { roadWays } from './roads/ways.js';
import { attackDelay, liveLimit, waveQueue, waveRoster } from './waves.js';

function liveCount() { let n = 0; for (const e of enemies) if (e.alive) n++; return n; }

export function wireRoads(world, worker, start, reopen) {
  const trace = field.spawnTrace, nets = roadNets(world, worker, reopen, kinds => {
    ways.renew(kinds);
    for (const e of enemies) if (e.nav) e.nav.at = -99;
  }), ways = roadWays(nets);
  const waves = waveQueue(number => {
    const at = trace && performance.now(), groups = waveRoster(fleet, field.seed, number);
    trace?.cost('roster', at);
    return groups;
  }, start?.wave, start?.waves), spots = spawnSpots(nets, ways), spawns = waveSpawns({ nets, waves, spots, liveCount });
  const attackers = attackerList(waves), withdraw = withdrawals(attackers, spots.outside), driving = enemyDriving(ways.route);
  field.routeTo = ways.routeTo;
  field.roadEntry = ways.entry;
  field.reached = ways.reached;
  field.closeRoads = () => { nets.again(); ways.recheck(); };
  /** 탱크가 움직이거나 조각이 바뀌면 둘레의 길을 다시 잇는다. `most` 는 이번에 할 단계 수다. */
  field.refreshRoads = (most = Infinity) => { ways.mark(); nets.step(most); };
  async function rehearse(prepare, until) {
    const over = () => field.tick || until?.aborted;
    do await prepare(() => { if (!over()) nets.step(1); }); while (!over() && nets.gathering());
    await nets.answer(5000, until);
    await prepare(() => {
      // 기다리는 동안 시작한 전투의 길과 무리는 버리지 않는다.
      if (field.tick) return;
      if (!until?.aborted && nets.ready()) spawns.rehearse();
      nets.forget();
      ways.renew(['heavy', 'light', 'civil']);
    });
    if (until?.aborted) rehearsal = undefined;
  }
  let rehearsal;
  /** 첫 자리를 찾는 일은 처음 돌 때 여러 배 느리다. 로딩에서 출발지의 길로 한 번 돌리고, 받은 길과 찾은 자리는 버린다.
   * 로딩을 그만두고 다시 들어온 쪽도 앞서 시작한 준비를 기다린다. `until` 이 끊기면 답을 기다리지 않고 끝낸다. */
  field.rehearseSpawns = async (prepare, until) => { if (!field.tick) await (rehearsal ??= rehearse(prepare, until)); };
  field.gatheringRoads = nets.gathering;
  field.roadsReady = nets.ready;
  field.waves = waves;
  field.spawnWave = spawns.ask;
  field.hasRoom = () => liveCount() < liveLimit;
  field.attacking = attackers.has;
  field.assignAttackers = attackers.assign;
  field.attackDelay = attackDelay;
  field.unitPrepared = spawns.prepared;
  field.prepareSpawns = spawns.prepare;
  field.callJets = spawns.callJets;
  field.recallJets = withdraw.jets;
  field.redeployRoads = () => {
    ways.clear();
    field.closeRoads();
    // 앞 자리의 도로망에서 첫 무리의 자리를 찾다 지상 적을 빼지 않게, 새 자리의 길이 올 때까지 웨이브를 세운다.
    nets.moved();
    waves.moved();
    withdraw.far();
  };
  /** 새 작전은 1웨이브부터다. 앞 작전의 적은 남기지 않는다. */
  field.restartWaves = (from = 1) => {
    attackers.clear();
    withdraw.all();
    waves.restart(from);
    spawns.restart();
    field.stats.waves = 0;
  };
  field.advanceWave = auto => {
    if (!spawns.due(auto)) return;
    const at = trace && performance.now();
    spots.updateView();
    withdraw.behind();
    spawns.advance(at);
  };
  field.foesLeft = () => foesLeft(enemies, tankRoot.position);
  /** 화면을 다시 열었을 때 싸우던 적을 세운다. 새로 나온 적이 아니므로 등장으로 세지 않는다. */
  field.foesBack = saved => foesBack(saved, tankRoot.position, { fleet, add: addEnemyInstance, jet: spawnFighterJetSortie, delay: attackDelay, outside: (x, y, z, radius) => { spots.updateView(); return spots.outside(x, y, z, radius); } });
  field.velocity = driving.velocity;
  field.moveEnemy = driving.move;
  // 호위전차도 적 전차와 같은 땅 높이, 도로망, 화면 판정을 쓴다(escort/move.js).
  field.seat = seat; field.lanePath = lanePath; field.roadTo = ways.route;
  field.unseen = (p, radius) => { spots.updateView(); return spots.outside(p.x, p.y, p.z, radius); };
}
