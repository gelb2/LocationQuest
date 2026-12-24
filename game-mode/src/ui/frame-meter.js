// 정본: [FPS 표시](../../../design/BATTLE-CANON.md#fps-표시)
// 작은 지도 위의 수치 칸. 켠 동안만 `renderer.info` 를 한 장에 한 번 0으로 되돌려 모든 그림을 더한다. 끄면 매 장 하는 일이 없다.
const key = 'lq-battle-fps';
/** 글자를 고치는 간격(ms). 값은 직전 간격과 함께 최근 1초의 것이다. */
export const writeEvery = 500;
export const meterChanges = new EventTarget();
let chosen;

export function meterChosen(storage = globalThis.localStorage) {
  if (chosen === undefined) {
    try { chosen = storage?.getItem(key) === '1'; } catch { chosen = false; }
  }
  return chosen;
}
export function chooseMeter(on, storage = globalThis.localStorage) {
  chosen = Boolean(on);
  try { storage?.setItem(key, chosen ? '1' : '0'); } catch { /* 이번 판에는 적용한다. */ }
  meterChanges.dispatchEvent(new Event('change'));
}

/** 제 그림의 수를 지우는 쪽(건카메라)이 지우기 전에 여기에 더한다. */
const aside = { calls: 0, triangles: 0 };
/** `info.reset()` 을 부르려는 쪽(측정 화면)이 지우기 전에 부른다. */
export function keepCounts(info) {
  if (!info.autoReset) { aside.calls += info.render.calls; aside.triangles += info.render.triangles; }
}
/** `before` 는 그리기 전의 값이다. 모으는 중이면 그 뒤에 그린 만큼을 따로 적고 `info` 를 그리기 전으로 되돌린다. */
export function restoreCounts(info, calls, triangles, points, lines) {
  const { render } = info;
  if (!info.autoReset) { aside.calls += render.calls - calls; aside.triangles += render.triangles - triangles; }
  render.calls = calls; render.triangles = triangles; render.points = points; render.lines = lines;
}

export function openFrameMeter({ renderer, element, body = document.body, page = document, storage }) {
  const scope = new AbortController(), { signal } = scope;
  const rows = [0, 1, 2, 3].map(i => element.appendChild(page.createElement(i ? 'span' : 'b')));
  const written = ['', '', '', ''];
  let live = false, on = false, before = true, last, drawn = true, gap = 0;
  let frames = 0, time = 0, worst = 0, calls = 0, triangles = 0;
  let oldFrames = 0, oldTime = 0, oldWorst = 0, oldCalls = 0, oldTriangles = 0;
  function forget() {
    last = undefined; drawn = true;
    frames = time = worst = calls = triangles = oldFrames = oldTime = oldWorst = oldCalls = oldTriangles = 0;
  }
  function write(i, text) { if (written[i] !== text) rows[i].textContent = written[i] = text; }
  function apply() {
    const want = live && meterChosen(storage);
    if (want === on) return;
    on = want;
    if (on) {
      before = renderer.info.autoReset;
      renderer.info.autoReset = false;
      forget();
      for (let i = 0; i < rows.length; i++) write(i, i ? '–' : '– FPS');
    } else renderer.info.autoReset = before;
    element.hidden = !on;
    body.toggleAttribute('data-meter', on);
  }
  function publish() {
    const count = frames + oldFrames, span = time + oldTime;
    write(0, Math.round(count * 1000 / span) + ' FPS');
    write(1, (span / count).toFixed(1) + '/' + Math.round(Math.max(worst, oldWorst)) + 'ms');
    write(2, Math.round((calls + oldCalls) / count) + '·' + Math.round((triangles + oldTriangles) / count / 1000) + 'K');
    write(3, renderer.domElement.width + '×' + renderer.domElement.height);
    oldFrames = frames; oldTime = time; oldWorst = worst; oldCalls = calls; oldTriangles = triangles;
    frames = time = worst = calls = triangles = 0;
  }
  meterChanges.addEventListener('change', apply, { signal });
  page.addEventListener('visibilitychange', () => { last = undefined; }, { signal });
  return {
    start() { live = true; apply(); },
    stop() { live = false; apply(); },
    /** 멈춘 동안은 세지 않는다. 돌아온 첫 장의 간격은 버린다. */
    pause() { last = undefined; },
    /** 한 장을 그리기 전에 부른다. `now` 는 브라우저가 준 장의 시각이다. */
    begin(now) {
      if (!on) return;
      // 앞 장을 그리지 않았으면(로딩 막) 그 사이의 시간은 한 장이 아니다.
      gap = drawn && last !== undefined ? now - last : 0;
      drawn = false; last = now;
      renderer.info.reset();
      aside.calls = aside.triangles = 0;
    },
    /** 그 장의 그림을 모두 그린 뒤에 부른다. */
    end() {
      if (!on || drawn) return;
      drawn = true;
      if (!(gap > 0)) return;
      frames++; time += gap; worst = Math.max(worst, gap);
      calls += renderer.info.render.calls + aside.calls;
      triangles += renderer.info.render.triangles + aside.triangles;
      if (time >= writeEvery) publish();
    },
    dispose() { this.stop(); scope.abort(); element.replaceChildren(); },
  };
}
