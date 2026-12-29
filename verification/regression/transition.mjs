// 정본 [오프닝](../../design/BATTLE-CANON.md#오프닝)
// 앱이 발생시킨 출발과 오프닝 사건을 읽는다. 영상, 음원, 사용자 원문은 저장하지 않는다.
export function watchOpening() {
  performance.setResourceTimingBufferSize(12000);
  const opening = window.__openingTrace = { click: null, begin: null, firstFrame: null, gaps: [], done: false };
  document.addEventListener('click', e => {
    if (e.isTrusted && e.target?.closest?.('.argos-operation[open] [data-go]')) opening.click = performance.now();
  }, true);
  addEventListener('lq:opening', e => {
    if (!e.detail.on || opening.begin !== null) return;
    opening.begin = performance.now();
    let last;
    requestAnimationFrame(function measure(at) {
      if (last !== undefined) opening.gaps.push(at - last);
      if (opening.firstFrame === null && document.querySelector('#argos-opening')) opening.firstFrame = performance.now();
      last = at;
      if (at - opening.begin < 5000) requestAnimationFrame(measure);
      else opening.done = true;
    });
  });
}

export function readOpening() {
  const { click, begin, firstFrame, gaps } = window.__openingTrace;
  const at = name => performance.getEntriesByName(name, 'mark')[0]?.startTime;
  const diff = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
  const resource = /\/(?:0[1-9]_(?:cnn|cp24|ard|bbc|seoul)|10_seoul|Twelve_Minutes_Remaining_Opening_)/;
  const assets = performance.getEntriesByType('resource').filter(row => resource.test(row.name))
    .map(({ name, startTime, responseEnd }) => ({ file: new URL(name).pathname.split('/').pop(), startTime, responseEnd }));
  return { click, begin, firstFrame, gaps, assets, clickToStart: diff(begin, click),
    startToFrame: diff(firstFrame, begin), startToReady: diff(at('오프닝 뒤 준비 끝'), begin),
    readyToBattle: diff(at('오프닝에서 전투로'), at('오프닝 뒤 준비 끝')) };
}

export function validateOpening(trace) {
  const pictures = new Set(), audio = new Set();
  for (const { file, startTime, responseEnd } of trace.assets) {
    if (responseEnd < startTime || responseEnd > trace.click || responseEnd <= 0) continue;
    if (/\.jpg$/.test(file)) pictures.add(file);
    if (/\.mp3$/.test(file)) audio.add(file);
  }
  const late = trace.assets.filter(item => item.startTime >= trace.click);
  return {
    timing: [trace.click, trace.begin, trace.clickToStart, trace.startToFrame, trace.startToReady]
      .every(time => Number.isFinite(time) && time >= 0) && trace.gaps.length > 0,
    loaded: pictures.size === 10 && audio.size === 5 && !late.length,
    pictures: pictures.size, audio: audio.size, late,
  };
}
