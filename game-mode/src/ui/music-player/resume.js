// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 액자가 다시 열린 뒤 이어 들을 자리와, 재생이 막혔을 때 다음 누름을 기다리는 일.

/** `ours` 는 이 누름을 받지 않을 때 참, `start` 는 다시 튼다. */
export function playerResume(at, ours, start) {
  let retry;
  const cancel = () => { retry?.abort(); retry = undefined; };
  function allow() {
    if (retry) return;
    retry = new AbortController();
    // 자동 재생을 막는 브라우저에서는 다음 지도 조작으로 같은 액자에서 이어 듣는다.
    const continuePlaying = event => {
      if (!event.isTrusted || event.repeat || document.hidden || ours(event.target)) return;
      start();
    };
    for (const type of ['pointerup', 'keydown']) addEventListener(type, continuePlaying, { capture: true, signal: retry.signal });
  }
  return {
    allow, cancel,
    from(seconds) { at = seconds; }, done() { at = undefined; },
    get at() { return at; }, get waiting() { return Boolean(retry); },
  };
}
