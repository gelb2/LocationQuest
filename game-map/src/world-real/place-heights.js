// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 장소 표시의 높이. 장소가 선 조각이 아직 없으면 가까운 조각의 땅으로 어림하고, 그 조각이 서면 바로잡는다.
 * `ground(x, z)` 는 땅의 높이, `stands(x, z)` 는 그 자리의 조각이 섰는지다. */
export function placeHeights(ground, stands) {
  let guessed = [];
  return {
    /** 새 장소들의 높이를 정한다. 앞 장소는 잊는다. */
    set(places) {
      guessed = [];
      for (const place of places) {
        if (!place.point) continue;
        place.baseY = ground(...place.point);
        if (!stands(...place.point)) guessed.push(place);
      }
    },
    /** 그사이 조각이 선 장소의 높이를 바로잡고, 장소마다 `fixed(장소, 달라진 높이)` 를 부른다. */
    settle(fixed) {
      if (!guessed.length) return;
      guessed = guessed.filter(place => {
        if (!stands(...place.point)) return true;
        const before = place.baseY;
        place.baseY = ground(...place.point);
        fixed(place, place.baseY - before);
        return false;
      });
    },
  };
}
