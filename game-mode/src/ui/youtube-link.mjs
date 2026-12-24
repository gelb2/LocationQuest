// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 사용자가 붙인 유튜브 주소에서 ID만 뽑고, 연결한 목록을 저장한다. 입력한 글은 화면의 마크업이나 액자 주소에 넣지 않는다.
export const youtubeStore = 'lq-music-youtube';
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

/** 계정에서 가져온 곡(account: 읽은 시각)은 30일이 지나면 쓰지 않고 지운다(YouTube API 개발자 정책 III.E.4). */
const fresh = item => item?.account === undefined || Date.now() - item.account < 30 * 86_400_000;
const videoList = videos => Array.isArray(videos) && videos.length > 0 && videos.every(id => videoId.test(id));
function known(item) {
  if (!item || typeof item.id !== 'string' || !fresh(item) || (item.videos !== undefined && !videoList(item.videos))) return false;
  if (item.kind === 'video') return videoId.test(item.id);
  // 좋아요 표시한 영상(LL)은 영상 번호를 함께 적은 것만 튼다.
  return item.kind === 'playlist' && (listId.test(item.id) || (item.id === 'LL' && videoList(item.videos)));
}
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(youtubeStore));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
const raw = saved => Array.isArray(saved.items) ? saved.items : [];
function write(change) {
  const saved = read();
  try { localStorage.setItem(youtubeStore, JSON.stringify({ v: 1, ...saved, items: change(raw(saved).filter(fresh)) })); return true; } catch { return false; }
}
const same = (a, b) => a?.kind === b.kind && a?.id === b.id;

/** 저장한 곡. 지금 판이 모르는 항목은 저장소에 두고 목록에서만 뺀다. */
export const youtubeItems = () => raw(read()).filter(known);
export const saveYouTube = item => write(items => items.some(each => same(each, item))
  ? items.map(each => same(each, item) ? { ...each, ...item } : each) : [...items, item]);
export const removeYouTube = item => write(items => items.filter(each => !same(each, item)));

/** 플레이어 목록의 한 줄. */
export const youtubeTrack = ({ kind, id, title, account, videos }) => {
  const named = typeof title === 'string' && title.trim() || '';
  return { own: 'youtube', key: `yt:${kind}:${id}`, kind, id, named, ...(account && { account }), ...(videos && { videos }),
    title: kind === 'playlist' ? 'YouTube 재생목록' + (named ? ' · ' + named : '') : named || 'YouTube 영상' };
};
export const youtubePage = ({ kind, id }) => 'https://www.youtube.com/' + (kind === 'playlist' ? 'playlist?list=' : 'watch?v=') + encodeURIComponent(id);
