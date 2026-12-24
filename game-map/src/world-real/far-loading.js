// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
const first = 5000, most = 60000;

/** 먼 땅과 그 부품(한강, 명소)을 받는 차례. 받은 부품은 한 번만 받아 이어 쓴다. 못 받은 것은 기억하지 않고, 5초부터 두 배씩 늘려 60초까지 쉬었다가 못 받은 것만 다시 받는다.
 * `parts` 는 부품마다 받는 함수, `ground(parts, ...args)` 는 땅을 받는 함수다. `args` 의 첫 값은 좁혀 받을 자리이고, 좁혀 받지 못하면 도시 전체를 받는다. */
export function farLoading({ parts, ground, accept, wait, stopped, report = console.error, now = () => performance.now() }) {
  const kept = {}, names = Object.keys(parts);
  let expanding = false, delay = 0, retryAt = 0;
  const part = name => kept[name] ??= parts[name]().catch(async error => {
    await wait();
    if (stopped()) throw error;
    return parts[name]();
  }).catch(error => {
    kept[name] = undefined;
    if (!stopped()) report(error);
  });
  const settle = whole => {
    expanding = false;
    delay = whole ? 0 : Math.min(most, delay * 2 || first);
    retryAt = now() + delay;
  };
  async function take(args) {
    const having = Object.fromEntries(names.map(name => [name, part(name)]));
    try {
      const made = await ground(having, ...args);
      await Promise.all(Object.values(having));
      accept(made);
      return names.every(name => kept[name]);
    } catch (error) {
      if (stopped()) return false;
      if (args[0]) {
        await wait();
        if (!stopped()) return take([]);
      } else report(error);
      return false;
    }
  }
  return {
    /** 땅을 받는 중이다. */
    get expanding() { return expanding; },
    /** 못 받은 것을 다시 받을 때가 됐다. */
    get due() { return delay > 0 && !expanding && now() >= retryAt; },
    async open(...args) {
      expanding = true;
      settle(await take(args));
    },
    /** 땅은 있고 부품만 없을 때 부품만 다시 받는다. 다 받았으면 땅을 새로 엮도록 참을 돌려준다. */
    async mend() {
      expanding = true;
      await Promise.all(names.map(part));
      const whole = names.every(name => kept[name]);
      settle(whole);
      return whole;
    },
  };
}
