// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 치트가 게임 안쪽을 부르는 하나뿐인 창구. 게임이 쓰는 함수만 부르고, 적의 체력과 규칙 값은 바꾸지 않는다.
// 하는 일마다 gate/ 의 파일 하나가 맡고, 여기서는 치트를 켜고 끄며 모두를 한 창구로 묶는다.
import { late } from '../../../game-mode/src/late.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { projectiles } from '../../../game-mode/src/effects/spawn.js';
import { DEFAULT_LOADOUT, OWN_LIMIT, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { armory } from '../battle/armory-state.js';
import { strikes } from '../battle/breach.js';
import { openProbe } from '../battle/probe.js';
import { openArms } from './gate/arms.js';
import { openButtons } from './gate/buttons.js';
import { openEye } from './gate/eye.js';
import { kindNames, openFoes } from './gate/foes.js';
import { openFps } from './gate/fps.js';
import { openGround } from './gate/ground.js';
import { openHiding } from './gate/hiding.js';
import { openMeter } from './gate/meter.js';
import { openStart } from './gate/opening.js';
import { openStrikes } from './gate/strikes.js';
import { enemies, jobsOf } from './gate/jobs.js';
import { openSwitches } from './gate/switches.js';
import { openShares } from './parts/shares.js';
import { watchBattle } from './gate/watching.js';
import { mergeParts } from './parts/merge.js';
import { openPour } from './parts/pour.js';
import { shaderWords } from './parts/words.js';

export { kindNames, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG, strikes };

/** 켜고 끄는 치트. 처음에는 모두 꺼져 있다. */
export const cheatNames = { arsenal: '부포 모두 보유', scrap: '잔해 무한', gauge: '타격 게이지 충전', harmless: '호위전차 무적' };
export const clocks = { 새벽: 6, 낮: 13, 해질녘: 19, 밤: 23 };
export const lastLevel = 6;

const enough = 1e7;

export function openGate({ equip, battle, renderer, navigation, lifetime, unitShade }) {
  const on = { arsenal: false, scrap: false, gauge: false, harmless: false };
  const kept = { owned: undefined };
  // 치트가 실제로 한 일의 수. 치트를 모두 끈 검사에서는 셋 다 0이어야 한다.
  const helped = { damage: 0, scrap: 0, gauge: 0 };
  const probe = openProbe();
  lifetime.defer(probe.close);
  const watch = watchBattle(lifetime, probe, () => { keep(); arms.lookGuns(); fps.look(); }), arms = openArms(equip, watch), foes = openFoes(watch);
  const strike = openStrikes(() => on.gauge), start = openStart({ battle, navigation, until: watch.until });
  const hiding = openHiding(lifetime, renderer), eye = openEye(renderer.domElement, lifetime), ground = openGround(navigation), meter = openMeter({ renderer, battle, lifetime, dimmed: hiding.dimmed, metered: () => document.body.hasAttribute('data-meter') });
  const fps = openFps({ info: renderer.info, meter, rest: watch.rest, lifetime });
  // 재는 창구 위에 끼어들어야 건너뛴 그리기가 시간에 들지 않는다.
  const parts = openSwitches({ battle, renderer, navigation, lifetime, shadows: hiding.shadows, unitShade });
  // 호위전차와 전광판은 전투를 연 뒤에 생기므로 잴 때마다 새로 찾는다.
  let sharing;
  const shares = { start() { sharing?.stop(); sharing = openShares(jobsOf({ battle, renderer }), { foes: enemies }); sharing.start(); }, stop() { const out = sharing?.stop(); sharing = undefined; return out; } };
  lifetime.defer(shares.stop);

  function keep() {
    if (on.scrap && armory.record.scrap < enough) { armory.record.scrap = enough; helped.scrap++; }
    if (on.gauge && field.breach.gauge < 100) { field.breach.damage(500); helped.gauge++; }
    if (on.harmless) for (const unit of field.squad?.units ?? []) if (unit.live && unit.hp < unit.maxHp) { unit.hp = unit.maxHp; helped.damage++; }
  }
  function cheats(wanted = {}) {
    for (const [name, value] of Object.entries(wanted)) {
      if (!(name in on)) throw new Error('없는 치트 ' + name);
      if (on[name] === Boolean(value)) continue;
      on[name] = Boolean(value);
      const { record } = armory;
      if (name === 'arsenal' && on.arsenal) { kept.owned = { ...record.owned }; for (const id of SECONDARY_IDS) record.owned[id] = OWN_LIMIT; }
      else if (name === 'arsenal') { record.owned = kept.owned; trimLoadout(record); equip(); }
      if (name === 'scrap') { if (on.scrap) kept.scrap = record.scrap; else record.scrap = kept.scrap; }
    }
    return { ...on };
  }
  /** 가진 수를 넘게 끼운 자리를 비운다. */
  function trimLoadout(record) {
    const used = {};
    for (const slot of SLOT_IDS) { const id = record.loadout[slot]; if (id && (used[id] = (used[id] ?? 0) + 1) > record.owned[id]) record.loadout[slot] = null; }
  }

  return mergeParts({
    on, cheats, eye, fps, shares, shaderWords: () => shaderWords(renderer.getContext(), renderer.info.programs ?? []), canvas: renderer.domElement,
    loadout: () => ({ ...DEFAULT_LOADOUT, ...armory.record.loadout }),
    mainAuto(value) { late.mainAutoAim = value; },
    /** 시점의 거리와 각을 붙든다. 걸음마다 부른다. */
    look(dist, pitch, yaw) { late.tgtDist = dist; late.tgtPitch = pitch; if (yaw !== undefined) late.tgtYaw = yaw; },
    get yaw() { return late.tgtYaw; },
    /** 카메라가 실제로 선 거리와 방향. 목표보다 조금 늦게 따라간다. */
    get shown() { return { dist: late.camDist, pitch: late.camPitch, yaw: late.camYaw }; },
    /** 게임의 FPS 표시. 보이는지와 화면의 숫자다. */
    get view() { return { dist: late.tgtDist, pitch: late.tgtPitch }; },
    hold(value) { field.lockDrive(value); },
    get held() { return field.driveLocked(); },
    /** 메뉴를 열었을 때처럼 전투의 걸음을 멈춘다. 그리기는 이어진다. */
    halt(value) { globalThis.__battle.hold(value); },
    get clockNow() { return field.clock; },
    get stats() { return field.stats; },
    get escorts() { return field.squad?.units ?? []; },
    /** 적 포탄 한 발의 피해를 게임의 피격 함수로 넣는다. 호위전차의 파괴 검사에만 쓴다. */
    struck(unit) { field.squad.struck(unit, 'enemyShell'); },
    flying: () => projectiles.length,
    unlock() { audio.unlock(); },
    audible: () => audio.ctx?.state ?? 'none',
    /** 화면을 숨겼을 때와 같은 길로 소리를 멈추고 되살린다. */
    sound(on) { audio.visibility(!on); },
    state: () => ({
      clock: +field.clock.toFixed(1), position: [tankRoot.position.x, tankRoot.position.z].map(Math.round), wave: field.waves.number, alive: foes.alive(),
      gauge: Math.round(field.breach.gauge), scrap: armory.record.scrap, owned: { ...armory.record.owned }, loadout: { ...armory.record.loadout },
      escorts: (field.squad?.units ?? []).map(({ state, hp }) => ({ state, hp })), buildings: field.stats.buildings, cheats: { ...on }, helped: { ...helped },
    }),
  }, watch, arms, foes, strike, start, hiding, meter, ground, parts, openButtons(), openPour(lifetime));
}
