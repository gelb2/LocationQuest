// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 사용자가 고른 음악 파일을 그 기기의 IndexedDB에 둔다. 꺼낸 Blob은 손잡이라 재생하기 전에는 메모리에 읽지 않는다.
const name = 'lq-music-files', shelf = 'files';
const done = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

/** 판 번호를 정해 두지 않고 연다. 뒤의 판이 만든 저장소도 그대로 읽는다. */
async function open(version) {
  const request = globalThis.indexedDB.open(name, version);
  request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(shelf)) request.result.createObjectStore(shelf, { keyPath: 'id' }); };
  const db = await done(request);
  db.onversionchange = () => db.close();
  if (db.objectStoreNames.contains(shelf)) return db;
  db.close();
  return open(db.version + 1);
}
async function act(mode, run) {
  const db = await open();
  try {
    const transaction = db.transaction(shelf, mode), request = run(transaction.objectStore(shelf));
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = transaction.onabort = () => reject(transaction.error); });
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
