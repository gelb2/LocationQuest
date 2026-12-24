// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드(LQ_CHEAT=1)에서만 battle/index.js 가 부른다. 전투는 이 폴더를 모른다.
import { openGate, kindNames, WEAPON_CATALOG, strikes } from './gate.js';
import { mountPanel } from './panel.js';
import { sweep } from './sweep.js';

export function openCheat(game) {
  const { lifetime } = game, gate = openGate(game);
  let running, report;
  const panel = mountPanel({ gate, run, stop: gate.abort });
  /** 모두 돌리기. 화면의 단추와 창 없는 검사가 같은 함수를 부른다. */
  function run(options = {}) {
    running ??= sweep(gate, { ...options, changed(next) { report = next; panel.show(next); } }).then(done => {
      console.log('[치트 검사] ' + JSON.stringify(done));
      return done;
    }).finally(() => { running = undefined; panel.idle(); });
    return running;
  }
  const page = window.__lqCheat = {
    catalog: () => ({ weapons: Object.keys(WEAPON_CATALOG), strikes: strikes.map(item => item.name), kinds: Object.keys(kindNames), places: gate.places().map(place => place.name) }),
    state: () => ({ ...gate.state(), running: report?.running, errors: [...gate.errors] }),
    cheats: gate.cheats,
    spawn: (kind, count, reach) => gate.spawn(kind, count, reach),
    /** 시작 조건. 준 값만 바꾼다. */
    async start({ place, hour, level, round, cheats } = {}) {
      if (cheats) gate.cheats(cheats);
      if (place) await gate.move(place);
      if (hour !== undefined) gate.clock(hour);
      if (level) gate.waves(level);
      if (round !== undefined) gate.round(round);
    },
    run, stop: gate.abort,
    get report() { return report; },
  };
  lifetime.defer(() => { gate.abort(); panel.close(); if (window.__lqCheat === page) delete window.__lqCheat; });
}
