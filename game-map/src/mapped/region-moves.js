// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 조각 지도에서 구역을 옮기는 순서. 자료가 늦게 와도 마지막에 고른 구역만 보인다.
 * `load(id)` 는 구역의 자료를 받고, `show(id, 자료)` 는 그 구역으로 옮긴다. */
export function regionMoves({ load, show }) {
  let latest = 0;
  return async function move(id) {
    const turn = ++latest, found = await load(id);
    if (turn === latest) show(id, found);
  };
}
