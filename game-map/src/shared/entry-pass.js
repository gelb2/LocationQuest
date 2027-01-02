// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 일반모드와 게임모드는 첫 화면의 두 단추로만 시작한다. 주소와 방문 기록은 모드를 시작하지 못한다.
// 페이지를 새로 열어야 하는 일(광주 지도, 받은 링크의 장소, 닫혔던 전투, 그래픽 복구)은 한 번만 쓰는 통행증을 들고 간다.
import { battlePage, explorePage, hasMapEntry, homePage, mapPage, mapQuery, standaloneEntry, standaloneQuery, standaloneTools, webStandaloneMode, webStandaloneTitle } from '../../../src/shared/server/map-entry.mjs';

export { webStandaloneMode, webStandaloneTitle };

let swappingPage, beforeOpenPage;

export const isLocalApp = (place = globalThis.location) =>
  place?.protocol === 'tauri:' || place?.hostname === 'tauri.localhost';

// 앱 안 주소. 맥·아이폰은 tauri://localhost, 윈도는 http://tauri.localhost 다.
const appOrigins = [['tauri:', 'localhost'], ['http:', 'tauri.localhost']];

function standaloneOrigin(place) {
  return appOrigins.some(([protocol, host]) => place?.protocol === protocol && place.host === host && place.href?.startsWith(protocol + '//' + host + '/'));
}

export function standaloneMode(page = globalThis) {
  if (page.top !== page || !standaloneOrigin(page.location)) return;
  const marker = Object.getOwnPropertyDescriptor(page, '__LQ_ENTRY_MODE__');
  if (marker?.configurable === false && marker.writable === false && standaloneEntry(marker.value)) return marker.value;
}

function standaloneAllows(mode, path, query) {
  if (firstScreen(path, query)) return path === '/' ? !query.size : !standaloneTools.some(key => query.has(key));
  return standaloneQuery(query) && modeOf(path, query) === mode;
}

export const isSwappingPage = (page = globalThis) =>
  typeof page === 'object' && page !== null && swappingPage === page;

export function onBeforeOpenPage(fn) {
  beforeOpenPage = fn;
}

function snapshotSession(store) {
  const session = {};
  if (!store) return session;
  if (typeof store.length === 'number' && typeof store.key === 'function') {
    for (let i = 0; i < store.length; i++) {
      const name = store.key(i);
      if (name == null || name.startsWith('__lq_swapped_') || name.includes(':__lq_swapped_')) continue;
      let value = store.getItem(name);
      if (value == null && typeof store[name] === 'string') value = store[name];
      if (value == null) {
        const colon = name.indexOf(':');
        if (colon > 0) value = store.getItem(name.slice(colon + 1));
      }
      if (value != null && !Object.hasOwn(session, name)) session[name] = value;
    }
    return session;
  }
  if (store.store instanceof Map) {
    for (const [name, value] of store.store) {
      const keyName = String(name);
      if (keyName.startsWith('__lq_swapped_') || keyName.includes(':__lq_swapped_')) continue;
      if (value != null) session[keyName] = String(value);
    }
  }
  return session;
}

/** 로컬 앱(tauri://)에서는 새 WKWebView 창을 열어 프로세스를 교체하고, sessionStorage·history.state를 넘긴다. 일반 브라우저에서는 기존 이동을 그대로 쓴다. */
export function openPage(href, page = globalThis, { reload = false, replace = false } = {}) {
  const place = page?.location ?? page;
  if (!isLocalApp(place)) {
    if (reload) place.reload();
    else place[replace ? 'replace' : 'assign'](href);
    return Promise.resolve(true);
  }
  const target = new URL(href, place.href), standalone = standaloneMode(page);
  if (standalone && (!standaloneOrigin(target) || !standaloneAllows(standalone, target.pathname, target.searchParams))) return Promise.resolve(false);
  const token = typeof page === 'object' && page ? page : undefined;
  if (token && swappingPage === token) return Promise.resolve(false);
  if (token) swappingPage = token;
  try {
    if (typeof page?.dispatchEvent === 'function' && typeof Event === 'function') {
      page.dispatchEvent(new Event('pagehide'));
    }
  } catch {}
  try { beforeOpenPage?.(page); } catch {}
  const session = snapshotSession(page?.sessionStorage);
  const state = page?.history?.state ?? null;
  const send = typeof page?.fetch === 'function' ? page.fetch.bind(page) : fetch;
  return send('/__app/open-page', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: target.href, session, state }),
  }).then(response => {
    if (!response?.ok) throw new Error('open-page ' + response?.status);
    return true;
  }).catch(() => {
    if (swappingPage === token) swappingPage = undefined;
    if (reload) place.reload();
    else place[replace ? 'replace' : 'assign'](target.href);
    return false;
  });
}
const key = 'lq:entry-pass';
/** 느린 회선에서 스크립트가 올 때까지 기다리는 시간(ms). */
const life = 60_000;
/** 지도 주소에서만 쓰고 받은 링크에서도 지우는 값. */
const tools = ['tiles', 'argos', 'editor'];
/** 첫 화면의 주소에 남기지 않는 값. */
const mapOnly = [...mapQuery, ...tools, 'name', 'kind'];

