// 정본: [유튜브 계정 연결](../../README.md#유튜브-계정-연결)
// 곡 목록 안에서 펴는 계정 화면. 펴서 연결된 계정을 확인하기 전에는 구글에 요청을 보내지 않는다.
import { sayBoth as say } from '../../../game-map/src/battle/copy/index.js';
import { account, connected, disconnect, likedVideos, myPlaylists, playlistVideos, signIn } from './youtube-account.mjs';
import { saveYouTube, youtubeItems } from './youtube-link.mjs';

const permissions = 'https://myaccount.google.com/permissions';
const links = [['YouTube 서비스 약관', 'https://www.youtube.com/t/terms'], ['Google 개인정보처리방침', 'https://policies.google.com/privacy'], ['LocationQuest 개인정보 처리방침', '/privacy'], ['Google 계정의 권한 관리', permissions]];
const told = { kept: '이 기기에 저장한 목록을 지웠습니다. Google 계정에 준 권한은 Google 계정의 권한 관리에서 거두세요', expired: '연결이 끝났습니다. 다시 연결해 주세요', quota: '오늘 YouTube 조회 한도를 다 썼습니다', failed: '연결하지 못했습니다', empty: '틀 수 있는 영상이 없습니다' };

/** `play(저장할 항목)` 은 고른 목록을 곡 목록에 더해 튼다. `renew(항목)` 은 다시 읽은 값을 곡에 적고, `forget()` 은 계정에서 읽은 것을 뺀다. */
export function youtubePanel({ list, adding, battle, play, renew, forget, shown }) {
  if (!account.clientId) return;
  const open = document.createElement('button'), view = document.createElement('li');
  open.type = 'button'; open.className = 'music-account-open'; open.textContent = say('YouTube 계정 연결'); open.dataset.say = 'YouTube 계정 연결'; open.dataset.both = '';
  view.className = 'music-account';
  adding.append(open);
  list.append(view);
  let lists, notice, asked = 0;
  const showing = () => list.dataset.account !== undefined;
  const button = (text, name, act) => {
    const made = document.createElement('button');
    made.type = 'button'; made.className = name; made.textContent = text;
    made.addEventListener('click', act);
    return made;
  };
  const line = (tag, name, text) => Object.assign(document.createElement(tag), { className: name, textContent: text });

  function row(entry) {
    const made = button('', 'music-account-list', () => choose(entry));
    if (entry.thumb) {
      const image = document.createElement('img');
      image.src = entry.thumb; image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      made.append(image);
    }
    const title = entry.id === 'LL' ? say('좋아요 표시한 영상') : entry.title;
    made.append(line('span', 'music-account-title', title), line('span', 'music-account-count', say('{N}곡', { N: entry.count })));
    return made;
  }
  function draw() {
    const parts = [], top = document.createElement('div');
    top.className = 'music-account-top';
    top.append(button(say('곡 목록'), 'music-account-back', dismiss), line('span', 'music-account-source', 'YouTube'));
    if (connected() || youtubeItems().some(item => item.account)) top.append(button(say('연결 끊기'), 'music-account-off', leave));
    parts.push(top);
    if (notice) parts.push(line('p', 'music-account-note', say(notice)));
    if (notice === told.kept) parts.push(Object.assign(document.createElement('a'), { className: 'music-account-revoke', href: permissions, target: '_blank', rel: 'noopener', textContent: say('Google 계정의 권한 관리') }));
    if (!connected()) {
      // 낮은 목록에서도 단추가 먼저 보이게 둔다.
      parts.push(button(say('동의하고 Google 로그인'), 'music-account-on', () => { try { signIn(); } catch { notice = told.failed; draw(); } }));
      if (battle()) parts.push(line('p', 'music-account-note', say('로그인하러 가면 지금 전투 화면을 벗어납니다')));
      parts.push(line('p', 'music-account-note', say('내 재생목록의 이름과 영상 번호를 읽어 이 기기에만 저장합니다. 로그인하면 아래 약관과 처리방침에 동의합니다.')));
    } else if (!lists) {
      if (!notice) parts.push(line('p', 'music-account-note', say('불러오는 중')));
      else parts.push(button(say('다시 불러오기'), 'music-account-on', load));
    } else {
      if (!lists.length) parts.push(line('p', 'music-account-note', say('재생목록이 없습니다')));
      parts.push(...lists.map(row));
    }
    const foot = document.createElement('div');
    foot.className = 'music-account-links';
    for (const [text, href] of links) foot.append(Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener', textContent: say(text) }));
    parts.push(foot);
    view.replaceChildren(...parts);
  }
  const fail = error => { notice = told[error?.why] ?? told.failed; if (error?.why === 'expired') lists = undefined; };
  async function load() {
    const ticket = ++asked;
    notice = undefined; lists = undefined; draw();
    try {
      // 좋아요 목록만 읽지 못해도 재생목록은 보인다.
      const [mine, liked] = await Promise.all([myPlaylists(), likedVideos().catch(() => undefined)]);
      if (ticket !== asked) return;
      lists = liked?.videos.length ? [liked, ...mine] : mine;
      await reread(ticket);
    } catch (error) { if (ticket !== asked) return; fail(error); }
    if (showing()) draw();
  }
  /** 가져온 곡은 30일 동안 둔다. 다시 읽을 때 이름, 영상 번호, 날짜를 함께 새로 적는다. 번호를 못 읽은 곡은 옛 날짜로 둔다. */
  async function reread(ticket) {
    for (const saved of youtubeItems().filter(item => item.account)) {
      const now = lists.find(each => each.id === saved.id);
      if (!now) continue;
      const videos = now.videos ?? (now.hidden ? await playlistVideos(now.id).catch(() => []) : undefined);
      if (ticket !== asked) return;
      if (videos && !videos.length) continue;
      const next = { kind: saved.kind, id: saved.id, account: Date.now(), videos, ...(now.title && { title: now.title }) };
      saveYouTube(next);
      renew(next);
    }
  }
  async function choose(entry) {
    const ticket = ++asked;
    try {
      const videos = entry.videos ?? (entry.hidden ? await playlistVideos(entry.id) : undefined);
      if (ticket !== asked || !showing()) return;
      if (videos && !videos.length) { notice = told.empty; return draw(); }
      notice = undefined;
      dismiss();
      play({ kind: 'playlist', id: entry.id, title: entry.id === 'LL' ? say('좋아요 표시한 영상') : entry.title, account: Date.now(), videos });
    } catch (error) { if (ticket !== asked) return; fail(error); draw(); }
  }
  async function leave() {
    asked++;
    lists = undefined; notice = undefined;
    forget();
    const gone = disconnect();
    draw();
    const ticket = asked;
    if (await gone || ticket !== asked) return;
    notice = told.kept;
    if (showing()) draw();
  }
  function dismiss() {
    delete list.dataset.account;
    view.replaceChildren();
  }
  function show(failed) {
    notice = failed ? told.failed : undefined;
    list.dataset.account = '';
    list.scrollTop = 0;
    shown?.();
    if (connected()) load(); else draw();
  }
  open.addEventListener('click', () => show());
  for (const type of ['lq:language', 'lq:both']) addEventListener(type, () => { if (showing()) draw(); });
  return { show, dismiss };
}
