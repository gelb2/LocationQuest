// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
/** 땅 위의 카메라를 장소와 동네로 옮긴다. `street`와 `given`은 측정할 때 주소로 정한 구도다. */
export function exploreView({ world, ground, cameras, places, marks, light, sample, gate, street, given, still }) {
  const above = ([x, y, z]) => [x, ground(x, z) + y, z];
  return {
    focus(place) {
      places.choose(place.id);
      if (place.live) marks.beacon.hide();
      else marks.beacon.show(place.point);
      sample.place(place.title);
      const requested = Object.hasOwn(world.streetViews, street) && world.streetViews[street];
      const preset = requested || world.streetViews.corner;
      cameras.focus(place, given ? { eye: above(given.slice(0, 3)), target: above(given.slice(3)) } : place.id === 'terminal' ? preset : undefined);
      light.relight();
      sample.label();
    },
    /** 행사와 가 볼 곳의 마크. 조각 지도에만 있다. */
    signs: marks.signs,
    reset() {
      sample.place('전체');
      cameras.reset();
      places.leave(cameras.target);
      light.relight();
      sample.label();
    },
    zoom: cameras.zoom,
    /** On a map of tiles: shows another neighbourhood and its places without opening the map again. */
    moveTo(next, [x, z], region) {
      marks.clearPins();
      world.places(next);
      marks.setPins(next);
      places.choose();
      marks.route.show();
      marks.beacon.hide();
      cameras.moveTo([x, z], region);
      light.relight();
    },
    /** The camera as it is now, and back to such a camera. */
    view: () => cameras.state,
    restore(state) {
      cameras.restore(state);
      if (cameras.overhead) places.leave(cameras.target);
      light.relight();
    },
    route(points) {
      marks.route.show(points);
      gate.mark();
    },
    detailView() {
      sample.near();
      cameras.detailView();
      light.relight();
      if (!still) cameras.arrive();
      sample.label();
    },
  };
}
