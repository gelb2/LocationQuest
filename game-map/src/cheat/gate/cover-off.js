// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [건물에 가린 것은 보내지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 켜면 조각의 가리개 목록(world-real/occlusion-houses.js)을 치워, 건물에 가린 것도 모두 보낸다. 가리개가 없는 장은 게임이 깊이 그림을 비우고 모든 물음에 바로 "보인다"고 답하므로 고르는 계산도 함께 빠진다.
// 시야 밖 컬링과 그리는 끝, 건물을 옅게 하는 일(occlusion)은 그대로다. 새로 선 조각의 목록은 그 장의 그리기 때 치우므로 한 장 늦게 빠진다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:cover-off');

/** `tiles()` 는 지금 서 있는 조각이다. */
export function openCoverOff({ renderer, count, tiles = () => [] }) {
  const { render } = renderer, kept = new WeakMap();
  let on = false;
  const sweep = () => { for (const tile of tiles()) if (tile.coverHouses) { kept.set(tile, tile.coverHouses); tile.coverHouses = undefined; } };
  const mine = (from, camera, ...rest) => {
    if (on && !from.isMesh && !camera.userData.mirrored) { sweep(); count(); }
    return render.call(renderer, from, camera, ...rest);
  };
  if (render) renderer.render = mine;
  return {
    has: () => [...tiles()].some(tile => tile.coverHouses || kept.has(tile)),
    start() {
      on = true;
      sweep();
      return () => { on = false; for (const tile of tiles()) if (kept.has(tile)) { tile.coverHouses ??= kept.get(tile); kept.delete(tile); } };
    },
    close() { if (renderer.render === mine) renderer.render = render; },
  };
}
