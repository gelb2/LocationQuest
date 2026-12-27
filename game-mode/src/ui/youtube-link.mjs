// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 사용자가 붙인 유튜브 주소에서 ID만 뽑고, 연결한 목록을 저장한다. 입력한 글은 화면의 마크업이나 액자 주소에 넣지 않는다.
export const youtubeStore = 'lq-music-youtube';
/** 곡 더하기에 주소 칸을 두는가. 앱판은 이 파일 대신 tauri/web/offline.js 를 쓰고 두지 않는다. */
export const byAddress = true;
const hosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const videoId = /^[\w-]{11}$/, listId = /^(PL|UU|FL|OLAK5uy_)[\w-]{10,60}$/;

/** 영상이나 재생목록 주소면 { kind, id }, 아니면 null. */
export function parseYouTube(text) {
  let url;
  try {
    const typed = String(text).trim();
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : 'https://' + typed);
  } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  const short = url.hostname === 'youtu.be';
  if (!short && !hosts.has(url.hostname)) return null;
  const [, first, second] = url.pathname.split('/');
  const list = url.searchParams.get('list') ?? '';
  const video = short ? first : first === 'watch' ? url.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(first) ? second : null;
  if (listId.test(list) && (video || first === 'playlist')) return { kind: 'playlist', id: list };
  // 자동으로 만든 믹스(RD…)와 비공개 목록이 붙은 영상 주소는 그 영상만 튼다.
  return videoId.test(video ?? '') ? { kind: 'video', id: video } : null;
}

/** 예전 판이 구글 계정에서 읽어 둔 값(이름, 영상 번호, 날짜)은 쓰지 않는다. 주소로도 더한 곡은 남고 계정에서만 가져온 곡은 빠진다. */
function pasted(item) {
  if (item?.account === undefined) return item;
  if (!item.direct) return undefined;
  const { account, direct, videos, title, ...rest } = item;
  return rest;
}
const current = saved => raw(saved).map(pasted).filter(item => item !== undefined);
const known = item => typeof item?.id === 'string' && (item.kind === 'video' ? videoId : item.kind === 'playlist' ? listId : undefined)?.test(item.id);
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(youtubeStore));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
const raw = saved => Array.isArray(saved.items) ? saved.items : [];
function write(change) {
  const saved = read();
  try { localStorage.setItem(youtubeStore, JSON.stringify({ v: 1, ...saved, items: change(current(saved)) })); return true; } catch { return false; }
}
const same = (a, b) => a?.kind === b.kind && a?.id === b.id;

/** 저장한 곡. 지금 판이 모르는 항목은 저장소에 두고 목록에서만 뺀다. */
export const youtubeItems = () => current(read()).filter(known);
export const saveYouTube = item => write(items => items.some(each => same(each, item))
  ? items.map(each => same(each, item) ? { ...each, ...item } : each) : [...items, item]);
export const removeYouTube = item => write(items => items.filter(each => !same(each, item)));

/** 플레이어 목록의 한 줄. */
export const youtubeTrack = ({ kind, id, title }) => {
  const named = typeof title === 'string' && title.trim() || '';
  return { own: 'youtube', key: `yt:${kind}:${id}`, kind, id, named,
    title: kind === 'playlist' ? 'YouTube 재생목록' + (named ? ' · ' + named : '') : named || 'YouTube 영상' };
};
export const youtubePage = ({ kind, id }) => 'https://www.youtube.com/' + (kind === 'playlist' ? 'playlist?list=' : 'watch?v=') + encodeURIComponent(id);
