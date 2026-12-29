// 정본: [루프 결산 리포트](../../../design/BATTLE-CANON.md#루프-결산-리포트)
// 회차 결산의 집계. field.stats 의 누적값은 고치지 않고 회차를 연 때의 값을 빼서 읽는다. 저장소를 열지 않는다.
export const strikeNames = ['escortDeploy', 'iffSpoof', 'cruiseSalvo', 'rodsFromGod', 'precisionStrike'];
export const killNames = ['mbt', 'ifv', 'heli', 'jet', 'infantry'];
/** 집계의 병종 이름은 field.stats.kills 의 갈래를 읽는다. 보병은 게임에 없어 0으로 남는다. */
const counted = { mbt: 'heavy', ifv: 'light', heli: 'air', jet: 'jet', infantry: 'infantry' };

const number = value => Number.isFinite(value) && value > 0 ? value : 0;
const table = (names, read) => Object.fromEntries(names.map(name => [name, number(read(name))]));

/** 전투를 연 뒤의 누적값. */
function totals(field) {
  const stats = field.stats ?? {};
  return {
    distanceM: number(stats.driven),
    elapsedSec: number(field.clock),
    killsByKind: table(killNames, name => stats.kills?.[counted[name]]),
    scrapEarned: Number.isFinite(stats.scrapEarned) ? stats.scrapEarned : undefined,
    buildingsDestroyed: number(stats.buildings),
    breachUsed: stats.breachUsed && table(strikeNames, name => stats.breachUsed[name]),
    breachKills: stats.breachKills && table(strikeNames, name => stats.breachKills[name]),
  };
}

export function loopTally(field) {
  let base = totals(field), carried;
  /** 저장해 둔 값에 연 때부터 늘어난 값을 더한다. 저장에 빠진 값은 0이고, 어느 쪽에도 없는 값은 비운다. */
  function run() {
    const now = totals(field);
    const add = read => number(read(carried ?? {})) + Math.max(0, number(read(now)) - number(read(base)));
    const has = key => now[key] !== undefined || carried?.[key] !== undefined;
    return {
      distanceM: add(each => each.distanceM),
      elapsedSec: add(each => each.elapsedSec),
      killsByKind: table(killNames, name => add(each => each.killsByKind?.[name])),
      scrapEarned: has('scrapEarned') ? add(each => each.scrapEarned) : undefined,
      buildingsDestroyed: add(each => each.buildingsDestroyed),
      breachUsed: has('breachUsed') ? table(strikeNames, name => add(each => each.breachUsed?.[name])) : undefined,
      breachKills: has('breachKills') ? table(strikeNames, name => add(each => each.breachKills?.[name])) : undefined,
    };
  }
  return {
    /** 새 회차. `saved` 는 화면을 다시 열 때 이어받는 `checkpoint()` 값이다. */
    open(saved) {
      base = totals(field);
      carried = saved && typeof saved === 'object' ? saved : undefined;
    },
    checkpoint: run,
    /** `endReason` 은 'arrived' · 'destroyed' · 'aborted'. */
    report(endReason) {
      const report = run();
      report.killsByKind.total = killNames.reduce((sum, name) => sum + report.killsByKind[name], 0);
      return { ...report, endReason };
    },
  };
}

/** 가장 많은 전과 갈래. 같으면 표의 앞 갈래이고, 전과가 없으면 값이 없다. */
export function topKind({ killsByKind, buildingsDestroyed }) {
  let top, most = 0;
  for (const [name, count] of [...killNames.map(name => [name, killsByKind[name]]), ['buildings', buildingsDestroyed]]) {
    if (count > most) { top = name; most = count; }
  }
  return top;
}

/** 결산 한 줄. 종료 이유의 문장 뒤에 최다 전과의 문장을 붙인다. */
export function verdict(report, sentences, joiner = ' ') {
  return [sentences[report.endReason], sentences.top[topKind(report)]].filter(Boolean).join(joiner);
}

export function clockText(seconds) {
  const all = Math.floor(seconds), two = value => String(value).padStart(2, '0');
  const hours = Math.floor(all / 3600), minutes = Math.floor(all / 60) % 60;
  return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(all % 60);
}
