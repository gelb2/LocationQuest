// 정본: ../../WEB-ARCHITECTURE-CANON.md#행사와-명소의-원문
const histories = new WeakMap();

/** 지도의 주소 복원보다 먼저 같은 주소의 원문 이력을 받는다. */
export function sourceHistory(page = window) {
  if (histories.has(page)) return histories.get(page);
  let reading;
  const here = ({ url }) => page.location.href === url;
  const owns = (entry, state) => here(entry) && state?.lqSourceReader === entry.token;
  page.addEventListener('popstate', event => {
    const entry = reading;
    if (!entry || owns(entry, event.state)) return;
    reading = undefined;
    if (here(entry)) event.stopImmediatePropagation();
    entry.finish?.();
  }, true);

  function enter(token, dismiss) {
    const url = page.location.href;
    if (reading && owns(reading, page.history.state)) token = reading.token;
    else {
      try { page.history.pushState({ ...page.history.state, lqSourceReader: token }, ''); }
      catch { return dismiss; }
    }

    let timer;
    const entry = { token, url, finish };
    reading = entry;

    function finish() {
      if (!entry.finish) return;
      entry.finish = undefined;
      page.clearTimeout(timer);
      dismiss();
    }

    return () => {
      if (!entry.finish || timer !== undefined) return;
      if (!owns(entry, page.history.state)) {
        if (reading === entry) reading = undefined;
        finish();
        return;
      }
      timer = page.setTimeout(finish, 500);
      try { page.history.back(); } catch { finish(); }
    };
  }

  histories.set(page, enter);
  return enter;
}
