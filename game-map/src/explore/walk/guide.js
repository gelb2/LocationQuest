// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { number, placeName, say, written } from '../../shared/copy/index.js';
import { metresPerMinute, reachesOnFoot, walkingNetwork, walkingRoute } from '../../mapped/walking-route.js';

/** `paused()` 가 참이면 길을 그리지 않는다. 지금 자리에서 마지막으로 고른 장소나 미션까지 걷는 길. `view()` 는 지금 보는 지도, `streets()` 는 구역의 길 자료를 준다. */
export function walkGuide({ status, note, view, streets, paused }) {
  // `shift` 는 지도를 연 뒤 옮겨 간 구역의 원점이 지도에서 놓인 자리다. 처음 연 구역이면 없다.
  let goal, walked, network, shift;
  const target = live => goal ?? live?.mission;
  return {
    get goalId() { return goal?.id; },
    aim(place) { if (!place.live && goal !== place) { goal = place; walked = undefined; } },
    /** 지도를 바꾼 뒤 같은 장소를 다시 가리킨다. */
    keep(place) { goal = place; },
    reset(moved) { goal = walked = network = undefined; shift = moved; note.hidden = true; },
    /** 그리던 길을 잊는다. 받아 둔 길 자료는 둔다. */
    forget() { goal = walked = undefined; note.hidden = true; },
    /** 내 위치를 껐다. 고른 장소는 그대로 둔다. */
    stop() { walked = undefined; note.hidden = true; },
    async draw() {
      if (paused()) return;
      const { renderer, data, live } = view(), destination = target(live), from = live?.self.point, to = destination?.point;
      if (!renderer || !from || !to) return;
      if (!reachesOnFoot(data, destination, shift)) { renderer.route(); note.hidden = true; return; }
      if (!walked || Math.hypot(from[0] - walked.from[0], from[1] - walked.from[1]) > 8) {
        if (!network) {
          const found = data.lite ? await streets().catch(() => null) : data, now = view();
          if (paused() || !found || now.renderer !== renderer || now.data !== data || now.live.self.point !== from || target(now.live) !== destination) return;
          network ??= walkingNetwork(found.mobility, found.street.crosswalks);
        }
        // 길은 구역의 원점으로 찾고 지도의 자리로 되옮긴다.
        const [dx, dz] = shift ?? [0, 0], local = ([x, z]) => [x - dx, z - dz];
        const found = walkingRoute(network, local(from), local(to));
        if (!found) return;
        walked = { from: [...from], metres: found.metres, points: found.points.map(([x, z]) => [x + dx, z + dz]) };
      }
      renderer.route(walked.points);
      const metres = Math.max(10, Math.round(walked.metres / 10) * 10);
      const minutes = Math.ceil(walked.metres / metresPerMinute);
      written(status, at => { at.textContent = say('{NAME}까지 약 {METRES}m · 걸어서 {MINUTES}분', { NAME: placeName(destination.title), METRES: number(metres), MINUTES: minutes }); });
      note.dataset.say = '횡단보도로 건너세요'; note.textContent = say(note.dataset.say);
      note.hidden = false;
    },
  };
}
