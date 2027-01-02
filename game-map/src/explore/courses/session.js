// 정본: [서울 관광코스 화면](../../../../design/UI-CANON.md#서울-관광코스-화면)
import { courseOf, courses, lineOf, placesOf, samplesOf } from './catalog.js';

/** 코스를 보는 동안에만 1초마다 `run` 을 부른다. 코스를 보지 않을 때와 전투 중에는 타이머가 없다. */
export function makeBeat(run, { start = setInterval, stop = clearInterval } = {}) {
  let timer;
  return on => {
    if (on === (timer !== undefined)) return;
    if (on) timer = start(run, 1000);
    else { stop(timer); timer = undefined; }
  };
}

/**
 * 연 코스와 지금 장소. 이 값은 여기서만 바꾼다.
 * `map` 은 지도에 시킬 일, `write(코스, 장소, 자리)` 는 주소에 적는 일, `changed` 는 화면을 다시 그리는 일이다.
 */
export function makeSession({ map, write, changed, list = courses }) {
  let open;
  const now = () => open && { course: open.course, stop: open.stop };
  const read = () => open.samples.map(point => map.height(...point));
  const lift = () => { for (const place of open.places) place.baseY = map.height(...place.point); };

  function clear(kept) {
    open = undefined;
    if (!kept) write();
    changed();
  }
  function go(stop) {
    if (!open?.places[stop] || !map.ready()) return;
    open.stop = stop;
    open.held = false;
    map.focus(open.places[stop]);
    write(open.course.id, stop + 1, open.course.stops[stop].at);
    changed();
  }
  return {
    now,
    open(id, stop = 0) {
      const course = courseOf(id, list);
      if (!course || !map.ready()) return false;
      const places = placesOf(course, map.point), line = lineOf(course, map.point);
      const first = places[stop] ? stop : 0;
      open = { course, places, line, samples: samplesOf(line), stop: first };
      map.show(places, places[first].point);
      open.heights = read();
      map.route(line);
      go(first);
      return true;
    },
    go,
    step: by => open && go(open.stop + by),
    /** 표식을 누르면 부른다. 코스를 보는 동안에는 모든 표식을 여기서 받는다. */
    pick(index) {
      if (!open) return false;
      go(index);
      return true;
    },
    /** 사람이 지도를 움직이면 늦게 온 높이에 카메라를 맞추지 않는다. */
    hold() { if (open) open.held = true; },
    /** 늦게 온 지도 조각의 높이에 길과 표식을 맞춘다. 높이가 그대로면 아무것도 하지 않는다. */
    follow() {
      if (!open || !map.ready()) return;
      const heights = read();
      if (heights.every((height, index) => Math.abs(height - open.heights[index]) < .05)) return;
      const place = open.places[open.stop], before = place.baseY;
      open.heights = heights;
      lift();
      map.route(open.line);
      if (!open.held && Math.abs(place.baseY - before) > 3) map.focus(place);
    },
    /** 코스를 끝낸다. `kept` 이면 주소는 그대로 둔다. */
    end(kept = false) {
      if (!open) return;
      if (map.ready()) { map.route(); map.back(); }
      clear(kept);
    },
    /** 지도가 이미 바뀌었을 때 지도에 손대지 않고 잊는다. */
    drop() { if (open) clear(false); },
  };
}
