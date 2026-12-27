// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { audio } from '../../../../game-mode/src/audio/index.js';
import { field } from '../../../../game-mode/src/field/hook.js';

/** 읽기 창구(battle/probe.js)로 쏘고 맞히고 잡은 수, 난 소리, 콘솔 오류를 센다. `each` 는 전투 한 걸음마다 부른다. */
export function watchBattle(lifetime, probe, each) {
  let seen = blank(), aimed = false, turns = 0;
  const waiters = [], sleepers = new Set(), errors = [], base = {};

  function blank() {
    return { shots: {}, direct: {}, splash: {}, damage: {}, kills: {}, sounds: {}, fired: 0, reloads: 0, ally: 0, collapses: 0, mounted: undefined, bought: undefined };
  }
  const add = (table, key, n = 1) => { table[key] = (table[key] ?? 0) + n; };

  probe.watch('shot', ({ weapon, by }) => { if (by === 'escort') seen.ally++; else if (by === 'tank') add(seen.shots, weapon); });
  probe.watch('hit', ({ weapon, by, direct }) => { aimed = direct; if (by === 'tank' && direct) add(seen.direct, weapon); });
  // 신의 지팡이와 반전한 전투기, 호위전차의 피해는 게임이 적는 이름으로 온다.
  probe.watch('damage', ({ from, share }) => {
    add(seen.damage, from, share);
    if (from === 'flame') add(seen.direct, from);
    else if (!aimed) add(seen.splash, from);
    aimed = false;
  });
  probe.watch('kill', ({ from }) => add(seen.kills, from));
  probe.watch('collapse', ({ deck }) => { if (!deck) seen.collapses++; });
  probe.watch('tick', () => {
    turns++;
    each();
    for (let i = waiters.length - 1; i >= 0; i--) {
      const waiter = waiters[i], done = waiter.test();
      if (!done && field.clock < waiter.end) continue;
      waiters.splice(i, 1);
      waiter.resolve(Boolean(done));
    }
  });
  const report = text => { if (errors.length < 60) errors.push(String(text).slice(0, 400)); };
  const failed = event => report(event.reason?.stack ?? event.reason ?? event.error?.stack ?? event.message);
  addEventListener('error', failed); addEventListener('unhandledrejection', failed);
  const { error: plainError } = console;
  console.error = (...args) => { report(args.map(arg => arg?.stack ?? arg).join(' ')); plainError.apply(console, args); };
  lifetime.defer(() => { removeEventListener('error', failed); removeEventListener('unhandledrejection', failed); console.error = plainError; });

  const soundsNow = () => { for (const [name, sound] of audio.polyphony.sounds) base[name] = sound.played; };
  return {
    errors,
    /** 지금까지 지난 걸음의 수. */
    get turns() { return turns; },
    begin() { seen = blank(); aimed = false; soundsNow(); return seen; },
    get seen() { for (const [name, sound] of audio.polyphony.sounds) { const n = sound.played - (base[name] ?? 0); if (n) seen.sounds[name] = n; } return seen; },
    /** 엿들은 표 그대로다. 소리는 더하지 않는다. */
    get tally() { return seen; },
    until(test, seconds) { return new Promise((resolve, reject) => waiters.push({ test, end: field.clock + seconds, resolve, reject })); },
    /** 벽시계로 `seconds` 초를 기다린다. 멈춘 전투에는 걸음이 오지 않아 `until` 이 끝나지 않는다. */
    rest(seconds) {
      return new Promise((resolve, reject) => {
        const sleeper = { reject, timer: setTimeout(() => { sleepers.delete(sleeper); resolve(); }, seconds * 1000) };
        sleepers.add(sleeper);
      });
    },
    abort() {
      const stopped = new Error('중단');
      for (const { reject } of waiters.splice(0)) reject(stopped);
      for (const { reject, timer } of sleepers) { clearTimeout(timer); reject(stopped); }
      sleepers.clear();
    },
  };
}
