// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 무너지지 않은 벽은 다음에 같은 조각을 지을 때 새 도형에 상태만 옮긴다.
// 건물이나 메시를 그대로 쥐면 닫은 조각의 지형과 외벽 버퍼까지 남는다.
export function wallDamage() {
  const left = new Map();
  return {
    leave(b) {
      if (b.state !== 'intact' || !(b.hp < b.maxHp || b.pushed || b.targetLean)) return;
      const { hp, damageStage, pushed, hold, leanAngle, targetLean } = b;
      left.set(b.key, { hp, damageStage, pushed, hold, leanAngle, targetLean,
        push: b.push?.slice() ?? null, axis: b.leanAxis.toArray() });
    },
    open(b) {
      const mark = left.get(b.key);
      if (!mark) return false;
      left.delete(b.key);
      const { axis, ...values } = mark;
      Object.assign(b, values);
      b.leanAxis.fromArray(axis);
      return true;
    },
    clear() { left.clear(); },
  };
}

// 금은 기존 64개 조각을 돌려 쓴다. 자리를 돌려줄 때 층과 분리하고,
// 사이에 다른 건물이 쓰지 않은 금만 원래 층의 같은 자리에 다시 붙인다.
export function wallCracks(pool) {
  const owners = new Map();
  let next = 0;
  return {
    take(b, layer) {
      const mark = pool[next];
      next = (next + 1) % pool.length;
      owners.set(mark, { key: b.key, layer });
      b.tiers[layer].grp.add(mark);
      return mark;
    },
    leave(b) {
      for (const [mark, owner] of owners) if (owner.key === b.key) mark.removeFromParent();
    },
    open(b) {
      for (const [mark, owner] of owners) if (owner.key === b.key) b.tiers[owner.layer]?.grp.add(mark);
    },
    clear() {
      for (const mark of owners.keys()) mark.removeFromParent();
      owners.clear();
      next = 0;
    },
  };
}
