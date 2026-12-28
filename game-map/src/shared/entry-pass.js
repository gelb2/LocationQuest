// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 일반모드와 게임모드는 첫 화면의 두 단추로만 시작한다. 주소와 방문 기록은 모드를 시작하지 못한다.
// 페이지를 새로 열어야 하는 일(광주 지도, 받은 링크의 장소, 닫혔던 전투, 그래픽 복구)은 한 번만 쓰는 통행증을 들고 간다.
import { hasMapEntry, mapPage, mapQuery } from '../../../src/shared/server/map-entry.mjs';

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
export const firstScreen = (path, query) => !hasMapEntry(query) && (path === '/' || path === '/game-map/home.html');

/** 게시용 그림과 지도 제작에 쓰는 화면. */
export const pictureOnly = query => query.has('still') || query.getAll('view').includes('board') || query.get('scene') === 'illustration';

const modeOf = (path, query) => firstScreen(path, query) ? 'home' : query.has('battle') ? 'battle' : 'explore';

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
  const pass = { mode, href, at: Date.now() };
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
  const { origin, pathname, searchParams, href } = new URL(address, page.location.href);
  if (origin !== new URL(page.location.href).origin || searchParams.has('operation') || modeOf(pathname, searchParams) !== mode) return false;
  try { issue(page, mode, href); } catch { return false; }
  chooseMode(mode);
  departed = true;
  forgetPlace(page);
  page.location.assign(href);
  return true;
}

/** 둘러보기의 다른 도시, 구역이나 장소를 새 페이지로 연다. 첫 화면의 단추와 둘러보기 안에서만 부른다. */
export const openCity = (address, page = globalThis) => openMode('explore', address, page);

/** 닫혔던 전투의 주소를 새 페이지로 연다. 첫 화면의 투입 단추만 부른다. */
export const openBattle = (address, page = globalThis) => openMode('battle', address, page);

/** 고른 모드의 지도를 새 페이지로 다시 열기 바로 앞에 부른다. 지금 주소가 고른 모드와 다르면 아무것도 남기지 않아 첫 화면이 열린다. */
export function allowReopen(page = globalThis) {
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
  if (page.top !== page || mode !== 'home' && pictureOnly(query)) {
    if (query.has('battle') || query.has('operation')) {
      query.delete('battle'); query.delete('operation');
      history.replaceState(null, '', withQuery(location.pathname, query));
    }
    return undefined;
  }
  const pass = take(page);
  if (mode === 'home') {
    withoutBattle(history);
    // 첫 화면은 그림만 쓰는 화면이 될 수 없다.
    if (query.has('still')) { query.delete('still'); history.replaceState(history.state, '', withQuery(location.pathname, query)); }
    return mode;
  }
  const age = pass ? Date.now() - pass.at : -1;
  if (age >= 0 && age < life && pass.mode === mode && pass.href === location.href && !query.has('operation')) {
    previousVisit = pass.visit;
    if (mode === 'explore') withoutBattle(history);
    chooseMode(mode);
    return mode;
  }
  const place = placeOf(query), state = { ...(history.state?.homeBehind && { homeBehind: true }), ...(place && { entryPlace: place }) };
  for (const name of mapOnly) query.delete(name);
  history.replaceState(Object.keys(state).length ? state : null, '', withQuery(location.pathname === '/' ? '/' : '/game-map/home.html', query));
  return 'home';
}

/** 다른 페이지에 갔다가 뒤로·앞으로 돌아오면 브라우저가 멈춰 둔 모드를 그대로 꺼낸다. 그때는 첫 화면부터 연다. 떠나며 로딩 막을 덮은 첫 화면도 새로 연다. 앱을 내렸다 올릴 때는 이 일이 없다. */
export function watchReturn(page = window) {
  page.addEventListener('pageshow', ({ persisted }) => {
    if (!persisted) return;
    take(page);
    leaveMode();
    const { pathname, search } = page.location;
    if (departed || !firstScreen(pathname, new URLSearchParams(search))) page.location.reload();
  });
}
