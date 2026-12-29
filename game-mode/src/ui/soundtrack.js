// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 정식 사운드트랙의 파일. 곡마다 한 번 통째로 받아 이 기기에 두고, 그 뒤로는 둔 것만 읽는다. 서버에 조각을 달라고 하지 않는다.
import { fetchAgain } from '../fetch-again.js';
import tracks from './music-tracks.json' with { type: 'json' };

const NAME = 'lq-soundtrack', FOLDER = '/game-mode/audio/ost/';
const names = tracks.filter(({ audio }) => audio).map(({ audio }) => audio);
/** 받는 중인 곡과, 저장소가 막힌 기기에서 이 화면 동안 쥐고 있는 곡. */
const asking = new Map(), held = new Map();
let store;
const localApp = () => {
  const place = globalThis.location;
  return place?.protocol === 'tauri:' || place?.hostname === 'tauri.localhost';
};
const opened = () => store ??= Promise.resolve().then(() => globalThis.caches?.open(NAME)).catch(() => undefined);

function holdSong(name, song) {
  // 로컬 앱 묶음에서는 트랙을 모두 RAM 에 쌓지 않고 현재 재생 곡 하나만 둔다.
  if (localApp()) held.clear();
  held.set(name, song);
}

async function take(name) {
  const url = FOLDER + name, box = await opened();
  const kept = held.get(name) ?? await box?.match(url).then(found => found?.blob()).catch(() => undefined);
  if (kept) return kept;
  const response = await fetchAgain(url, { priority: 'low' });
  if (!response.ok) throw new Error(url + ' ' + response.status);
  const song = new Blob([await response.arrayBuffer()], { type: 'audio/mp4' });
  try {
    await box.put(url, new Response(song, { headers: { 'Content-Type': 'audio/mp4' } }));
    // Safari 의 비공개 창은 페이지를 옮긴 뒤 넣었다고 답하고 남기지 않는다.
    if (!await box.match(url)) holdSong(name, song);
  } catch { holdSong(name, song); }
  return song;
}

/** 곡 하나의 파일. 이 기기에 없을 때만 받는다. */
export function songOf(name) {
  if (!asking.has(name)) asking.set(name, take(name).finally(() => asking.delete(name)));
  return asking.get(name);
}

/** 재생하지 못한 파일을 버린다. 다음에 틀 때 새로 받는다. */
export async function dropSong(name) {
  held.delete(name);
  await (await opened())?.delete(FOLDER + name).catch(() => {});
}

/** 페이지를 떠날 때 메모리에 둔 곡 Blob 참조를 비운다. */
export function clearSoundtrack() {
  held.clear();
}

/** 메모리에 쥐고 있는 곡 수와 바이트. */
export function soundtrackStats() {
  let bytes = 0;
  for (const song of held.values()) bytes += song?.size ?? 0;
  return { held: held.size, bytes };
}

/** 이 기기에 없는 곡을 모두 받아 둔다. 바뀐 판의 옛 파일은 지운다. 받지 못한 곡은 틀 때 다시 받는다. */
export async function soundtrack() {
  if (localApp()) return;
  const box = await opened();
  // 받은 파일은 저장소에만 두고 메모리에 쥐지 않는다.
  await Promise.allSettled(names.map(async name => { if (!held.has(name) && !await box?.match(FOLDER + name)) await songOf(name); }));
  for (const { url } of await box?.keys().catch(() => []) ?? []) if (!names.some(name => url.endsWith(FOLDER + name))) await box.delete(url).catch(() => {});
}
