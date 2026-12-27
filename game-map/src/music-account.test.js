// 정본: [유튜브 계정 연결](../../design/BATTLE-CANON.md#유튜브-계정-연결)
// 구글 로그인과 API 는 가짜 응답으로 시험한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { account, connected, disconnect, likedVideos, myPlaylists, playlistVideos, signIn, signInAddress, stateKey, takeReturn, tokenKey } from '../../game-mode/src/ui/youtube-account.mjs';
import { saveYouTube, youtubeItems, youtubeStore, youtubeTrack } from '../../game-mode/src/ui/youtube-link.mjs';
import { videoSource } from '../../game-mode/src/ui/video-frame.js';

const script = readFileSync(new URL('../public/youtube-return.js', import.meta.url), 'utf8');
const ORIGIN = 'https://example.invalid', ID = 'dQw4w9WgXcQ', OTHER = 'abcdefghijk', LIST = 'PL0123456789abcdef';

const shelf = (saved = {}) => {
  const values = new Map(Object.entries(saved));
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
};
function give(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
}
/** 돌아온 페이지의 스크립트를 가짜 주소에서 돌린다. */
function comeBack(hash, local, session) {
  const seen = { address: [], gone: undefined };
  const location = { hash, pathname: '/game-map/youtube-return.html', replace: to => { seen.gone = to; } };
  runInNewContext(script, { location, history: { replaceState: (...args) => seen.address.push(args[2]) }, localStorage: local, sessionStorage: session, URLSearchParams, JSON, Date, Number });
  return seen;
}
const waiting = (back = '/?city=seoul', state = 'abc') => ({ [stateKey]: JSON.stringify({ state, back, until: Date.now() + 60000 }) });

test('로그인 주소는 읽기 전용 범위 하나와 state 를 담는다', () => {
  const url = new URL(signInAddress('client', ORIGIN, 'abc'));
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(Object.fromEntries(url.searchParams), { client_id: 'client', redirect_uri: ORIGIN + '/game-map/youtube-return.html',
    response_type: 'token', scope: 'https://www.googleapis.com/auth/youtube.readonly', state: 'abc' });
});

test('돌아온 페이지는 주소의 토큰을 지우고 state 가 맞을 때만 넘긴다', () => {
  const local = shelf(waiting()), session = shelf();
  const right = comeBack('#access_token=secret&expires_in=3599&state=abc', local, session);
  assert.deepEqual([right.address, right.gone], [['/game-map/youtube-return.html'], '/?city=seoul']);
  assert.equal(JSON.parse(session.getItem(tokenKey)).token, 'secret');
  assert.equal(local.values.size, 0);
  for (const [saved, hash] of [[waiting(), '#access_token=x&expires_in=10&state=zzz'], [{}, '#access_token=x&expires_in=10&state=abc'],
    [{ [stateKey]: JSON.stringify({ state: 'abc', back: '/', until: 1 }) }, '#access_token=x&expires_in=10&state=abc']]) {
    const held = shelf();
    assert.equal(comeBack(hash, shelf(saved), held).gone, '/');
    assert.equal(held.values.size, 0);
  }
  for (const back of ['https://evil.example/', '//evil.example/', '/\\evil.example']) assert.equal(comeBack('#error=access_denied&state=abc', shelf(waiting(back)), shelf()).gone, '/');
});

test('로그인하러 가기 전에 state 를 적고, 돌아온 토큰은 받자마자 저장소에서 지운다', async t => {
  const local = shelf(), session = shelf();
  let went;
  give(t, { localStorage: local, sessionStorage: session, location: { origin: ORIGIN, pathname: '/game-map', search: '?city=seoul', assign: to => { went = new URL(to); } } });
  account.clientId = 'client'; t.after(() => { account.clientId = ''; });
  signIn();
  const kept = JSON.parse(local.getItem(stateKey));
  assert.equal(went.searchParams.get('state'), kept.state);
  assert.match(kept.state, /^[0-9a-f]{32}$/);
  assert.equal(kept.back, '/game-map?city=seoul');
  assert.equal(takeReturn(), undefined);
  comeBack(`#access_token=secret&expires_in=3599&state=${kept.state}`, local, session);
  assert.deepEqual(takeReturn(), { failed: false });
  assert.ok(connected());
  assert.equal(session.values.size + local.values.size, 0);
});

