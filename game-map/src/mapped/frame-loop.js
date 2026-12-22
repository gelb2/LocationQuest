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
    if (previous !== undefined) elapsed += now - previous;
    previous = now;
    try {
      draw(elapsed);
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
