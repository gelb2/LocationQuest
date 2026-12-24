// 정본: [뒤로 내렸다 돌아올 때](../../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
/** 브라우저가 앱이나 탭을 닫아도 남는 전투의 자리. 지도와 모형은 적지 않는다. */
const key = 'lq:argos-return', tab = 'lq:argos-tab', tries = 'lq:argos-return-tries', running = 'lq:app-running';
/** 이어서 열다 다시 닫힌 횟수가 이만큼이면 첫 화면부터 연다. */
const most = 2;

const attempt = work => { try { return work(); } catch { /* 저장을 거부하면 이어 열지 않고 처음부터 연다. */ } };
const loaded = page => { const name = page.performance?.getEntriesByType('navigation')[0]?.name; return name && name.split('#')[0]; };
const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

/** 지금 전투의 자리를 적는다. `checkpoint` 는 지도가 다시 열 때 쓰는 값(explorer.js)과 같다.
 * `left` 는 앞에 떠 있는 전투에서 다른 화면으로 넘어갔다는 뜻이다. */
export function keepBattle(page, checkpoint, operation, left = false) {
  if (!checkpoint?.start?.navigation || !pair(checkpoint.start.at) || !pair(checkpoint.there)) return false;
  return Boolean(attempt(() => {
    const { localStorage, sessionStorage, location } = page;
    let mine = sessionStorage.getItem(tab);
    if (!mine) sessionStorage.setItem(tab, mine = Date.now().toString(36) + Math.random().toString(36).slice(2));
    localStorage.setItem(key, JSON.stringify({ tab: mine, path: location.pathname, search: location.search, entry: loaded(page), left, checkpoint, operation }));
    localStorage.removeItem(tries);
    return true;
  }));
}

/** 사용자가 전투에서 나왔다. */
export function dropBattle(page) {
  attempt(() => { page.localStorage.removeItem(key); page.localStorage.removeItem(tries); });
}

/** 닫혔던 전투를 이어 연다. 앱이나 탭이 켜진 채 페이지만 닫혔다 다시 열렸을 때만 쓴다. 새로 켠 앱은 첫 화면부터 연다.
 * 켜진 채인지는 탭 저장소로 안다. 앱을 새로 켜면 탭 저장소가 빈다.
 * 홈 화면 앱은 전투 주소가 아니라 첫 주소나 앞서 불러온 주소로 다시 열리기도 한다.
 * 주소와 `history.state` 를 전투의 것으로 바꾸고 참을 돌려준다.
 * 새로 켰거나 잇다가 두 번 닫힌 홈 화면 앱의 주소가 전투면 첫 화면의 주소로 바꾼다. */
export function returnBattle(page, standalone) {
  const home = () => { if (standalone && new URLSearchParams(page.location.search).has('battle')) page.history.replaceState(null, '', '/'); };
  return Boolean(attempt(() => {
    const { localStorage, sessionStorage, location, history } = page, launched = !sessionStorage.getItem(running);
    sessionStorage.setItem(running, '1');
    if (launched && standalone) { home(); return false; }
    const kept = JSON.parse(localStorage.getItem(key));
    if (!kept?.checkpoint?.start?.navigation || !pair(kept.checkpoint.start.at) || !pair(kept.checkpoint.there)) return false;
    if (history.state?.mapRecovery || history.state?.argosCheckpoint) return false;
    const query = new URLSearchParams(location.search), first = location.pathname === '/' && !location.search;
    if (query.has('argos') || sessionStorage.getItem(tab) !== kept.tab) return false;
    const same = location.pathname === kept.path && location.search === kept.search;
    const app = standalone && !kept.left && (first || loaded(page) === kept.entry);
    if (!same && !app) return false;
    const tried = Number(localStorage.getItem(tries)) || 0;
    if (tried >= most) { dropBattle(page); home(); return false; }
    localStorage.setItem(tries, String(tried + 1));
    history.replaceState({ ...history.state, argosCheckpoint: kept.checkpoint, ...(kept.operation && { argosOperation: { ...kept.operation, fresh: false } }) }, '', kept.path + kept.search);
    return true;
  }));
}