/** `chosen` 은 이 페이지에서 사용자가 단추로 고른 모드다. 첫 화면으로 나오면 비운다. `departed` 는 다른 페이지로 떠나는 중인지다. */
let chosen, departed = false;

/** 첫 화면을 띄우는 주소인지. */
export const firstScreen = (path, query) => !hasMapEntry(query) && (path === '/' || path === homePage);

/** 게시용 그림과 지도 제작에 쓰는 화면. */
export const pictureOnly = query => query.has('still') || query.getAll('view').includes('board') || query.get('scene') === 'illustration';

export function modeOf(path, query) {
  if (firstScreen(path, query)) return 'home';
  if (query.has('operation')) return;
  const views = query.getAll('view');
  if (path === explorePage && !query.has('battle') && views.length <= 1 && views.every(view => view === '2d' || view === '3d')) return 'explore';
  if (path === battlePage && query.getAll('battle').length === 1 && query.get('battle') === '1' && views.length === 1 && views[0] === '3d') return 'battle';
}

const homeStateKey = 'lq:home-state';

export function goHome(page = globalThis.window ?? globalThis, { href, state = { homeBehind: true } } = {}) {
  if (standaloneMode(page)) href = homePage;
  if (!href) {
    const query = new URLSearchParams(page.location.search);
    for (const name of mapOnly) query.delete(name);
    href = withQuery(homePage, query);
  }
  try {
    page.sessionStorage.setItem(homeStateKey, JSON.stringify({ href: new URL(href, page.location.href).href, state, at: Date.now(), visit: snapshot?.() }));
  } catch { /* The home screen can still open without a saved place. */ }
  leaveMode();
  departed = true;
  return openPage(href, page, { replace: true });
}

function restoreHome(page) {
  try {
    const saved = JSON.parse(page.sessionStorage.getItem(homeStateKey));
    page.sessionStorage.removeItem(homeStateKey);
    if (saved?.href === page.location.href && Date.now() - saved.at >= 0 && Date.now() - saved.at < life) {
      page.history.replaceState(saved.state, '');
      previousVisit = saved.visit;
    }
  } catch { /* Storage is optional for the home screen. */ }
}

const withQuery = (path, query) => { const text = String(query); return text ? path + '?' + text : path; };

// Only a valid one-use pass carries a visit between documents. Statistics cannot veto the pass.
let previousVisit, snapshot;
export function continueVisit(read) {
  snapshot = read;
  const previous = previousVisit;
  previousVisit = undefined;
  return previous;
}

function issue(page, mode, href) {
  const pass = { mode, href, at: Date.now(), homeBehind: Boolean(page.history?.state?.homeBehind || firstScreen(page.location.pathname, new URLSearchParams(page.location.search))) };
  if (snapshot) {
    try { page.sessionStorage.setItem(key, JSON.stringify({ ...pass, visit: snapshot() })); return; }
    catch { /* The smaller pass can still fit. */ }
  }
  page.sessionStorage.setItem(key, JSON.stringify(pass));
}

/** 통행증은 읽으면서 지운다. */
function take(page) {
  try {
    const pass = JSON.parse(page.sessionStorage.getItem(key));
    page.sessionStorage.removeItem(key);
    return pass;
  } catch { return undefined; }
}

/** 첫 화면의 단추를 눌렀다. */
export function chooseMode(mode) { chosen = mode; }

/** 첫 화면으로 나왔다. */
export function leaveMode() { chosen = undefined; }

/** 받은 링크가 가리키는 장소나 코스의 주소. 첫 화면에서 둘러보기를 누를 때 한 번 쓴다. */
export const aimedPlace = (page = globalThis) => page.history?.state?.entryPlace;

