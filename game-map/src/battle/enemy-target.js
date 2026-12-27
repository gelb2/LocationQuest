// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
/**
 * 적이 누구를 노리는지 정하는 한 곳이다. `field.enemyTarget(kind, country, by)` 의 `kind` 는 `heavy`·`light`·`air`·`jet` 이다.
 * `by` 는 쏘는 적이다. 전투기가 등장하기 전에 들어올 길을 정할 때는 아직 없어 undefined 다.
 * undefined 는 플레이어 전차, null 은 노릴 것이 없음, 그 밖에는 `root` 와 `alive` 가 있는 대상이다.
 * 규칙은 앞에서부터 물어 undefined 가 아닌 첫 답을 쓴다. 표적을 새로 고를 때만 부른다.
 */
export function wireEnemyTargets(field, rules) {
  field.enemyTarget = (kind, country, by) => {
    for (let i = 0; i < rules.length; i++) {
      const target = rules[i](kind, country, by);
      if (target !== undefined) return target;
    }
  };
  return () => { field.enemyTarget = undefined; };
}