test('재생목록, 좋아요 영상, 비공개 목록의 영상을 읽고 연결을 끊는다', async t => {
  const asked = [];
  const answers = {
    playlists: url => url.searchParams.get('pageToken') ? { items: [{ id: 'PLsecond000000', snippet: { title: '둘째' }, contentDetails: { itemCount: 1 }, status: { privacyStatus: 'private' } }] }
      : { nextPageToken: 'n', items: [{ id: LIST, snippet: { title: '첫째', thumbnails: { default: { url: 'https://i.ytimg.com/vi/x/default.jpg' } } }, contentDetails: { itemCount: 3 }, status: { privacyStatus: 'public' } }] },
    videos: () => ({ pageInfo: { totalResults: 3 }, items: [{ id: ID, snippet: { thumbnails: { default: { url: 'https://evil.example/a.jpg' } } }, status: { privacyStatus: 'public', embeddable: true } },
      { id: OTHER, status: { privacyStatus: 'unlisted', embeddable: false } }] }),
    playlistItems: () => ({ items: [{ contentDetails: { videoId: ID }, status: { privacyStatus: 'public' } }, { contentDetails: { videoId: OTHER }, status: { privacyStatus: 'private' } }] })
  };
  give(t, { fetch: async (address, options) => {
    const url = new URL(address);
    asked.push({ url, options });
    return { ok: true, status: 200, json: async () => answers[url.pathname.split('/').pop()]?.(url) ?? {} };
  }, sessionStorage: shelf({ [tokenKey]: JSON.stringify({ token: 'secret', until: Date.now() + 60000 }) }) });
  takeReturn();
  assert.deepEqual(await myPlaylists(), [{ id: LIST, title: '첫째', count: 3, thumb: 'https://i.ytimg.com/vi/x/default.jpg', hidden: false },
    { id: 'PLsecond000000', title: '둘째', count: 1, thumb: '', hidden: true }]);
  assert.deepEqual(await likedVideos(), { id: 'LL', count: 3, thumb: '', videos: [ID] });
  assert.deepEqual(await playlistVideos(LIST), [ID]);
  for (const { url, options } of asked) {
    assert.equal(url.origin, 'https://www.googleapis.com');
    assert.equal(options.headers.Authorization, 'Bearer secret');
    assert.ok(!url.href.includes('secret'));
  }
  asked.length = 0;
  await disconnect();
  assert.equal(asked[0].url.href, 'https://oauth2.googleapis.com/revoke');
  assert.equal(asked[0].options.body.get('token'), 'secret');
  assert.ok(!connected());
  await assert.rejects(myPlaylists(), { why: 'expired' });
});

test('만료된 토큰과 조회 한도는 까닭을 알린다', async t => {
  let answer;
  give(t, { fetch: async () => answer, sessionStorage: shelf() });
  const connect = () => { sessionStorage.setItem(tokenKey, JSON.stringify({ token: 's', until: Date.now() + 60000 })); takeReturn(); };
  const refuse = (status, reason) => ({ ok: false, status, json: async () => ({ error: { errors: [{ reason }] } }) });
  connect(); answer = refuse(403, 'quotaExceeded');
  await assert.rejects(myPlaylists(), { why: 'quota' });
  answer = refuse(404, 'channelNotFound');
  assert.deepEqual(await myPlaylists(), []);
  answer = refuse(401, 'authError');
  await assert.rejects(myPlaylists(), { why: 'expired' });
  assert.ok(!connected());
});

test('계정에서 가져온 목록은 30일 동안 두고, 영상 번호 목록은 액자의 playlist 로 튼다', t => {
  give(t, { localStorage: shelf() });
  saveYouTube({ kind: 'playlist', id: 'LL', title: '좋아요', account: Date.now(), videos: [ID, OTHER] });
  saveYouTube({ kind: 'playlist', id: LIST, account: Date.now() - 31 * 86_400_000 });
  assert.deepEqual(youtubeItems().map(item => item.id), ['LL']);
  const track = youtubeTrack(youtubeItems()[0]);
  const url = new URL(videoSource(track, { origin: ORIGIN, autoplay: true }));
  assert.deepEqual([url.pathname, url.searchParams.get('playlist'), url.searchParams.get('list')], ['/embed/' + ID, OTHER, null]);
  saveYouTube({ kind: 'video', id: ID });
  assert.ok(!localStorage.getItem(youtubeStore).includes(LIST));
  assert.equal(youtubeItems().length, 2);
  localStorage.setItem(youtubeStore, JSON.stringify({ v: 1, items: [{ kind: 'playlist', id: 'LL' }, { kind: 'playlist', id: LIST, videos: ['../x'] }] }));
  assert.deepEqual(youtubeItems(), []);
});

test('클라이언트 ID 가 없으면 연결 단추를 만들지 않는다', async t => {
  const kept = account.clientId; account.clientId = ''; t.after(() => { account.clientId = kept; });
  const { youtubePanel } = await import('../../game-mode/src/ui/youtube-panel.js');
  assert.equal(account.clientId, '');
  assert.equal(youtubePanel({}), undefined);
});

test('적어 둔 것은 웹 클라이언트 ID 하나뿐이고 보안 비밀이나 키는 없다', () => {
  const kept = JSON.parse(readFileSync(new URL('../../game-mode/src/ui/youtube-account.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(kept), ['clientId']);
  assert.match(kept.clientId, /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
});
