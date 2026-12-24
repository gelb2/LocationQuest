// 정본: [무장고 저장](../../../design/BATTLE-CANON.md#무장고)
// 무장고 레코드 하나를 읽고 쓴다. IndexedDB 가 1차이고 localStorage 사본을 함께 적는다. 둘 다 없으면 메모리만 쓴다.
export const DB_NAME = 'lq-argos-armory', STORE_NAME = 'state', DB_VERSION = 1, RECORD_KEY = 'armory';
export const MIRROR_KEY = 'lq.armory';
/** 저장소가 이 시간(ms) 안에 답하지 않으면 localStorage 사본만 쓴다. 뒤로 내렸다 돌아온 앱에서 연결이 끊긴 채 답이 없을 때가 있다. */
const OPEN_TIMEOUT_MS = 3000;

const factory = globalThis.indexedDB;
function browserStore() {
  try { return globalThis.localStorage; } catch { return undefined; } // 저장을 막은 브라우저는 접근에서 던진다
}

const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : null;
const newer = (a, b) => !a ? b : !b ? a : (b.revision > a.revision ? b : a);

export function createArmoryStorage({ idb = factory, local = browserStore() } = {}) {
  let opening, broken = !idb;

  function open() {
    opening ??= new Promise(resolve => {
      const fail = () => { broken = true; resolve(null); };
      const timer = setTimeout(fail, OPEN_TIMEOUT_MS);
      try {
        const request = idb.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME); };
        request.onblocked = request.onerror = () => { clearTimeout(timer); fail(); };
        request.onsuccess = () => {
          clearTimeout(timer);
          const db = request.result;
          // 늦게 열린 연결은 닫는다. 다른 탭이 판을 올리면 닫고 다음 저장 때 다시 연다.
          if (broken) { db.close(); return; }
          db.onversionchange = () => { db.close(); opening = undefined; };
          db.onclose = () => { opening = undefined; };
          resolve(db);
        };
      } catch { clearTimeout(timer); fail(); }
    });
    return opening;
  }

  /** 트랜잭션 하나. 끝까지 적힌 뒤에만 결과를 낸다. */
  function run(db, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = work(tx.objectStore(STORE_NAME));
      const timer = setTimeout(() => { broken = true; reject(new Error('저장소가 답하지 않음')); }, OPEN_TIMEOUT_MS);
      tx.oncomplete = () => { clearTimeout(timer); resolve(request.result); };
      tx.onabort = tx.onerror = () => { clearTimeout(timer); reject(tx.error); };
    });
  }

  function mirrored() {
    try { return record(JSON.parse(local?.getItem(MIRROR_KEY) ?? 'null')); } catch { return null; } // 읽을 수 없게 깨진 것만 버린다
  }
  function mirror(value) {
    try { local.setItem(MIRROR_KEY, JSON.stringify(value)); return true; } catch { return false; }
  }

  return {
    /** 사본만 바로 적는다. */
    mirror,
    /** 지금 적혀 있는 사본. 다른 탭이 적었으면 그 기록이다. */
    mirrored,
    async load() {
      let stored = null;
      if (!broken) {
        try {
          const db = await open();
          if (db) stored = record(await run(db, 'readonly', store => store.get(RECORD_KEY)));
        } catch { /* 읽지 못하면 사본을 쓴다 */ }
      }
      return newer(stored, mirrored());
    },
    /** IndexedDB 에 적는다. 적었으면 true. 쓸 수 있는데 실패하면 false 라 다음 시점에 다시 적는다. `copied` 는 사본을 먼저 적었는지다. */
    async save(value, copied) {
      if (broken) return copied || !local;
      try {
        const db = await open();
        if (!db) return copied || !local;
        await run(db, 'readwrite', store => store.put(value, RECORD_KEY));
        return true;
      } catch { opening = undefined; return broken && copied; }
    },
  };
}
