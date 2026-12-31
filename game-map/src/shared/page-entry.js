// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
import { arrived, expecting } from '../../../game-mode/src/arrivals.js';
import { openLandscape } from '../../../game-mode/src/landscape.js';
import { claimPage, leaveState, returnState } from '../mapped/fresh-page.js';
import { openFailure, reloadInFront, shouldReload, tellFailure, watchScripts } from '../mapped/open-failure.js';
import { admitEntry, pictureOnly, standaloneMode, watchReturn } from './entry-pass.js';
import { openAgain, worded } from './loading-cover.js';

const pageCleanups = new WeakMap();

export function pageEntry() {
  const top = window.top === window;
  const standalone = standaloneMode(window);
  if (top) returnState();
  const entered = admitEntry(window);
  const configuration = new URLSearchParams(location.search);
  return { entered, configuration, top, standalone, tool: !standalone && (!top || pictureOnly(configuration)) };
}

export function startPage({ top, tool, entered }) {
  const page = window;
  if (top) {
    claimPage(document);
    watchScripts();
    if (entered) watchReturn(page, () => {
      for (const close of pageCleanups.get(page) ?? []) close();
    });
  }
  if (top && !tool) openLandscape(true);
  else delete document.documentElement.dataset.landscape;
  document.body.dataset.entryReady = '';
  const observer = new PerformanceObserver(list => {
    if (list.getEntries().some(({ initiatorType }) => !['fetch', 'beacon'].includes(initiatorType))) arrived();
  });
  observer.observe({ type: 'resource' });
  pageLifetime(() => observer.disconnect());
}

export function savePageState() {
  if (window.top === window) addEventListener('pagehide', () => leaveState());
}

export function offerReload({ title, action }) {
  const panel = document.getElementById('overlay'), heading = document.createElement('h2'), retry = document.createElement('button');
  worded(heading, title);
  worded(retry, '다시 열기');
  retry.type = 'button';
  retry.onclick = openAgain;
  panel.replaceChildren(heading, retry);
  if (action) {
    const help = document.createElement('p');
    worded(help, action);
    heading.after(help);
  }
  panel.dataset.error = '';
  panel.hidden = false;
}

export function openPageWork(work, { cover, failed } = {}) {
  return expecting(Promise.resolve().then(work)).catch(error => {
    console.error(error);
    if (shouldReload(error)) return reloadInFront();
    cover?.close();
    const failure = openFailure(error);
    if (failed) return failed(failure);
    offerReload(failure);
    tellFailure('map_failed');
  });
}

export function pageLifetime(...dispose) {
  const controller = new AbortController();
  const page = globalThis.window ?? globalThis;
  let cleanups = pageCleanups.get(page);
  if (!cleanups) pageCleanups.set(page, cleanups = new Set());
  const close = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    cleanups.delete(close);
    const errors = [];
    for (const release of dispose) {
      try { release(); } catch (error) { errors.push(error); }
    }
    if (errors.length) console.error(new AggregateError(errors, '지도를 떠나며 자원을 정리하지 못했습니다.'));
  };
  cleanups.add(close);
  if (typeof page.addEventListener === 'function') page.addEventListener('pagehide', ({ persisted }) => { if (!persisted) close(); }, { signal: controller.signal });
  return { close, signal: controller.signal };
}
