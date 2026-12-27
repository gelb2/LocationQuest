// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 곡 목록: 기본 곡과 직접 연결한 곡, 지금 고른 곡의 번호, 목록의 줄.
import tracks from '../music-tracks.json' with { type: 'json' };
import { saveYouTube, youtubeItems, youtubePage, youtubeTrack } from '../youtube-link.mjs';
import { keep } from './keep.js';
import { titled, word } from './words.js';
import { BATTLE_TRACK, HOST, TRACK, musicId } from './values.js';

/** `wanted` 는 이어 들을 곡 이름, `pick`·`discard` 는 줄의 단추를 누른 때 부른다. */
export function playerShelf({ dock, list, title }, wanted, { inBattle, pick, discard }) {
  // 기본 곡 뒤에 직접 연결한 곡을 붙인다. 기기 파일은 저장소에서 읽는 대로 더한다.
  const items = [...tracks, ...youtubeItems().map(youtubeTrack)], rows = [];
  const restored = items.findIndex(item => musicId(item) === wanted);
  // 탐색과 전투는 처음 곡과 고른 곡을 따로 둔다.
  const slot = () => inBattle() ? BATTLE_TRACK : TRACK;
  const first = () => Math.max(0, items.findIndex(item => item.first === (inBattle() ? 'battle' : 'explore')));
  const home = () => { const index = items.findIndex(item => musicId(item) === keep.get(slot())); return index < 0 ? first() : index; };
  let last, track = restored >= 0 ? restored : home();
  /** 액자가 알려 준 제목을 저장하고 목록에 적는다. 재생목록은 처음 들은 영상의 제목을 목록에 남긴다. */
  function heard(value) {
    const item = items[track];
    if (item.own !== 'youtube') return;
    if (item.named !== value && (item.kind === 'video' || !item.named)) {
      saveYouTube({ kind: item.kind, id: item.id, title: value });
      Object.assign(item, youtubeTrack({ ...item, title: value }));
      print(rows[track], item);
    }
    title.textContent = value;
  }
  /** 지금 곡을 목록과 제목에 표시한다. */
  function mark() {
    title.textContent = titled(items[track]);
    rows.forEach(({ pick }, i) => pick.setAttribute('aria-current', String(i === track)));
    if (items[track].own === 'youtube') dock.dataset.video = ''; else delete dock.dataset.video;
  }
  /** 한 줄에 곡 이름과 단추 이름을 적는다. */
  function print({ pick, out, remove }, item) {
    const TITLE = titled(item);
    pick.textContent = TITLE;
    out?.setAttribute('aria-label', word('{TITLE} YouTube에서 열기', { TITLE }));
    remove?.setAttribute('aria-label', word('{TITLE} 삭제', { TITLE }));
  }
  /** 바뀐 언어로 목록을 다시 적는다. 재생목록에서 듣는 영상의 제목은 목록의 이름과 달라 그대로 둔다. */
  function rename() {
    const own = title.textContent === rows[track].pick.textContent;
    rows.forEach((each, i) => print(each, items[i]));
    if (own) title.textContent = titled(items[track]);
  }
  /** 목록에 한 줄을 더한다. */
  function enter(item) {
    const row = document.createElement('li'), button = document.createElement('button'), made = { row, pick: button };
    button.type = 'button';
    button.addEventListener('click', () => pick(items.indexOf(item)));
    row.append(button);
    const link = item.videoId ? HOST + '/watch?v=' + item.videoId : item.own === 'youtube' ? youtubePage(item) : '';
    if (link) {
      const out = made.out = document.createElement('a');
      out.href = link; out.target = '_blank'; out.rel = 'noopener'; out.textContent = '↗';
      row.append(out);
    }
    if (item.own) {
      const remove = made.remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'music-remove'; remove.textContent = '✕';
      remove.addEventListener('click', () => discard(item));
      row.append(remove);
    }
    print(made, item);
    rows.push(made);
    list.insertBefore?.(row, last) ?? list.append(row);
  }
  const savedAs = item => youtubeItems().find(each => each.kind === item.kind && each.id === item.id) ?? item;
  /** 저장한 값이 바뀐 곡을 목록에도 적는다. 목록에 없는 곡은 그대로 둔다. */
  function renew(saved) {
    const index = items.findIndex(each => each.own === 'youtube' && each.kind === saved.kind && each.id === saved.id);
    if (index < 0) return -1;
    items[index] = youtubeTrack(savedAs(saved));
    print(rows[index], items[index]);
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
    heard, mark, rename, savedAs, renew, connect, take,
    /** 맨 아래 칸 위에 처음 곡들을 적는다. */
    fill(bottom) { last = bottom; items.forEach(enter); },
    turn(index) { track = (index + items.length) % items.length; },
    /** 고른 곡을 다음에 열 때를 위해 적어 둔다. */
    remember() { keep.set(slot(), musicId(items[track])); },
    /** 이 화면에서 앞서 고른 곡의 이름. */
    get chosen() { return keep.get(slot()); },
    /** 이 화면의 처음 곡과, 고른 곡이 있으면 그 곡의 번호. */
    get first() { return first(); }, get home() { return home(); },
    find: test => items.findIndex(test), filter: test => items.filter(test), some: test => items.some(test), at: index => items[index],
    /** 듣던 곡이 보이게 민다. */
    reveal() { const row = rows[track].row; list.scrollTop = row.offsetTop + row.offsetHeight - list.offsetTop - list.clientHeight; },
    /** 이어 들을 곡이 목록에 있었는가. */
    restored: restored >= 0,
    get track() { return track; }, get item() { return items[track]; }, get count() { return items.length; },
  };
}
