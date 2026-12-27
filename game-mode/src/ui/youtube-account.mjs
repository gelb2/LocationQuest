// 정본: [유튜브 계정 연결](../../../design/BATTLE-CANON.md#유튜브-계정-연결)
// 구글 로그인은 페이지를 옮겼다가 돌아온다. 접근 토큰은 이 파일의 변수에만 두고 우리 서버에 보내지 않는다.
import config from './youtube-account.json' with { type: 'json' };

export const account = { clientId: config.clientId };
export const stateKey = 'lq-youtube-state', tokenKey = 'lq-youtube-token';
const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const API = 'https://www.googleapis.com/youtube/v3/';
/** 한 번에 읽는 쪽 수. 한 쪽은 50개이고 조회 한도 1유닛이다. */
const PAGES = 4;
let session;

export const connected = () => Boolean(session) && session.until > Date.now();

export function signInAddress(clientId, origin, state) {
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: origin + '/game-map/youtube-return.html', response_type: 'token', scope: SCOPE, state
  });
}

/** 돌아올 화면과 state 를 적고 구글 로그인으로 간다. 홈 화면 앱은 탭 저장소가 바뀔 수 있어 기기 저장소를 쓴다. */
export function signIn() {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(stateKey, JSON.stringify({ state, back: location.pathname + location.search, until: Date.now() + 600000 }));
  location.assign(signInAddress(account.clientId, location.origin, state));
}

/** 돌아온 페이지(youtube-return.js)가 넘긴 결과를 한 번 받고 지운다. 로그인에서 돌아온 것이 아니면 undefined. */
export function takeReturn() {
  let handed;
  try {
    handed = JSON.parse(sessionStorage.getItem(tokenKey));
    sessionStorage.removeItem(tokenKey);
  } catch { return; }
  if (!handed) return;
  if (typeof handed.token !== 'string') return { failed: true };
  session = { token: handed.token, until: Number(handed.until) || 0 };
  return { failed: false };
}

/** 실패의 까닭: expired(다시 연결), quota(하루 조회 한도), failed. */
const failure = why => Object.assign(new Error(why), { why });
async function get(path, params) {
  if (!connected()) throw failure('expired');
  let answer, body;
  try {
    answer = await fetch(API + path + '?' + new URLSearchParams(params), { headers: { Authorization: 'Bearer ' + session.token }, cache: 'no-store' });
    body = await answer.json();
  } catch { throw failure('failed'); }
  if (answer.ok) return body;
  if (answer.status === 401) { session = undefined; throw failure('expired'); }
  const reason = body?.error?.errors?.[0]?.reason ?? '';
  // 채널을 만든 적 없는 계정은 재생목록이 없다.
  if (reason === 'channelNotFound' || reason === 'playlistNotFound') return { items: [] };
  throw failure(/quota|rateLimit/i.test(reason) ? 'quota' : 'failed');
}
async function pages(path, params) {
  const items = [];
  let pageToken, total = 0;
  for (let page = 0; page < PAGES; page++) {
    const body = await get(path, { ...params, maxResults: 50, ...(pageToken && { pageToken }) });
    items.push(...body.items ?? []);
    total = body.pageInfo?.totalResults ?? items.length;
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return { items, total };
}

const picture = thumbnails => {
  const url = thumbnails?.default?.url ?? thumbnails?.medium?.url;
  return typeof url === 'string' && url.startsWith('https://i.ytimg.com/') ? url : '';
};
const playable = video => video.status?.privacyStatus !== 'private' && video.status?.embeddable !== false;

/** 내 재생목록. */
export async function myPlaylists() {
  const { items } = await pages('playlists', { part: 'snippet,contentDetails,status', mine: 'true' });
  return items.map(list => ({ id: list.id, title: String(list.snippet?.title ?? ''), count: list.contentDetails?.itemCount ?? 0,
    thumb: picture(list.snippet?.thumbnails), hidden: list.status?.privacyStatus === 'private' }));
}
/** 좋아요 표시한 영상. 영상 번호를 그대로 틀 목록으로 쓴다. */
export async function likedVideos() {
  const { items, total } = await pages('videos', { part: 'snippet,status', myRating: 'like' });
  const videos = items.filter(playable).map(video => video.id);
  return { id: 'LL', count: total, thumb: picture(items[0]?.snippet?.thumbnails), videos };
}
/** 비공개 재생목록은 액자가 목록 번호로 열지 못해 영상 번호를 읽어 튼다. */
export async function playlistVideos(id) {
  const { items } = await pages('playlistItems', { part: 'contentDetails,status', playlistId: id });
  return items.filter(playable).map(item => item.contentDetails?.videoId).filter(Boolean);
}

/** 권한을 거둔다. 취소 주소는 CORS 를 열지 않아 답을 읽지 않는다. 토큰이 없거나 요청이 나가지 않으면 false 다. */
export async function disconnect() {
  const token = session?.token;
  session = undefined;
  if (!token) return false;
  try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token }) }); return true; } catch { return false; }
}
