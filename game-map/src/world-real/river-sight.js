// 정본: [강의 거울](../../../design/RENDERING-STRATEGY-CANON.md)
// 강이 건물에 가려 한 화소도 보이지 않으면 거울을 그리지 않는다. 강을 그릴 때 그래픽 칩에 보인 화소가 있는지 묻고, 답은 기다리지 않고 다음 프레임에 읽는다.
const rooms = 24, patience = 12, jump = 20;
// 먼 강은 지평선의 가는 띠로 보인다. 물 자리에 맞춰 입히는 그림이라 몇 프레임 묵어도 어긋나지 않는다.
const near = 40, middle = 140;
export const farPace = 6;
/** 가장 가까운 강이 `away`m 떨어져 있을 때 거울을 몇 프레임에 한 번 그리는지. */
export const mirrorPace = away => away < near ? 1 : away < middle ? 3 : farPace;
/** 하천의 거울은 가까워도 두 프레임에 한 번 갱신할지 살핀다. */
export const streamPace = away => Math.max(2, mirrorPace(away));

/** `watch(mesh)`가 맡은 강 메시가 본 화면에 보였는지 센다. `seen(camera)`는 이번 프레임에 거울이 필요한지 답한다. */
export function riverSight(gl, pace = mirrorPace) {
  const queries = Array.from({ length: rooms }, () => ({ query: gl.createQuery(), busy: false }));
  let looking, open, frame = 0, last = 0, hid = -Infinity, drawn = -Infinity, x = NaN, y = NaN, z = NaN;
  function before(renderer, scene, camera) {
    // 건카메라와 반사 그림이 그리는 강은 세지 않는다.
    if (camera !== looking) return;
    open = queries.find(free);
    // 물을 자리가 없으면 보인다고 본다.
    if (!open?.query) { open = undefined; last = frame; return; }
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, open.query);
  }
  function after() {
    if (!open) return;
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
    open.busy = true;
    open = undefined;
  }
  return {
    /** 강은 불투명한 것 가운데 맨 나중에 그린다. 먼저 그리면 뒤에 그려질 건물에 가릴 물까지 보였다고 센다. */
    watch(mesh) {
      const ready = mesh.onBeforeRender;
      mesh.renderOrder = 1;
      mesh.onBeforeRender = (renderer, scene, camera) => { ready(renderer, scene, camera); before(renderer, scene, camera); };
      mesh.onAfterRender = after;
    },
    seen(camera, away = 0) {
      frame++;
      for (const item of queries) {
        if (!item.busy || !gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)) continue;
        if (gl.getQueryParameter(item.query, gl.QUERY_RESULT)) last = frame;
        item.busy = false;
      }
      const at = camera.position;
      // 처음 그리거나 카메라가 바뀌거나 건너뛰면 답이 올 때까지 거울을 그린다.
      if (camera !== looking || !(Math.abs(at.x - x) + Math.abs(at.y - y) + Math.abs(at.z - z) < jump)) { last = frame; drawn = -Infinity; }
      looking = camera;
      x = at.x; y = at.y; z = at.z;
      // 건물에 가렸다가 드러난 물은 어느 장에 화소가 나올지 모른다. 처음 몇 장은 거리에 따라 건너뛰지 않아야 옛 거울이 비치지 않는다.
      if (frame - last >= patience || frame - hid >= patience && frame - drawn < pace(away)) return false;
      drawn = frame;
      return true;
    },
    /** 요 몇 프레임 안에 보인 화소가 있었는지. */
    get shown() { return frame - last < patience; },
    /** 강이 시야각에 없거나 모두 건물에 가린(`covered`) 동안은 답이 오지 않는다. 다시 드러난 첫 프레임부터 거울을 그린다. */
    away(covered = false) { last = ++frame; hid = covered ? frame : -Infinity; drawn = -Infinity; },
    dispose() { for (const { query } of queries) gl.deleteQuery(query); },
  };
}
const free = item => !item.busy;
