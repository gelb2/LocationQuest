// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 게이지와 발동 조건. 값은 메모리에만 있고 저장은 체크포인트가 모아서 한다. 화면과 입력은 breach-hud.js 다.

/** 발동에 드는 게이지(%)와 화면 이름. 차례는 단추와 숫자 키의 차례다. */
export const strikes = [
  { name: 'escortDeploy', label: '호위전차 투입', cost: 35 },
  { name: 'iffSpoof', label: '피아식별 반전', cost: 50 },
  { name: 'cruiseSalvo', label: '순항 미사일 살보', cost: 25 },
  { name: 'rodsFromGod', label: '신의 지팡이', cost: 25 },
  { name: 'precisionStrike', label: '정밀공습', cost: 15 },
];
/** 타격의 말풍선, 무전, 강하가 잇따르는 간격(초). */
export const beat = .25;
/** 게이지 충전량(%). `damage` 는 적 한 기의 체력을 0까지 깎았을 때의 합이다. */
export const charge = { kill: { heavy: 1, light: .5, air: 1, jet: 1 }, damage: .2, scan: 10 };

export const breachTally = () => ({ escortDeploy: 0, iffSpoof: 0, cruiseSalvo: 0, rodsFromGod: 0, precisionStrike: 0 });
const key = 'lq:breach';

/** `strike(name, picked)` 는 발동할 때마다 부른다. `picked` 는 지면을 골라 발동했는지다. */
export function openBreach({ field, records, strike = () => {} }) {
  let gauge = 0, aiming = -1;
  const runs = strikes.map(() => null);
  const serialize = () => JSON.stringify({ gauge });
  function set(value) {
    const next = Math.max(0, Math.min(100, value));
    if (next === gauge) return;
    gauge = next;
    records?.mark(key, serialize);
  }
  const ready = i => Boolean(runs[i]) && gauge >= strikes[i].cost && runs[i].available?.() !== false
    && (runs[i].again || !(runs[i].left?.() > 0));
  function launch(i, point) {
    const { name, cost } = strikes[i];
    aiming = -1;
    if (!ready(i) || runs[i].run(point) === false) return false;
    set(gauge - cost);
    field.stats.breachUsed[name]++;
    strike(name, Boolean(point));
    return true;
  }
  const breach = field.breach = {
    get gauge() { return gauge; },
    /** 지면을 고르는 중인 차례. 아니면 -1. */
    get aiming() { return aiming; },
    ready,
    built: i => Boolean(runs[i]),
    /** 발동 중인 타격의 남은 시간(초). */
    left: i => runs[i]?.left?.() ?? 0,
    /**
     * 타격을 끼운다. `run(point)` 가 false 를 돌려주면 게이지를 쓰지 않는다. `radius` 가 있으면 지면을 고른 뒤 그 자리를 받는다.
     * `available()` 이 false면 맞힐 적이 없는 동안 단추도 꺼진다.
     * `again` 이면 발동 중에도 다시 부를 수 있다. `left()` 는 남은 시간, `step()` 은 전투 걸음마다 부르는 일이다. 끼우지 않은 타격은 단추도 키도 없다.
     */
    install(name, action) { runs[strikes.findIndex(item => item.name === name)] = action; },
    kill(enemy) {
      const kind = enemy.isJet ? 'jet' : enemy.kind;
      set(gauge + (charge.kill[kind] ?? 0));
      if (field.blame) field.stats.breachKills[field.blame]++;
    },
    damage(share) { set(gauge + share * charge.damage); },
    scan() { set(gauge + charge.scan); },
    /** 단추나 숫자 키. 조준하던 타격을 다시 누르면 취소다. */
    press(i) {
      if (aiming === i) { aiming = -1; return; }
      if (!ready(i)) return;
      if (runs[i].radius) aiming = i;
      else launch(i);
    },
    cancel() { const was = aiming >= 0; aiming = -1; return was; },
    /** 고른 지면에 발동한다. */
    fire(point) { return aiming >= 0 && launch(aiming, point); },
    step() {
      if (aiming >= 0 && !ready(aiming)) aiming = -1;
      for (let i = 0; i < runs.length; i++) runs[i]?.step?.();
    },
    /** 새 작전은 0에서, 이어 하는 작전은 저장한 값에서 시작한다. */
    start(fresh) {
      let saved;
      try { saved = fresh ? undefined : JSON.parse(records?.getItem(key)); } catch { /* 0에서 시작한다 */ }
      set(Number.isFinite(saved?.gauge) ? saved.gauge : 0);
      aiming = -1;
    },
    dispose() { if (field.breach === breach) field.breach = undefined; },
  };
  return breach;
}
