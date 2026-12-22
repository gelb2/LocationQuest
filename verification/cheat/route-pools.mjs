// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

// page.evaluate로 보낸다. 두 표본 사이에 들어왔다가 나간 조각은 세지 않는다.
export function watchPools(page = window) {
  const slots = new WeakSet(), seen = new WeakSet();
  let assigned = 0, reused = 0;
  page.lapPools = () => {
    const { field, units } = page.__battle;
    for (const tile of field.tiles.values()) {
      if (seen.has(tile)) continue;
      seen.add(tile);
      assigned++;
      if (slots.has(tile.slot)) reused++;
      else slots.add(tile.slot);
    }
    return { slots: { assigned, reused, unique: assigned - reused }, units: units.inventory() };
  };
}

export function checkPools({ slots, units }, finished = false) {
  assert.equal(units.kinds, 32, '준비한 기종 수 변경');
  assert.equal(units.active + units.free, 232, '준비한 사본 수 변경');
  assert.equal(units.taken - units.returned, units.active, '출격·반납과 사용 중인 사본 수 불일치');
  assert.ok(units.reused <= units.returned && units.wrecks <= units.active && units.resetting <= units.free,
    '사본 반납 또는 잔해 점유 불일치');
  assert.ok(slots.unique > 0 && slots.unique <= 16, '서울 지도 칸 수 초과 또는 미측정');
  if (finished) {
    assert.ok(slots.reused > 0, '다른 조각이 칸을 다시 쓴 기록 없음');
    assert.ok(units.reused > 0, '반납한 적 사본을 다시 쓴 기록 없음');
  }
}
