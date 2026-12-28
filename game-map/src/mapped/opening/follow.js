// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
/** 2D와 3D를 오갈 때 보던 가운데와 고른 장소를 잇는다. 조각을 그리는 지도끼리만 잇는다. 두 지도는 원점이 같다.
 * `chosen()` 은 고른 장소, `fresh()` 는 2D 주소가 뒤에 3D를 먼저 세워 3D가 보던 자리를 잇지 않는지다. */
export function following({ chosen, fresh }) {
  let zoom;
  /** 고른 장소의 표시, 확대와 방향은 두고 가운데만 옮긴다. */
  function centre(renderer, data, at) {
    if (renderer.wide) { renderer.restore({ target: [at[0], 0, at[1]], ...zoom !== undefined && { zoom } }); return; }
    renderer.moveTo(data.places.landmarks, at);
    const place = chosen?.();
    if (!place?.point) return;
    const view = renderer.view();
    renderer.focus(place);
    renderer.restore(view);
  }
  /** 조각을 그리는 2D 지도에서 보던 것. 다른 지도면 undefined 다. 2D의 확대는 다시 2D를 열 때 쓴다. */
  function flat({ renderer, data, live, home }) {
    if (!renderer?.wide) return undefined;
    zoom = renderer.view().zoom;
    return { at: renderer.looking(), data, live, home };
  }
  return {
    flat,
    /** 지금 지도가 보던 가운데. */
    seen: now => flat(now)?.at ?? (now.renderer?.tiled && !fresh?.() ? now.renderer.looking?.() : undefined),
    /** 새로 연 지도에서 보던 가운데로 간다. 이었으면 `true` 다. `from2d` 는 2D에서 왔는지다. */
    open(renderer, data, at, from2d) {
      const joins = Boolean(at && (renderer.wide || from2d && renderer.tiled));
      if (joins) centre(renderer, data, at);
      return joins;
    },
    /** 뒤에 세워 둔 3D 지도로 돌아왔다. `moved` 면 2D에서 구역을 바꿔 장소와 시점 복귀의 자리도 바꾼다. 투입할 자리가 정해졌으면(`aimed`) 가운데는 두고 부르는 쪽이 옮긴다. */
    back(renderer, { at, data, home }, moved, aimed) {
      if (moved && home) renderer.moveTo(data.places.landmarks, home, true);
      if (aimed) return;
      const [x, z] = renderer.looking();
      if (moved || Math.hypot(at[0] - x, at[1] - z) > 5) centre(renderer, data, at);
    },
  };
}

/** 2D 지도가 쓸 조각 목록. 받지 못하면 undefined 이고 2D 지도는 구역 하나를 그린다. */
export const flatIndex = files => files.load().catch(error => { console.error(error); });
