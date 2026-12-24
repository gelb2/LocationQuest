// 정본: [음악 플레이어](../../../README.md#음악-플레이어)
// 곡 목록: 기본 곡과 직접 연결한 곡, 지금 고른 곡의 번호, 목록의 줄.
import tracks from '../music-tracks.json' with { type: 'json' };
import { saveYouTube, youtubeItems, youtubePage, youtubeTrack } from '../youtube-link.mjs';
import { keep } from './keep.js';
import { HOST, TRACK, musicId } from './values.js';

/** `wanted` 는 이어 들을 곡 이름, `pick`·`discard` 는 줄의 단추를 누른 때 부른다. */
export function playerShelf({ dock, list, title }, wanted, { pick, discard }) {
  // 기본 곡 뒤에 직접 연결한 곡을 붙인다. 기기 파일은 저장소에서 읽는 대로 더한다.
  const items = [...tracks, ...youtubeItems().map(youtubeTrack)], rows = [];
  const restored = items.findIndex(item => musicId(item) === wanted);
  let last, track = restored >= 0 ? restored : Math.max(0, items.findIndex(item => musicId(item) === keep.get(TRACK)));
  /** 액자가 알려 준 제목을 저장하고 목록에 적는다. 재생목록은 처음 들은 영상의 제목을 목록에 남긴다. */
  function heard(value) {
    const item = items[track];
    if (item.own !== 'youtube') return;
    if (item.named !== value && (item.kind === 'video' || !item.named)) {
      saveYouTube({ kind: item.kind, id: item.id, title: value });
      Object.assign(item, youtubeTrack({ ...item, title: value }));
      rows[track].pick.textContent = item.title;
    }
    title.textContent = value;
  }
  /** 지금 곡을 목록과 제목에 표시한다. */
  function mark() {
    title.textContent = items[track].title;
    rows.forEach(({ pick }, i) => pick.setAttribute('aria-current', String(i === track)));
    if (items[track].own === 'youtube') dock.dataset.video = ''; else delete dock.dataset.video;
  }
  /** 목록에 한 줄을 더한다. */
  function enter(item) {
    const row = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.textContent = item.title;
    button.addEventListener('click', () => pick(items.indexOf(item)));
    row.append(button);
    const link = item.videoId ? HOST + '/watch?v=' + item.videoId : item.own === 'youtube' ? youtubePage(item) : '';
    if (link) {
      const out = document.createElement('a');
      out.href = link; out.target = '_blank'; out.rel = 'noopener'; out.textContent = '↗'; out.setAttribute('aria-label', item.title + ' YouTube에서 열기');
      row.append(out);
    }
    if (item.own) {
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'music-remove'; remove.textContent = '✕'; remove.setAttribute('aria-label', item.title + ' 삭제');
      remove.addEventListener('click', () => discard(item));
      row.append(remove);
    }
    rows.push({ row, pick: button });
    list.insertBefore?.(row, last) ?? list.append(row);
  }
  const savedAs = item => youtubeItems().find(each => each.kind === item.kind && each.id === item.id) ?? item;
  /** 저장한 값이 바뀐 곡을 목록에도 적는다. 목록에 없는 곡은 그대로 둔다. */
  function renew(saved) {
    const index = items.findIndex(each => each.own === 'youtube' && each.kind === saved.kind && each.id === saved.id);
    if (index < 0) return -1;
    items[index] = youtubeTrack(savedAs(saved));
    rows[index].pick.textContent = items[index].title;
    return index;
  }
  /** 새 곡을 목록에 더하고 그 번호를 준다. 이미 있으면 있는 번호를 준다. */
  function connect(item) {
    const index = items.findIndex(each => musicId(each) === item.key);
    if (index >= 0) return index;
    enter(item);
    return items.push(item) - 1;
  }
  /** 목록에서 한 줄을 뺀다. */
  function take(index) {
    items.splice(index, 1);
    const [{ row }] = rows.splice(index, 1);
    row.remove();
    if (index < track) track--;
  }
  return {
    heard, mark, savedAs, renew, connect, take,
    /** 맨 아래 칸 위에 처음 곡들을 적는다. */
    fill(bottom) { last = bottom; items.forEach(enter); },
    turn(index) { track = (index + items.length) % items.length; },
    /** 고른 곡을 다음에 열 때를 위해 적어 둔다. */
    remember() { keep.set(TRACK, musicId(items[track])); },
    find: test => items.findIndex(test), filter: test => items.filter(test), some: test => items.some(test), at: index => items[index],
    /** 듣던 곡이 보이게 민다. */
    reveal() { const row = rows[track].row; list.scrollTop = row.offsetTop + row.offsetHeight - list.offsetTop - list.clientHeight; },
    /** 이어 들을 곡이 목록에 있었는가. */
    restored: restored >= 0,
    get track() { return track; }, get item() { return items[track]; }, get count() { return items.length; },
  };
}
