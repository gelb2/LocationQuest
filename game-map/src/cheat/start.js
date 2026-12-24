// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 시작 조건을 바꾸기 전에 값을 모두 확인한다. 하나라도 틀리면 아무것도 바꾸지 않고 이유를 준다.

/** `known` 은 { places, cheats, slots, weapons, lastLevel }. 틀린 까닭의 목록을 돌려준다. 비면 모두 맞다. */
export function startFaults(wanted, known) {
  const faults = [], whole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  const { place, hour, level, round, cheats, loadout, ...rest } = wanted ?? {};
  for (const name of Object.keys(rest)) faults.push('없는 시작 조건 ' + name);
  if (place !== undefined && !known.places.includes(place)) faults.push('없는 위치 ' + place);
  if (hour !== undefined && !whole(hour, 0, 23)) faults.push('시각은 0~23 ' + hour);
  if (level !== undefined && !whole(level, 1, known.lastLevel)) faults.push('단계는 1~' + known.lastLevel + ' ' + level);
  if (round !== undefined && !whole(round, 0, 99)) faults.push('회차는 0~99 ' + round);
  for (const [name, value] of Object.entries(cheats ?? {})) if (!known.cheats.includes(name) || typeof value !== 'boolean') faults.push('없는 치트이거나 참·거짓이 아님 ' + name);
  for (const [slot, id] of Object.entries(loadout ?? {})) if (!known.slots.includes(slot) || id !== null && !known.weapons.includes(id)) faults.push('없는 자리나 부포 ' + slot + ' ' + id);
  return faults;
}
