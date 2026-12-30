import { sample } from '../shared/frame-sample.js';

export function runFrames(draw, page = document, request = requestAnimationFrame, cancel = cancelAnimationFrame, onError) {
  let ticket = null;
  let previous;
  let elapsed = 0;
  let stopped = false;
  let failures = 0, retry;

  function clearRetry() {
    if (!retry) return;
    page.removeEventListener('pointerdown', retry);
    page.removeEventListener('keydown', retry);
    retry = undefined;
  }

  function waitForInput() {
    if (!retry) return;
    page.addEventListener('pointerdown', retry);
    page.addEventListener('keydown', retry);
  }

  function pause() {
    if (ticket !== null) cancel(ticket);
    ticket = null;
    previous = undefined;
    // An old button must not restart a disposed or subsequently failed map.
    retry = function resume(event) {
      if (stopped || retry !== resume || event?.repeat) return;
      clearRetry();
      failures = 0;
      schedule();
    };
  }

  function frame(now) {
    ticket = null;
    if (stopped || page.hidden || retry) return;
    // 브라우저가 앞 장보다 이른 시각을 주면 흐른 시간은 0이다. 음수로 흐르면 전투의 모든 유닛이 땅에서 튀어 나간다.
    const interval = previous === undefined ? 0 : Math.max(0, now - previous);
    elapsed += interval;
    previous = now;
    try {
      draw(elapsed);
      if (sample && interval > 0) {
        sample.frames++;
        sample.ms += interval;
        if (interval > 25) sample.slow++;
      }
      failures = 0;
    } catch (error) {
      if (++failures >= 3 && !stopped) pause();
      else schedule();
      console.error(error);
      try {
        if (onError) onError(error, retry);
        else waitForInput();
      } catch (reportFailure) {
        console.error(reportFailure);
        waitForInput();
      }
      // Keep the original exception visible to window.error and browser tests.
      throw error;
    }
    schedule();
  }

  function schedule() {
    if (!stopped && !page.hidden && !retry && ticket === null) ticket = request(frame);
  }

  function visibility() {
    previous = undefined;
    if (page.hidden && ticket !== null) {
      cancel(ticket);
      ticket = null;
    }
    schedule();
  }

  page.addEventListener('visibilitychange', visibility);
  schedule();
  return () => {
    stopped = true;
    clearRetry();
    page.removeEventListener('visibilitychange', visibility);
    if (ticket !== null) cancel(ticket);
    ticket = null;
  };
}