/** 링크의 장소로 갔거나, 다른 도시를 골랐거나, 모드에서 첫 화면으로 돌아왔다. */
export function forgetPlace(page = globalThis) {
  if (!aimedPlace(page)) return;
  const { entryPlace: _, ...state } = page.history.state;
  page.history.replaceState(Object.keys(state).length ? state : null, '');
}

/** 그 모드의 주소를 새 페이지로 연다. 주소의 모드가 다르거나 저장을 거부하는 브라우저면 떠나지 않고 `false` 다. */
function openMode(mode, address, page) {
  if (isSwappingPage(page)) return false;
  const target = new URL(address, page.location.href);
  const here = new URL(page.location.href);
  if (target.protocol !== here.protocol || target.host !== here.host || target.username || target.password) return false;
  // Resolve old map links and relative map addresses before issuing the exact-URL pass.
  if (target.pathname === mapPage) target.pathname = mode === 'battle' ? battlePage : explorePage;
  if (modeOf(target.pathname, target.searchParams) !== mode || pictureOnly(target.searchParams) || target.searchParams.has('editor')) return false;
  const standalone = standaloneMode(page);
  if (standalone && (standalone !== mode || !standaloneAllows(mode, target.pathname, target.searchParams))) return false;
  const { href } = target;
  try { issue(page, mode, href); } catch { return false; }
  chooseMode(mode);
  departed = true;
  forgetPlace(page);
  void openPage(href, page, { replace: Boolean(page.history?.state?.homeBehind && firstScreen(page.location.pathname, new URLSearchParams(page.location.search))) });
  return true;
}

/** 둘러보기의 다른 도시, 구역이나 장소를 새 페이지로 연다. 첫 화면의 단추와 둘러보기 안에서만 부른다. */
export const openCity = (address, page = globalThis) => openMode('explore', address, page);

/** 닫혔던 전투의 주소를 새 페이지로 연다. 첫 화면의 투입 단추만 부른다. */
export const openBattle = (address, page = globalThis) => openMode('battle', address, page);

/** 고른 모드의 지도를 새 페이지로 다시 열기 바로 앞에 부른다. 지금 주소가 고른 모드와 다르면 아무것도 남기지 않아 첫 화면이 열린다. */
export function allowReopen(page = globalThis) {
  if (isSwappingPage(page)) return;
  try {
    const { pathname, search, href } = page.location;
    if (chosen && modeOf(pathname, new URLSearchParams(search)) === chosen) issue(page, chosen, href);
  } catch { /* 저장을 거부하면 첫 화면부터 연다. */ }
}

/** 전투의 자리와 무너진 건물은 전투에서만 쓴다. 보던 지도의 자리와 시각은 둔다. */
function withoutBattle(history) {
  if (!history.state) return;
  const { argosCheckpoint, argosOperation, mapRecovery, ...state } = history.state;
  if (!argosCheckpoint && !argosOperation && !mapRecovery?.start) return;
  if (mapRecovery) {
    const { start: _, ...place } = mapRecovery;
    state.mapRecovery = place;
  }
  history.replaceState(Object.keys(state).length ? state : null, '');
}

function validPass(pass, mode, href) {
  const age = pass ? Date.now() - pass.at : -1;
  return age >= 0 && age < life && pass.mode === mode && pass.href === href;
}

function restoreMode(pass, mode, history) {
  previousVisit = pass.visit;
  if (pass.homeBehind && !history.state?.homeBehind) history.replaceState({ ...history.state, homeBehind: true }, '');
  if (mode === 'explore') withoutBattle(history);
  chooseMode(mode);
  return mode;
}

const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

function validCenter(value) {
  if (!value) return false;
  const pair = value.split(',').map(Number);
  return pair.length === 2 && pair.every(Number.isFinite) && Math.abs(pair[0]) <= 90 && Math.abs(pair[1]) <= 180 && !pair.includes(0);
}

/** 서울 3D 탐색의 자치구·행사·명소·관광코스 공유 주소인지. */
function isSeoulExplore(query) {
  if (query.get('city') !== 'seoul' || query.get('view') !== '3d') return false;
  if (query.getAll('city').length !== 1 || query.getAll('view').length !== 1) return false;
  if (query.has('debug') || query.has('seed') || query.has('measure') || query.has('tiles')) return false;
  if (nonEmpty(query.get('event')) || nonEmpty(query.get('course')) || validCenter(query.get('at'))) return true;
  return nonEmpty(query.get('region'));
}

