export function runFrames(draw, page = document, request = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let ticket = null;
  let previous;
  let elapsed = 0;
  let stopped = false;

  function frame(now) {
    ticket = null;
    if (stopped || page.hidden) return;
    if (previous !== undefined) elapsed += now - previous;
    previous = now;
    draw(elapsed);
    schedule();
  }

  function schedule() {
    if (!stopped && !page.hidden && ticket === null) ticket = request(frame);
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
    page.removeEventListener('visibilitychange', visibility);
    if (ticket !== null) cancel(ticket);
    ticket = null;
  };
}
