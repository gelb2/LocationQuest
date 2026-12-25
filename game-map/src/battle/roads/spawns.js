// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 웨이브의 적을 내보낸다. 한 프레임에 한 자리씩 미리 잡고, 차례가 오면 그 자리에 세운다. 잡아 둔 자리와 다음 시도 시각을 이 파일만 갖는다.
import { addEnemyInstance } from '../../../../game-mode/src/enemies/meshes.js';
import { planFighterJetSortie, spawnFighterJetSortie } from '../../../../game-mode/src/enemies/jets.js';
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { attackDelay, nextSpawnSlot } from '../waves.js';
import { front, wrap } from './level.js';

const variants = {
  heavy: [[76, 1.6], [88, 1.3], [82, 1.5]],
  light: [[44, 5.2], [48, 5.6], [52, 4.9]],
  air: [[54, 9.5, 17, 1], [62, 10.5, 22, -1]],
};
// 무리가 한꺼번에 나오면 그 프레임에 모형과 그림자를 처음 그리는 일이 몰린다. 한 기씩 이 간격(초)으로 내보낸다.
const between = .05;
const reasons = () => ({ candidate: 0, tile: 0, model: 0, pool: 0, outside: 0 });

export function waveSpawns({ nets, waves, spots, liveCount }) {
  const trace = field.spawnTrace;
  const failures = field.stats.spawnFailures = reasons();
  // 기존 등장 시도 횟수와 별도로 예약 단계, 직전 재검사, 실제 제외 수를 센다.
  const reserveMisses = field.stats.spawnReservationFailures = reasons();
  const recheckMisses = field.stats.spawnRecheckFailures = reasons();
  field.stats.spawnSlots = waves.stats;
  let pack, retryAt = 0, requested = false;
  function calledCount() { let n = 0; for (const e of enemies) if (e.alive && e.called) n++; return n; }
  /** 다음에 나올 적 하나의 자리를 잡는다. */
  function prepare() {
    if (!nets.ready()) return spots.readyLand();
    if (!field.tour.fight && !requested || document.body.hasAttribute('data-battle-lab')) return;
    const roster = waves.upcoming(), { x, z } = tankRoot.position, heading = field.travelYaw(), auto = !field.driven();
    if (pack?.roster !== roster) {
      const slots = roster.map(({ kind, spec }, i) => {
        const [dist, speed, alt, dir] = variants[kind]?.[i % variants[kind].length] ?? [];
        return { kind, spec, dist, speed, alt, dir, offset: ((i + .5) / roster.length * 2 - 1) * front };
      });
      pack = { roster, slots, cursor: 0 };
      field.prioritizeUnits?.([...roster, ...waves.later()]);
    }
    if (pack.turn !== field.roadsTurn || auto !== pack.auto || Math.hypot(pack.x - x, pack.z - z) > 16 || Math.abs(wrap(pack.heading - heading)) > .45) {
      Object.assign(pack, { x, z, heading, auto, turn: field.roadsTurn, nearby: {}, trees: {} });
      for (const slot of pack.slots) if (!slot.done && slot.reason !== 'model') { slot.checked = false; slot.spot = undefined; }
    }
    const slot = nextSpawnSlot(pack, field.unitAvailability);
    if (!slot) return spots.readyLand();
    slot.checked = true;
    slot.spot = undefined;
    slot.reason = field.unitAvailability?.(slot.spec);
    if (slot.reason) { reserveMisses[slot.reason]++; return; }
    spots.updateView();
    const angle = pack.heading + slot.offset;
    if (slot.kind === 'jet') {
      // 미리 잡는 비행 경로의 난수가 조준과 발사 순서를 바꾸지 않게 한다.
      let state = field.seed ^ Math.imul(waves.number + 1, 2654435761) ^ Math.trunc(slot.offset * 10000);
      const random = () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
      slot.spot = planFighterJetSortie({ angle, outside: spots.outside }, random, slot.spec.country);
      if (!slot.spot) slot.reason = 'outside';
    } else if (slot.kind === 'air') slot.reason = spots.air(pack, slot, angle);
    else {
      const at = trace && performance.now();
      slot.reason = spots.ground(pack, slot, angle);
      trace?.cost('ground', at);
    }
    if (slot.reason) reserveMisses[slot.reason]++;
  }
  function send({ kind, spec }, level, index, _count, wave, group) {
    const slot = pack?.slots[index];
    if (!slot?.checked) return false;
    let reason = field.unitAvailability?.(spec) ?? slot.reason;
    if (!reason && slot.spot) reason = spots.recheck(slot);
    let enemy;
    if (!reason && slot.spot) {
      if (kind === 'jet') enemy = spawnFighterJetSortie(0, { spec, site: slot.spot });
      else {
        enemy = addEnemyInstance({ kind, spec, ...slot.spot });
        if (enemy && kind === 'air') Object.assign(enemy, { alt: slot.alt, orbitGoal: slot.dist });
        else if (enemy) {
          enemy.root.position.y = slot.spot.y;
          Object.assign(enemy, { speed: slot.speed, standoff: slot.dist });
        }
      }
      if (!enemy) reason = 'pool';
    }
    if (!enemy) {
      reason ??= 'candidate';
      if (slot.spot) recheckMisses[reason]++;
      if (reason !== 'model' || !slot.modelCounted) {
        failures[reason]++; field.stats.noSpawn++; trace?.fail();
      }
      slot.modelCounted ||= reason === 'model';
      slot.reason = reason;
      slot.checked = reason === 'model' || reason === 'pool';
      slot.spot = undefined;
      return false;
    }
    slot.done = true;
    enemy.waveLevel = level;
    enemy.hp = enemy.maxHp *= level.health;
    enemy.mainFireCd = attackDelay(1.4, 3.6, level, Math.random());
    field.onSpawn(enemy, wave, group);
    trace?.spawn(spec, wave, group);
    return true;
  }
  /** 피아식별 반전이 부르는 편대. 등장 상한, 사본 수, 체력은 웨이브의 전투기와 같다. 들어온 수를 돌려준다. */
  function callJets(spec, count, random) {
    spots.updateView();
    const site = planFighterJetSortie({ angle: random() * Math.PI * 2, outside: spots.outside }, random, spec.country);
    let sent = 0;
    for (; site && sent < count; sent++) {
      // 뒤따르는 기체는 옆으로 16m, 뒤로 22m 떨어진다.
      const side = sent * 16, back = sent * 22;
      const enemy = spawnFighterJetSortie(0, { spec, site: { ...site, aimX: site.aimX - site.dirZ * side, aimZ: site.aimZ + site.dirX * side,
        x: site.x - site.dirZ * side - site.dirX * back, z: site.z + site.dirX * side - site.dirZ * back, start: site.start + back } });
      if (!enemy) break;
      enemy.called = true;
      enemy.waveLevel = waves.level;
      enemy.hp = enemy.maxHp *= waves.level.health;
      field.onSpawn(enemy, waves.number, 0);
    }
    return sent;
  }
  /** 모형이 준비됐다. 그 모형을 기다리던 자리를 다시 본다. */
  function prepared(id) {
    let needed = false;
    for (const slot of pack?.slots ?? []) {
      if (!slot.done && slot.reason === 'model' && slot.spec.id === id) { slot.checked = false; needed = true; }
    }
    if (needed) retryAt = Math.min(retryAt, field.clock);
  }
  function restart() { pack = undefined; requested = false; retryAt = 0; }
  return {
    prepare, prepared, callJets, restart,
    /** 첫 무리의 자리를 모두 한 번 찾아 보고 버린다. */
    rehearse() {
      const kept = { ...reserveMisses };
      requested = true;
      do prepare(); while (pack?.slots.some(slot => !slot.checked));
      Object.assign(reserveMisses, kept);
      restart();
    },
    /** 자동으로 이어지는 웨이브를 기다리지 않고 부른다. */
    ask() { requested = true; },
    /** 지금 웨이브를 이어 갈 때인지. */
    due: auto => field.clock >= retryAt && nets.ready() && (auto || requested),
    advance(at) {
      const spawning = trace && performance.now();
      const roster = waves.upcoming();
      if (pack?.roster !== roster) { trace?.cost('wave', at); return; }
      if (waves.step(field.clock, liveCount(), send, pack.slots, 1, calledCount())) {
        requested &&= waves.more;
        retryAt = field.clock + (waves.more ? between : .35);
        field.stats.waves = waves.number;
      }
      trace?.cost('spawn', spawning);
      trace?.cost('wave', at);
    },
  };
}
