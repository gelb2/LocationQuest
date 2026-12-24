// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
/** 화면을 재는 도구(render-measure.js)에 지금 무엇을 보는지 알린다. 재지 않을 때는 적어 두기만 한다. */
export function measuredView() {
  let measure, place = '전체', camera = '전체', light = '낮';
  return {
    /** 도구를 붙인다. */
    watch(tool) { measure = tool; },
    place(title) { place = title; camera = '전체'; },
    near() { camera = '근접'; },
    light(name) { light = name; },
    label() { measure?.setView([place, camera, light].join(' · ')); },
    reset() { measure?.reset(); },
    before() { measure?.before(); },
    after(now) { measure?.after(now); },
  };
}
