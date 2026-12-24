// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 만드는 중인 묶음은 장면에 붙기 전까지 조각의 묶음에 들어 있지 않다. 그사이 조각이 떠나도 빌린 것과 GPU 자원을 돌려주도록 `tile.loose` 에 적어 둔다.

/** 묶음 하나를 만들기 시작한다. `steps` 는 그 묶음을 만드는 생성 함수다. */
export function beginPart(tile, group, steps) {
  tile.loose.set(group, steps);
  return steps;
}

/** 장면에 붙었거나 비어서 붙일 것이 없는 묶음은 더 적어 두지 않는다. */
export const joinPart = (tile, group) => { tile.loose.delete(group); };

function stop(steps) {
  // 생성 함수의 finally 가 빌린 것을 돌려준다.
  try { steps.return(); } catch (error) { console.error(error); }
}

/** 떠나는 조각이 만들던 일을 모두 멈춘다. 붙지 못한 묶음을 돌려주므로 조각의 묶음과 함께 해제한다. */
export function leaveParts(tile) {
  const groups = [...tile.loose.keys()], running = [...tile.loose.values()];
  tile.loose.clear();
  running.forEach(stop);
  return groups;
}

/** 묶음 하나를 버린다. 만들다 만 물체는 `release` 가 해제하고, 묶음은 비운 채 남는다. */
export function dropPart({ tile, group, steps }, release) {
  joinPart(tile, group);
  stop(steps);
  try { release(group); } catch (error) { console.error(error); }
  group.clear();
}

/** 오류가 난 단계를 뺀다. 조각의 자료를 읽지 못했으면 그 자료로 만들 나머지 단계도 뺀다. */
export function failPart(part, release) {
  const { tile, label } = part;
  dropPart(part, release);
  if (label !== 'prepare') return;
  tile.broken = true;
  tile.tasks.length = tile.resumed.length = 0;
  tile.pieces = undefined;
}

/** 남은 기본 단계가 없으면 조각을 마친 것으로 바꾼다. 가까이에서만 보이는 단계는 세지 않는다. */
export function settleTile(tile) {
  if (tile.state === 'gone' || tile.tasks.some(task => task.klass < 2) || tile.resumed.length || tile.parked) return false;
  tile.state = 'built';
  return true;
}
