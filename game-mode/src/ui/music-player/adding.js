// 정본: [음악 플레이어](../../../README.md#음악-플레이어)
// 곡 더하기: 기기의 파일, 유튜브 주소, 연결한 유튜브 계정의 곡. 저장소에 적고 목록에 올린다.
import { audioFile, fileRecord, fileTrack, storeFile, storedFiles } from '../user-files.mjs';
import { parseYouTube, saveYouTube, unlinkYouTube, youtubeTrack } from '../youtube-link.mjs';
import { youtubePanel } from '../youtube-panel.js';
import { keep } from './keep.js';
import { label, write } from './words.js';
import { TRACK, musicId } from './values.js';

/** `play` 는 목록을 접고 그 번호의 곡을 튼다. `discard` 는 곡을 지운다. */
export function playerAdding({ list, picker }, { inBattle, shelf, player, tell, settle, unfold, play, discard }) {
  /** 목록 맨 아래의 두 단추와 주소 칸. */
  const adding = document.createElement('li'), addFile = document.createElement('button'), addVideo = document.createElement('button');
  const form = document.createElement('form'), address = document.createElement('input'), submit = document.createElement('button');
  adding.className = 'music-add';
  addFile.type = addVideo.type = 'button'; submit.type = 'submit';
  addFile.className = 'music-add-file'; write(addFile, '파일 추가');
  addVideo.className = 'music-add-video'; write(addVideo, 'YouTube 주소'); addVideo.setAttribute('aria-expanded', 'false');
  form.hidden = true; form.className = 'music-address';
  address.type = 'text'; address.inputMode = 'url'; address.autocomplete = 'off'; address.spellcheck = false; address.placeholder = 'https://youtu.be/…';
  label(address, 'YouTube 주소');
  write(submit, '추가');
  form.append(address, submit);
  adding.append(addFile, addVideo, form);
  list.append(adding);
  const addressOpen = on => { form.hidden = !on; addVideo.setAttribute('aria-expanded', String(on)); };
  /** 연결을 끊는다: 계정에서만 온 곡은 지우고, 직접 더한 곡은 계정에서 읽은 값만 뺀다. */
  function forget() {
    for (const item of shelf.filter(each => each.account)) {
      if (!item.direct) { discard(item); continue; }
      unlinkYouTube(item);
      const current = item === shelf.item;
      if (current) { player.stop(); player.drop(); }
      shelf.renew(item);
      if (current) { shelf.mark(); player.showVideo(); }
    }
  }
  addVideo.addEventListener('click', () => {
    addressOpen(form.hidden);
    if (!form.hidden) { address.focus(); form.scrollIntoView?.({ block: 'nearest' }); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const found = parseYouTube(address.value);
    if (!found) return tell('address');
    const saved = saveYouTube(found, true);
    const index = shelf.connect(youtubeTrack(shelf.savedAs(found)));
    shelf.renew(found);
    address.value = ''; addressOpen(false);
    play(index);
    if (!saved) tell('unsaved');
  });
  const panel = youtubePanel({
    list, adding, battle: inBattle,
    play(saved) {
      const kept = saveYouTube(saved);
      shelf.connect(youtubeTrack(shelf.savedAs(saved)));
      const index = shelf.renew(saved);
      play(index);
      if (!kept) tell('unsaved');
    },
    renew: shelf.renew, forget, shown: settle
  });
  // 글을 치는 키는 주행 키까지 게임에 보내지 않는다.
  for (const type of ['keydown', 'keyup']) address.addEventListener(type, event => event.stopPropagation());
  addFile.addEventListener('click', () => picker.click());
  picker.addEventListener('change', async () => {
    const chosen = [...picker.files], playable = chosen.filter(audioFile);
    picker.value = '';
    const records = playable.map(file => fileRecord(file)), [first] = records.map(record => shelf.connect(fileTrack(record)));
    // 듣던 곡이 없으면 첫 새 곡을 골라 둔다.
    if (first !== undefined && !player.wants) { unfold(false); player.choose(first); }
    if (playable.length < chosen.length) tell('file');
    let saved = true;
    // 적기 전에 목록에서 지운 곡은 건너뛴다.
    for (const record of records) if (shelf.some(item => item.own === 'file' && item.id === record.id)) saved = await storeFile(record) && saved;
    if (!saved && playable.length === chosen.length) tell('unsaved');
  });
  /** 기기에 저장한 파일을 목록에 더한다. `waiting` 은 지도를 다시 열기 전에 듣던 파일이다. */
  const restore = waiting => storedFiles().then(records => {
    for (const record of records) shelf.connect(fileTrack(record));
    // 앞서 고른 파일 곡, 지도를 다시 연 자리의 파일 곡으로 돌아간다. 그사이 곡을 만졌으면 그대로 둔다.
    const chosen = waiting?.videoId ?? keep.get(TRACK), index = shelf.find(item => item.own === 'file' && musicId(item) === chosen);
    if (index < 0 || player.touched) return shelf.mark();
    player.choose(index, false);
    if (waiting) player.reopen(waiting);
  });
  return { bottom: adding, panel, restore };
}
