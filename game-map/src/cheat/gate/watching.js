// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { audio } from '../../../../game-mode/src/audio/index.js';
import { field } from '../../../../game-mode/src/field/hook.js';

/** 전투의 알림을 엿들어 쏘고 맞히고 잡은 수, 난 소리, 콘솔 오류를 센다. `each` 는 전투 한 걸음마다 부른다. */
export function watchBattle(lifetime, each) {
  let seen = blank(), blame, aimed = false, turns = 0;
  const waiters = [], errors = [], base = {};

  function blank() {
    return { shots: {}, direct: {}, splash: {}, damage: {}, kills: {}, sounds: {}, fired: 0, reloads: 0, ally: 0, collapses: 0, mounted: undefined, bought: undefined };
  }
  const add = (table, key, n = 1) => { table[key] = (table[key] ?? 0) + n; };

  function listen(name, after) {
    const plain = field[name];
    field[name] = (...args) => { const value = plain?.(...args); after(...args); return value; };
  }
  listen('onShot', (kind, enemy, owner) => { if (owner?.escort) seen.ally++; else if (!enemy) add(seen.shots, kind); });
  listen('onHit', (shot, { directHitEnemy }) => {
    blame = shot.fromEnemy || shot.owner?.escort ? undefined : shot.kind;
    aimed = Boolean(directHitEnemy);
    if (blame && directHitEnemy) add(seen.direct, blame);
  });
  // 화염은 onHit 없이 바로 피해를 준다. 신의 지팡이와 반전한 전투기, 호위전차의 피해는 게임이 적는 이름(field.blame)을 쓴다.
  listen('onDamage', share => {
    const from = field.blame ?? blame ?? 'flame';
    add(seen.damage, from, share);
    if (from === 'flame') add(seen.direct, from);
    else if (!aimed) add(seen.splash, from);
    aimed = false;
  });
  listen('onKill', () => add(seen.kills, field.blame ?? blame ?? 'flame'));
  listen('onCollapse', b => { if (!b.isDeck) seen.collapses++; });
  listen('watch', () => {
    blame = undefined;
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
    abort() { for (const { reject } of waiters.splice(0)) reject(new Error('중단')); },
  };
}
