// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기) · [이어진 지도](../../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { roadDeadline } from '../tile-stream.js';
import { refreshTime } from './refresh.js';

// Building the surroundings takes what the picture leaves of a frame, short of a margin for the browser's own work.
// The numbers are for a 60 Hz screen (16.7 ms); on a faster one they shrink with its frame (refresh.js), so building never holds it at 60.
// A late frame widens the margin; a run of frames on time narrows it, so each device finds what it can spare.
// At least 9 ms of every frame is left to the browser: its garbage collector keeps up with what building throws away.
const growMargin = { start: 9, least: 9, most: 12, late: 20, wider: 1.5, narrower: .5, run: 60 };
// A frame whose own work took longer than this many milliseconds has no room for the light of a running clock or to warm a tile.
const roomy = 9;

/** 남는 시간에 지도의 둘레와 조각을 짓는다. */
function spareTime({ world, mode, gate }) {
  let growing = true, margin = growMargin.start, onTime = 0, waited = 0;
  return {
    get growing() { return growing; },
    more() { growing = true; },
    step(began, gap, pace) {
      if (gap > growMargin.late * pace) [margin, onTime] = [Math.min(growMargin.most, margin + growMargin.wider), 0];
      else if (++onTime >= growMargin.run) [margin, onTime] = [Math.max(growMargin.least, margin - growMargin.narrower), 0];
      // Under sustained load, keep the next road moving forward one short step at a time.
      const session = mode()?.now, now = performance.now(), until = began + (16.7 - margin) * pace, spare = now < until;
      const maxWait = (session ? 3 : growMargin.run / 2) / pace;
      waited = spare ? 0 : waited + 1;
      const deadline = roadDeadline(now, until, waited, session && world.roadPending);
      growing = world.grow(deadline, waited >= maxWait);
      if (waited >= maxWait || deadline > until) waited = 0;
      gate.mark();
    },
  };
}

/** 화면 갱신마다 한 번 돈다. 비행, 모드가 얹은 장면, 탐색 가운데 하나를 나아가게 하고 그린다. */
export function mapFrames({ world, tiles, cameras, flight, hover, warm, gate, light, picture, marks, mode, reduced }) {
  const spare = spareTime({ world, mode, gate }), refresh = refreshTime();
  let turn = 0, resting = 0, worked = 0, casting = false, previous, warmWait = 0;
  return {
    /** 둘레의 자료가 더 왔다. */
    grow: spare.more,
    /** 마지막 그림을 같은 시각으로 한 번 더 그린다. */
    redraw() { picture.draw(picture.last || 0, marks, casting); },
    frame(now) {
      if (gate.suspended || flight.submitting) return;
      if (mode()?.over || flight.now || hover.now) picture.settle();
      if (mode()?.over) return mode().over.frame(now);
      if (flight.now) return flight.frame(now);
      const session = mode()?.now;
      session?.trace?.frame(now);
      const began = performance.now(), gap = previous === undefined ? 0 : now - previous;
      previous = now;
      if (gap) refresh.seen(gap);
      const pace = refresh.time / (1000 / 60);
      // The light of a running clock and a square of its shadow map take turns. After a frame that was late or left little to spare both wait, seven frames at most.
      // Taking turns on late frames too made more of them late (2026-12-25, frames over 62 ms: 4 and 4 before, 10 and 14 after).
      const full = (gap > growMargin.late || worked > roomy) && ++resting < 8;
      if (!full) { resting = 0; turn++; }
      if (light.flowing && !full && turn % 2) light.flow();
      casting = !full && turn % 2 === 0;
      if (session) session.step(now);
      // 막 뒤에서 도착하는 움직임을 다 써 버리지 않게 한다.
      else if (!gate.veiled) cameras.update(now);
      // Water, cars and people move, so every frame is drawn unless motion is reduced.
      // 나가기를 누른 뒤에는 멈춘 전투의 마지막 그림을 둔 채 그 시간을 준비에 쓴다.
      if (!gate.veiled && !mode()?.leaving && (gate.stale || !reduced || session?.redraw)) picture.draw(now, marks, casting);
      // 메뉴만 덮은 지도는 서 있는 조각을 위에서 훑는다. 탐색의 첫 그림을 준비하는 동안에는 그 시간을 준비에 쓴다.
      else if (hover.now && gate.behindMenu && !mode()?.leaving) hover.draw(now);
      worked = performance.now() - began;
      // 움직이는 오프닝이 덮은 동안에는 준비 대기열만 짧은 몫으로 돌리고 둘레 성장·예열을 겹치지 않는다.
      if (mode()?.calm) return;
      if ((spare.growing || tiles) && !cameras.flying && !warm.busy) spare.step(began, gap, pace);
      // 바쁜 프레임이 이어져도 조각과 거리 세부가 숨은 상태로 남지 않게 한다.
      if (tiles?.flyover && !warm.busy && (performance.now() - began < roomy * pace || ++warmWait >= (mode()?.now ? 4 : growMargin.run / 2))) {
        warmWait = 0;
        const camera = mode()?.now?.camera ?? cameras.camera;
        (warm.tile(world.nextFlightTile(), camera) ?? warm.part(camera))?.catch(console.error);
      }
    },
  };
}
