// 정본: [방문 통계](../../OPERATOR-SECURITY-CANON.md#방문-통계)
// 지도를 연 것, 일반모드에 들어간 것, 게임모드에 들어간 것을 페이지마다 한 번씩 알린다. 답을 기다리지 않고, 막히거나 실패해도 지도는 그대로 돈다.
// 저장소에는 페이지를 열 때 한 번만 손댄다. 전투 중에는 저장하거나 매 장 계산하는 일이 없다.

export const visitAddress = '/api/visits';
const key = 'lq:visitor';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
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
  return !framed && !['still', 'measure', 'board'].some(name => query.has(name)) && !query.getAll('view').includes('board') && query.get('scene') !== 'illustration';
};

export function countVisit({ body, scene, facts, send, Observer = MutationObserver, wait = setTimeout, cancel = clearTimeout }) {
  send({ ...facts, step: 'open' });
  if (facts.auto) return;
  const left = new Set(['explore', 'battle']);
  let timer;
  // 모드를 바꾸는 사이에 잠깐 비는 상태를 세지 않게 2초 뒤에 다시 본다.
  const settle = () => {
    const mode = modeOf(body, scene);
    if (!left.delete(mode)) return;
    send({ ...facts, step: mode });
    if (!left.size) watch.disconnect();
  };
  const look = () => { cancel(timer); if (left.has(modeOf(body, scene))) timer = wait(settle, 2000); };
  const watch = new Observer(look);
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-battle-setup'] });
  if (scene) watch.observe(scene, { attributes: true, attributeFilter: ['data-mode'] });
  look();
}

// 보안 연결이 아니면 무작위 번호를 만들 수 없어 세지 않는다.
if (typeof document !== 'undefined' && crypto.randomUUID && counted(location.search, window.top !== window)) {
  const auto = navigator.webdriver === true;
  // 이 컴퓨터에서 돌리는 검사는 알리지 않는다.
  if (!auto || !['127.0.0.1', 'localhost'].includes(location.hostname)) countVisit({
    body: document.body, scene: document.getElementById('scene'),
    facts: {
      id: visitorId(() => localStorage, () => crypto.randomUUID()), auto,
      device: deviceOf({ touches: navigator.maxTouchPoints > 1, coarse: matchMedia('(pointer: coarse)').matches, width: screen.width, height: screen.height }),
      source: sourceOf(document.referrer, location.hostname),
    },
    send(signal) {
      const text = JSON.stringify(signal);
      try {
        if (!navigator.sendBeacon?.(visitAddress, text)) fetch(visitAddress, { method: 'POST', body: text, keepalive: true }).catch(() => {});
      } catch { /* 세지 못해도 지도는 그대로 돈다 */ }
    },
  });
}
