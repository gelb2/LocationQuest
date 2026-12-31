// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 유닛을 묶어 그리는 게임의 방법(battle/unit-draw.js)을 하나씩 끈다. 켜 둔 장마다 센다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wreck-acts');
const names = ['wreckLoose', 'foeLoose', 'wreckRecast', 'shadeAll'];

/** `acts` 는 지금 켠 일, `hide` 는 지금 그리지 않는 종류의 묶음이다. */
export function openWreckActs({ acts, hide, count }) {
  // 게임이 검사용으로 내놓은 `__battle.units` 의 값이다. 합치지 않은 원본 부품으로 연 판(parts=1)에는 없다.
  const grouping = globalThis.__battle?.units?.grouping;
  function set(on, hidden) {
    if (!grouping) return;
    // 그림 한 장으로 바꾸는 스위치(unit-cards.js)는 그릴 목록에서 원래 부품을 빼고 들어가므로 그 종류는 묶지 않는다.
    grouping.wrecks = !(on('wreckLoose') || on('wreckCard'));
    grouping.enemies = !(on('foeLoose') || on('foeCard'));
    grouping.rest = !on('wreckRecast');
    // 멈춘 장을 건너뛰는 스위치(shadow-dirty.js)는 카메라만 움직인 장을 모르므로 해의 카메라에 드는 그림자를 모두 그려 둔다.
    grouping.spare = !(on('shadeAll') || on('shadowDirty'));
    for (const kind of ['enemies', 'wrecks']) grouping.hidden[kind] = hidden(kind);
    grouping.hidden.wreckShadows = on('wreckShadow');
  }
  return {
    /** 이 판에서 켤 수 있는 일인가. 여기 일이 아니면 undefined. */
    has: name => names.includes(name) ? Boolean(grouping) : undefined,
    ready() {},
    changed() { set(name => acts.has(name), kind => hide.has(kind)); },
    /** 그릴 목록을 만든 뒤 한 장에 한 번 부른다. */
    step() { if (grouping) for (const name of names) if (acts.has(name)) count(name); },
    close() { set(() => false, () => false); },
  };
}
