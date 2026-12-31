// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 사용자가 고른 음악 파일을 그 기기의 IndexedDB에 둔다. 꺼낸 Blob은 손잡이라 재생하기 전에는 메모리에 읽지 않는다.
const name = 'lq-music-files', shelf = 'files';
/** 저장소가 이 시간(ms) 안에 답하지 않으면 실패로 넘긴다. [무장고 저장](../../../game-map/src/battle/armory-storage.js)과 같다. */
const LIMIT = 3000;
const silent = () => new Error('저장소가 답하지 않음');

/** 연결을 기다린다. 끊은 뒤 늦게 열린 연결은 `missed` 가 받는다. */
const opened = (request, missed) => new Promise((resolve, reject) => {
  let late = false;
  const timer = setTimeout(() => { late = true; reject(silent()); }, LIMIT);
  request.onerror = () => { clearTimeout(timer); reject(request.error); };
  request.onsuccess = () => { clearTimeout(timer); if (late) missed(request.result); else resolve(request.result); };
});

/** 판 번호를 정해 두지 않고 연다. 뒤의 판이 만든 저장소도 그대로 읽는다. */
async function open(version) {
  const request = globalThis.indexedDB.open(name, version);
  request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(shelf)) request.result.createObjectStore(shelf, { keyPath: 'id' }); };
  const db = await opened(request, db => db.close());
  db.onversionchange = () => db.close();
  if (db.objectStoreNames.contains(shelf)) return db;
  db.close();
  return open(db.version + 1);
}
async function act(mode, run) {
  const db = await open();
  try {
    const transaction = db.transaction(shelf, mode), store = transaction.objectStore(shelf);
    // 답하는지는 먼저 건 count 로 본다. 큰 파일을 적는 데 3초가 넘게 걸려도 끊지 않는다.
    const alive = store.count(), request = run(store);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(silent()), LIMIT);
      alive.onsuccess = () => clearTimeout(timer);
      transaction.oncomplete = resolve;
      transaction.onerror = transaction.onabort = () => { clearTimeout(timer); reject(transaction.error); };
    });
    return request.result;
  } finally { db.close(); }
}

/** 플레이어 목록의 한 줄. */
export const fileTrack = ({ id, name: label, blob }) => ({ own: 'file', key: 'file:' + id, id, blob, title: typeof label === 'string' && label.trim() || '음악 파일' });
export const audioFile = file => /^audio\//.test(file.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|caf|aif|aiff)$/i.test(file.name);
export const fileRecord = (file, id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)) =>
  ({ id, name: file.name.replace(/\.[^.]+$/, ''), blob: file, added: Date.now() });

/** 더한 차례로 준다. 저장소를 열 수 없으면 빈 목록이다. */
export async function storedFiles() {
  if (!globalThis.indexedDB) return [];
  try { return (await act('readonly', store => store.getAll())).filter(each => each?.blob && each.id !== undefined).sort((a, b) => (a.added ?? 0) - (b.added ?? 0)); }
  catch { return []; }
}
export async function storeFile(record) {
  try { await act('readwrite', store => store.put(record)); return true; } catch { return false; }
}
export async function removeFile(id) {
  try { await act('readwrite', store => store.delete(id)); return true; } catch { return false; }
}
