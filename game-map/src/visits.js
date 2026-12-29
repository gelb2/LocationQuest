// 정본: [방문 통계](../../OPERATOR-SECURITY-CANON.md#방문-통계)
import { continueVisit } from './shared/entry-pass.js';
import { session } from './shared/visit-session.js';
import { visitTransport } from './shared/visit-transport.js';
import { uuid } from '../../src/shared/server/visits/snapshot.mjs';

const key = 'lq:visitor';
const search = /(?:^|\.)(?:google|bing|naver|daum|yahoo|duckduckgo|baidu|yandex|ecosia)\./;
const social = /(?:^|\.)(?:facebook|instagram|threads|x|twitter|t|youtube|youtu|tiktok|kakao|kakaocorp|linkedin|lnkd|reddit|discord|discordapp|telegram|band|pinterest)\.(?:com|net|org|co|be|me|in|us|gg|kr)$/;

/** 앞 페이지의 갈래. 주소는 브라우저 밖으로 보내지 않는다. */
export function sourceOf(referrer, here) {
  if (!referrer) return 'direct';
  let host;
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { return 'other'; }
  return host === here ? 'internal' : search.test(host) ? 'search' : social.test(host) ? 'social' : 'other';
}

export function deviceOf({ touches, coarse, width, height }) {
  if (!touches || !coarse) return 'desktop';
  return Math.min(width, height) < 600 ? 'phone' : 'tablet';
}

/** 브라우저가 스스로 만든 무작위 번호. 저장소가 막혔으면 이 페이지에서만 쓴다. */
export function visitorId(storage, make) {
  try {
    const kept = storage().getItem(key);
    if (uuid.test(kept)) return kept;
  } catch { return make(); }
  const id = make();
  try { storage().setItem(key, id); } catch { /* 다음에 새로 센다 */ }
  return id;
}

/** 지금 들어와 있는 모드. 첫 화면과 로딩 중이면 없다. */
export function modeOf(body, scene) {
  if (body.hasAttribute('data-boot')) return;
  if (body.hasAttribute('data-battle')) return 'battle';
  if (!body.hasAttribute('data-battle-setup') && scene?.dataset.mode) return 'explore';
}

/** 다른 페이지 안에 끼운 지도, 촬영·측정 화면은 세지 않는다. */
export const counted = (search, framed) => {
  const query = new URLSearchParams(search);
  if (query.has('cheat')) return false;
  return !framed && !['still', 'measure', 'board', 'debug', 'editor', 'tiles'].some(name => query.has(name)) && !query.getAll('view').includes('board') && query.get('scene') !== 'illustration';
};

// One observer follows mode changes, including returns to the same mode. A hidden tab never starts a timer.
export function countVisit({ body, scene, visit, doc = document, page = window, Observer = MutationObserver, wait = setTimeout, cancel = clearTimeout }) {
  if (!visit.resumed) visit.flush();
  let current, pending, timer, pulse, away = false;
  const desired = () => !away && !doc.hidden ? modeOf(body, scene) : undefined;
  function heartbeat() {
    if (!current) return;
    visit.flush();
    pulse = wait(heartbeat, 60_000);
  }
  function look() {
    const next = desired();
    if (next === (pending || current)) return;
    cancel(timer);
    cancel(pulse);
    pending = next;
    current = undefined;
    visit.enter(undefined);
    if (!next) return;
    function settle() {
      if (desired() !== next) return;
      pending = undefined;
      current = next;
      visit.enter(next);
      pulse = wait(heartbeat, 60_000);
    }
    if (visit.entered(next)) settle();
    else timer = wait(settle, 2000);
  }
  const watch = new Observer(look);
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-battle-setup'] });
  if (scene) watch.observe(scene, { attributes: true, attributeFilter: ['data-mode'] });
  doc.addEventListener('click', event => { const visible = desired(); if (visible) visit.click(event.target, visible); }, true);
  doc.addEventListener('visibilitychange', look);
  page.addEventListener('pagehide', () => { away = true; look(); });
  page.addEventListener('pageshow', () => { away = false; look(); });
  look();
}

function start() {
  // The entry screen may have replaced the address before this module runs.
  const original = performance.getEntriesByType('navigation')[0]?.name;
  if (!counted(location.search, window.top !== window) || original && !counted(new URL(original).search, false)) return;
  const send = visitTransport();
  if (!send || !crypto.randomUUID) return;
  let visit;
  const make = () => crypto.randomUUID();
  const previous = continueVisit(() => visit.handoff());
  const facts = {
    id: visitorId(() => localStorage, () => uuid.test(previous?.id) ? previous.id : make()), auto: navigator.webdriver === true,
    device: deviceOf({ touches: navigator.maxTouchPoints > 1, coarse: matchMedia('(pointer: coarse)').matches, width: screen.width, height: screen.height }),
    source: sourceOf(document.referrer, location.hostname),
  };
  visit = session({ facts, previous, make, send });
  if (facts.auto) { visit.flush(); return; }
  countVisit({ body: document.body, scene: document.getElementById('scene'), visit });
}

export const visitsEnabled = (production, release) => production === true && release === true;

if (typeof document !== 'undefined' && import.meta.env && visitsEnabled(import.meta.env.PROD, import.meta.env.LQ_VISITS)) {
  try { start(); } catch { /* 통계를 보내지 못해도 게임은 계속된다. */ }
}
