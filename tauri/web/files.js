// 전투가 명시적으로 저장할 때만 앱에 쓴다. 확인 응답이 와야 게임이 보관 중인 변경을 비운다.
const files = new Map([
  ['lq-battle-argos', 'argos'], ['lq.armory', 'armory'], ['lq:argos-operation', 'operation'],
  ['lq:argos', 'story'], ['lq:argos-journal', 'journal'], ['lq:breach', 'gauge'],
  // 광주의 진행은 서울과 다른 파일에 둔다(shared/storage.js 의 cityStorage).
  ['lq-battle-argos:gwangju', 'argos-gwangju'], ['lq:argos:gwangju', 'story-gwangju'],
  ['lq:argos-journal:gwangju', 'journal-gwangju'], ['lq:breach:gwangju', 'gauge-gwangju'],
]);
function request(method, file, data) {
  const xhr = new XMLHttpRequest();
  xhr.open(method, '/__desktop/progress/' + file, false);
  xhr.send(data);
  if (xhr.status === 204) return null;
  if (xhr.status === 200) return xhr.responseText;
  throw new Error('진행 기록 응답 오류 ' + xhr.status);
}

export function appFiles(local, send = request) {
  const current = new Map();
  function store(key, data) {
    const file = files.get(key);
    if (!file) return data === null ? local.removeItem(key) : local.setItem(key, data);
    if (current.get(key) === data) return;
    send(data === null ? 'DELETE' : 'POST', file, data);
    current.set(key, data);
  }
  return {
    // 무장고와 지도에서 나눠 쓰는 같은 기록을 투입 전에 한 번씩 읽는다.
    prepare() {
      for (const key of files.keys()) {
        try { this.getItem(key); } catch { /* 실패한 기록은 게임이 찾을 때 다시 읽는다. */ }
      }
    },
    getItem(key) {
      const file = files.get(key);
      if (!file) return local.getItem(key);
      if (!current.has(key)) current.set(key, send('GET', file));
      return current.get(key);
    },
    setItem(key, value) { store(key, String(value)); },
    removeItem(key) { store(key, null); },
  };
}
