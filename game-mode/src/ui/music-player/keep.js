// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 이 기기에 저장하고 읽는다. 저장소가 막혀 있어도 재생은 이어진다.
export const keep = { get: key => { try { return localStorage.getItem(key); } catch { return null; } }, set: (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* 저장 못 해도 재생에는 영향 없음 */ } } };
