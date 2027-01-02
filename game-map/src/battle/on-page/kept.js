// 정본: [뒤로 내렸다 돌아올 때](../../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
import { battlePage, mapPage } from '../../../../src/shared/server/map-entry.mjs';
import { cityFor } from '../../mapped/city.js';

/** 브라우저가 앱이나 탭을 닫아도 남는 전투의 자리. 지도와 모형은 적지 않는다. */
const tab = 'lq:argos-tab';
/** 전투의 자리는 도시마다 따로 적는다. */
const slots = city => {
  const own = city === 'seoul' ? '' : ':' + city;
  return { key: 'lq:argos-return' + own, fallen: 'lq:argos-ruins' + own, tries: 'lq:argos-return-tries' + own };
};
export const cityOf = search => cityFor(new URLSearchParams(search)).id;
/** 이어서 열다 다시 닫힌 횟수가 이만큼이면 첫 화면부터 연다. */
const most = 2;

const attempt = work => { try { return work(); } catch { /* 저장을 거부하면 이어 열지 않고 처음부터 연다. */ } };
const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

/** 무너진 건물을 뺀 자리. 읽으면 목록을 만들므로 이름만 보고 거른다. */
const placeOnly = start => Object.fromEntries(Object.keys(start).filter(name => name !== 'ruins').map(name => [name, start[name]]));
/** 자리에 무너진 건물을 채운다. 목록을 적은 뒤에 건물을 되돌렸으면 이름이 달라 쓰지 않는다. 전차 둘레의 것은 자리와 함께 적었으므로 늘 더한다. */
function withRuins(page, city, start) {
  const { ruinsName: name, ruinsNear: near } = start;
  if (!name) return start;
  const list = attempt(() => JSON.parse(page.localStorage.getItem(slots(city).fallen))), parts = [list?.name === name ? list : undefined, near], tiles = {}, models = [];
  for (const part of parts) {
    for (const [tile, ids] of Object.entries(part?.tiles ?? {})) if (Array.isArray(ids)) tiles[tile] = [...new Set([...tiles[tile] ?? [], ...ids])];
    if (Array.isArray(part?.models)) models.push(...part.models);
  }
  return { ...start, ruins: { name, tiles, models: [...new Set(models)] } };
}

/** 지금 전투의 자리를 적는다. `checkpoint` 는 지도가 다시 열 때 쓰는 값(explorer.js)과 같다.
 * `left` 는 앞에 떠 있는 전투에서 다른 화면으로 넘어갔다는 뜻이다.
 * 무너진 건물의 목록은 따로 적는다. `ruins` 가 거짓이면 목록을 만들지도 적지도 않고, 앞서 적은 목록을 그대로 둔다. */
export function keepBattle(page, checkpoint, operation, left = false, ruins = true, city = cityOf(page.location.search)) {
  if (!checkpoint?.start?.navigation || !pair(checkpoint.start.at) || !pair(checkpoint.there)) return false;
  return Boolean(attempt(() => {
    const { localStorage, sessionStorage, location } = page, { key, fallen, tries } = slots(city);
    let mine = sessionStorage.getItem(tab);
    if (!mine) sessionStorage.setItem(tab, mine = Date.now().toString(36) + Math.random().toString(36).slice(2));
    localStorage.setItem(key, JSON.stringify({ tab: mine, path: location.pathname, search: location.search, left, checkpoint: { ...checkpoint, start: placeOnly(checkpoint.start) }, operation }));
    localStorage.removeItem(tries);
    const list = ruins && checkpoint.start.ruins;
    if (list) attempt(() => localStorage.setItem(fallen, JSON.stringify(list)));
    return true;
  }));
}

/** 사용자가 전투에서 나왔다. */
export function dropBattle(page, city = cityOf(page.location.search)) {
  const { key, fallen, tries } = slots(city);
  attempt(() => { page.localStorage.removeItem(key); page.localStorage.removeItem(fallen); page.localStorage.removeItem(tries); });
}

/** 이 탭이 남긴 전투. 앱을 새로 켜면 탭 저장소가 비어 다른 탭의 것으로 본다. */
function ownBattle({ localStorage, sessionStorage }, city) {
  const kept = JSON.parse(localStorage.getItem(slots(city).key)), mine = sessionStorage.getItem(tab);
  return mine && kept?.tab === mine ? kept : undefined;
}
const whole = ({ checkpoint, search }) => Boolean(checkpoint?.start?.navigation) && pair(checkpoint.start.at) && pair(checkpoint.there) && !new URLSearchParams(search).has('argos');
const tired = (page, city) => (Number(page.localStorage.getItem(slots(city).tries)) || 0) >= most;

/** 첫 화면에서 투입을 눌렀을 때 이을 전투의 주소. 이 탭의 전투가 갑자기 닫혔을 때만 있다. 새로고침하거나 다른 화면으로 넘어가 떠난 전투와 잇다가 두 번 닫힌 전투는 여기서 지워, 새로 고른 작전에 섞이지 않게 한다. 다른 탭의 전투와 `city` 가 아닌 도시의 전투는 잇지 않고 그대로 둔다. */
export function battleToResume(page, city) {
  return attempt(() => {
    const kept = ownBattle(page, city);
    if (!kept || cityOf(kept.search) !== city) return undefined;
    if (!kept.left && whole(kept) && !tired(page, city)) return kept.path + kept.search;
    dropBattle(page, city);
    return undefined;
  });
}

/** 고른 전투의 페이지가 다시 열렸을 때 남긴 자리와 작전, 무너진 건물을 `history.state` 에 채우고 참을 돌려준다. 첫 화면과 탐색에서는 부르지 않는다(main.js). */
export function returnBattle(page) {
  return Boolean(attempt(() => {
    const { localStorage, location, history } = page, city = cityOf(location.search), kept = ownBattle(page, city);
    if (!kept || kept.left || !whole(kept) || history.state?.mapRecovery || history.state?.argosCheckpoint) return false;
    if (![mapPage, battlePage].includes(kept.path) || ![mapPage, battlePage].includes(location.pathname)) return false;
    const wanted = new URLSearchParams(location.search), saved = new URLSearchParams(kept.search);
    if (city !== cityFor(saved).id) return false;
    if (wanted.get('battle') !== '1' || wanted.has('argos') || wanted.has('operation')) return false;
    if (tired(page, city)) { dropBattle(page, city); return false; }
    const { tries } = slots(city);
    localStorage.setItem(tries, String((Number(localStorage.getItem(tries)) || 0) + 1));
    history.replaceState({ ...history.state, argosCheckpoint: { ...kept.checkpoint, start: withRuins(page, city, kept.checkpoint.start) }, ...(kept.operation && { argosOperation: { ...kept.operation, fresh: false } }) }, '', location.pathname + kept.search);
    return true;
  }));
}
