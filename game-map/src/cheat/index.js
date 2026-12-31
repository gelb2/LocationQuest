// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드(LQ_CHEAT=1)에서만 battle/index.js 가 부른다. 전투는 이 폴더를 모른다.
import { cheatNames, openGate, kindNames, lastLevel, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG, strikes } from './gate.js';
import { mountPanel } from './panel.js';
import { switches } from './parts/kinds.js';
import { pours } from './parts/pour.js';
import { measureParts } from './parts/run.js';
import { startFaults } from './start.js';
import { stress } from './stress.js';
import { sweep } from './sweep.js';

const later = 'cheat-start', off = Object.fromEntries(Object.keys(cheatNames).map(name => [name, false]));

export function openCheat(game) {
  const { lifetime } = game, gate = openGate(game);
  let running, report, told = 0;
  // 화면의 단추로 돌릴 때 더할 조건. 5분 안에 끝나야 하는 맥 검사는 나눠 보기를 따로 돌린다.
  const options = {};
  const panel = mountPanel({ gate, run, stop: gate.abort, turn, measure: runParts });
  /** 한 항목이 끝날 때마다 콘솔에 남긴다. 도중에 탭이 멎어도 어디까지 했는지 안다. */
  function tell({ rows }) {
    if (rows.length < told) told = 0;
    for (; told < rows.length; told++) console.log('[치트 항목] ' + JSON.stringify(rows[told]));
  }
  /** 모두 돌리기. 화면의 단추와 창 없는 검사가 같은 함수를 부른다. */
  function run(wanted = {}) {
    running ??= sweep(gate, { ...options, ...wanted, changed(next) { report = next; panel.show(next); tell(next); } }).then(done => {
      console.log('[치트 검사] ' + JSON.stringify(done));
      return done;
    }).finally(() => { running = undefined; panel.idle(); });
    return running;
  }
  /** 극단시험. 10초마다 받은 결과를 치트 앱에는 넘기고, 브라우저에는 콘솔로 남긴다. 게임의 단추를 누르는 시험이라 도는 동안에는 치트 단추와 판을 치운다. */
  function runStress(wanted = {}) {
    if (running) return running;
    panel.away(true);
    running = stress(gate, { ...wanted, told(next) {
      page.stress = next;
      const text = JSON.stringify(next);
      if (globalThis.lqStressTell) globalThis.lqStressTell(text); else if (next.complete) console.log('[극단시험] ' + text);
    } }).finally(() => { running = undefined; panel.away(false); panel.idle(); });
    return running;
  }
  /** 끌 것을 정한다. 빈 목록이면 모두 되돌린다. 재는 동안에는 재는 쪽이 정하므로 받지 않는다. */
  function turn(ids = []) {
    if (running) throw new Error('재는 동안에는 바꿀 수 없습니다');
    if (ids.length) gate.switches.open().set(ids); else gate.switches.close();
    return ids;
  }
  /** 항목마다의 몫 재기. 10초마다 받은 결과를 치트 앱에는 넘기고, 브라우저에는 끝난 것만 콘솔로 남긴다. */
  function runParts(wanted = {}) {
    running ??= measureParts(gate, wanted, {
      pours: Object.keys(pours), device: () => globalThis.lqDevice, build: { name: globalThis.lqRun?.build, commit: globalThis.lqRun?.commit, device: globalThis.lqRun?.device },
      told(next) {
        page.parts = next;
        panel.showParts(next);
        if (globalThis.lqPartsTell) globalThis.lqPartsTell(JSON.stringify(next)); else if (next.complete) console.log('[기여도] ' + JSON.stringify(next));
      },
    }).finally(() => { running = undefined; panel.idle(); });
    return running;
  }
  /** 시작 조건. 값을 모두 확인한 뒤 준 것만 바꾼다. 새로 시작하면 치트는 모두 꺼지고 `cheats` 로 준 것만 켜진다. */
  async function start(wanted = {}) {
    const faults = startFaults(wanted, { places: gate.places().map(place => place.name), cheats: Object.keys(cheatNames), slots: SLOT_IDS, weapons: SECONDARY_IDS, lastLevel });
    if (faults.length) throw new Error(faults.join(', '));
    const { round, ...rest } = wanted;
    // 회차는 화면을 다시 열어야 바뀐다. 나머지 조건은 다시 연 뒤에 이어서 건다.
    if (round !== undefined) { sessionStorage.setItem(later, JSON.stringify(rest)); gate.round(round); return; }
    gate.cheats({ ...off, ...rest.cheats });
    for (const [slot, id] of Object.entries(rest.loadout ?? {})) gate.choose(slot, id);
    if (rest.place) await gate.move(rest.place);
    if (rest.hour !== undefined) gate.clock(rest.hour);
    if (rest.level) gate.waves(rest.level);
  }
  const page = window.__lqCheat = {
    catalog: () => ({ weapons: Object.keys(WEAPON_CATALOG), strikes: strikes.map(item => item.name), kinds: Object.keys(kindNames), places: gate.places().map(place => place.name) }),
    state: () => ({ ...gate.state(), running: report?.running, errors: [...gate.errors] }),
    cheats: gate.cheats,
    spawn: (kind, count, reach) => gate.spawn(kind, count, reach),
    start,
    run, runStress, options, stop: gate.abort,
    /** 끌 수 있는 것의 목록과 끄기, 한 장마다 빠진 수, 재기, 이펙트 계속 넣기. */
    switches: () => switches.map(({ id, no, name }) => ({ id, no, name })), turn, missed: () => gate.switches.on ? gate.switches.open().counts() : undefined, runParts,
    pours: () => Object.fromEntries(Object.entries(pours).map(([id, { name }]) => [id, name])), pour: gate.pour,
    get report() { return report; },
  };
  const waiting = sessionStorage.getItem(later);
  if (waiting) { sessionStorage.removeItem(later); void gate.until(() => true, 1).then(() => start(JSON.parse(waiting))); }
  // 치트 앱은 켜자마자 극단시험을 시작한다. 로딩 막이 걷힌 뒤 첫 걸음을 기다린다.
  if (globalThis.lqStress) void gate.until(() => gate.clockNow > 1, 60).then(() => runStress(globalThis.lqStress));
  if (globalThis.lqParts) void gate.until(() => gate.clockNow > 1, 60).then(() => runParts(globalThis.lqParts));
  const sumBytes = value => typeof value === 'number' ? value : value && typeof value === 'object' ? Object.values(value).reduce((sum, item) => sum + (sumBytes(item) ?? 0), 0) : null;
  function logResources(phase) {
    try {
      const state = gate.state(), memory = game.renderer?.info?.memory, resources = window.__lqResources?.();
      console.log('[자원] ' + JSON.stringify({
        phase, clock: state.clock, wave: state.wave, alive: state.alive, buildings: state.buildings,
        geometries: memory?.geometries ?? resources?.map?.geometries ?? null,
        textures: memory?.textures ?? resources?.map?.textures ?? null,
        programs: game.renderer?.info?.programs?.length ?? resources?.map?.programs ?? null,
        tiles: resources?.map?.tiles ?? null,
        heldBytes: sumBytes(resources?.map?.heldBytes),
        propBytes: sumBytes(resources?.map?.propBytes),
        shelf: resources?.shelf ?? null,
        soundtrack: resources?.soundtrack ?? null,
      }));
    } catch { /* 관측 실패가 전투나 정리를 막지 않는다. */ }
  }
  logResources('enter');
  const resourceTimer = setInterval(() => logResources('tick'), 30000);
  resourceTimer.unref?.();
  lifetime.defer(() => { clearInterval(resourceTimer); logResources('leave'); gate.abort(); panel.close(); if (window.__lqCheat === page) delete window.__lqCheat; });
}