/** 받은 링크에서 둘러보기로 이을 주소. 장소(`spot`)·코스(`run`)와 서울 3D 자치구·행사·명소·관광코스 공유 주소만 잇고, 전투·작전·편집 도구를 섞은 주소는 잇지 않는다. */
function placeOf(query) {
  if (query.has('battle') || query.has('operation') || query.has('argos') || query.has('editor')) return undefined;
  if (!query.has('spot') && !query.has('run') && !isSeoulExplore(query)) return undefined;
  const place = new URLSearchParams(query);
  for (const name of tools) place.delete(name);
  return withQuery(mapPage, place);
}

/** 연 페이지가 무엇을 띄울지 정한다. 통행증 없이 지도 주소로 열었으면 주소와 상태를 첫 화면의 것으로 바꾼다.
 * 모드(`explore`, `battle`)나 `home` 을 돌려준다. 다른 페이지에 끼운 지도와 그림만 쓰는 화면은 `undefined` 이고 전투를 열지 않는다. */
export function admitEntry(page = window) {
  previousVisit = snapshot = undefined;
  const { location, history } = page, query = new URLSearchParams(location.search), mode = modeOf(location.pathname, query);
  leaveMode();
  departed = false;
  const standalone = standaloneMode(page);
  if (standalone) {
    const pass = take(page);
    if (standaloneAllows(standalone, location.pathname, query)) {
      if (mode === 'home') {
        restoreHome(page);
        withoutBattle(history);
        return mode;
      }
      if (mode === standalone && validPass(pass, mode, location.href)) return restoreMode(pass, mode, history);
    }
    if (history.state) history.replaceState(null, '');
    void goHome(page);
    return 'home';
  }
  const tool = page.top !== page || mode !== 'home' && pictureOnly(query);
  if (tool) {
    take(page);
    if (query.has('battle') || query.has('operation')) {
      query.delete('battle'); query.delete('operation');
      history.replaceState(null, '', withQuery(location.pathname, query));
    }
    return undefined;
  }
  const pass = take(page);
  if (mode === 'home') {
    restoreHome(page);
    withoutBattle(history);
    // 첫 화면은 그림만 쓰는 화면이 될 수 없다.
    if (query.has('still')) { query.delete('still'); history.replaceState(history.state, '', withQuery(location.pathname, query)); }
    return mode;
  }
  if ((mode === 'explore' || mode === 'battle') && validPass(pass, mode, location.href)) return restoreMode(pass, mode, history);
  const place = placeOf(query), state = { ...(history.state?.homeBehind && { homeBehind: true }), ...(place && { entryPlace: place }) };
  for (const name of mapOnly) query.delete(name);
  const href = withQuery(location.pathname === '/' ? '/' : homePage, query);
  if (location.pathname === explorePage || location.pathname === battlePage) {
    void goHome(page, { href, state });
    return 'home';
  }
  history.replaceState(Object.keys(state).length ? state : null, '', href);
  return 'home';
}

/** 다른 페이지에 갔다가 뒤로·앞으로 돌아오면 브라우저가 멈춰 둔 모드를 그대로 꺼낸다. 그때는 첫 화면부터 연다. 떠나며 로딩 막을 덮은 첫 화면도 새로 연다. 앱을 내렸다 올릴 때는 이 일이 없다. */
export function watchReturn(page = window, close) {
  page.addEventListener('pageshow', ({ persisted }) => {
    if (!persisted) return;
    take(page);
    leaveMode();
    const { pathname, search } = page.location;
    const standalone = standaloneMode(page);
    if (standalone) {
      if (pathname === explorePage || pathname === battlePage || !standaloneAllows(standalone, pathname, new URLSearchParams(search))) {
        close?.();
        void goHome(page);
      } else if (departed) {
        close?.();
        void openPage(homePage, page, { reload: true });
      }
      return;
    }
    if (pathname === explorePage || pathname === battlePage) {
      const query = new URLSearchParams(search);
      for (const name of mapOnly) query.delete(name);
      close?.();
      void goHome(page, { href: withQuery(homePage, query) });
    } else if (departed || !firstScreen(pathname, new URLSearchParams(search))) {
      close?.();
      void openPage(page.location.href, page, { reload: true });
    }
  });
}
