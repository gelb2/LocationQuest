// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
/** 작전 화면에서 출격하기를 누른 뒤의 로딩 화면. 파일은 첫 로딩에서 모두 받아 두고, 받지 못했으면 앞의 로딩 막으로 투입한다. */
export function battleOpening() {
  let show, getting, images, decoding, disposed = false, hurried = false;
  async function receive(signal) {
    const [{ music, pictures, voices }, { openingShow }] = await Promise.all([import('./assets.js'), import('./show.js')]);
    const get = async (url, kind) => {
      const answer = await fetch(url, { signal });
      if (!answer.ok) throw new Error(`오프닝 파일을 받지 못했습니다: ${answer.status} ${url}`);
      return answer[kind]();
    };
    // 그림은 요소로 받아 오프닝이 들고 있는다. 놓으면 브라우저가 버리고, 오프닝을 시작할 때 다시 받는다.
    const seen = Promise.all(pictures.map(url => new Promise((done, failed) => {
      const image = new Image();
      image.onload = () => done(image);
      image.onerror = () => failed(new Error('오프닝 그림을 받지 못했습니다: ' + url));
      image.src = url;
    })));
    const names = Object.keys(voices);
    const [song, spoken, loaded] = await Promise.all([get(music, 'blob'), Promise.all(names.map(name => get(voices[name], 'arrayBuffer'))), seen]);
    signal?.throwIfAborted();
    if (disposed) return;
    images = loaded;
    show = openingShow({ pictures: loaded, files: { music: song, voices: Object.fromEntries(names.map((name, i) => [name, spoken[i]])) }, onSkip: () => { hurried = true; } });
  }
  /** 작전 화면을 연 뒤 장면 전환에 앞서 그림을 하나씩 비동기로 풀어 둔다. 첫 로딩의 메모리 봉우리는 높이지 않는다. */
  function predecode() {
    if (decoding || !images?.length) return;
    decoding = (async () => {
      for (const image of images) {
        if (disposed) return;
        if (typeof image.decode === 'function') await image.decode().catch(() => {});
      }
    })();
  }
  return {
    /** 첫 로딩에서 부른다. 실패하면 다음에 다시 받는다. */
    receive(signal) {
      if (disposed) return;
      return getting ??= receive(signal).catch(error => { getting = undefined; if (!signal?.aborted) console.error(error); });
    },
    /** 오프닝 파일과 화면이 준비돼 출격 단추를 누른 그 자리에서 덮을 수 있는지. */
    get ready() { return Boolean(show); },
    /** 작전 화면을 여는 손짓에서 부른다. */
    wake() { show?.wake(); predecode(); },
    begin() { hurried = false; show?.begin(); },
    get on() { return Boolean(show?.on); },
    /** 오프닝이 덮은 동안 전투를 짓는 쪽에 건네는 로딩 막. `calm` 이면 장면이 끊기지 않게 한 장에 조금씩 짓고, 건너뛰기를 누르면 즉시 푼다. */
    cover: () => ({ get calm() { return !hurried; }, count() {}, close() {} }),
    /** 모드가 바뀌는 `fade`(mapped/mode-fade.js) 대신, 오프닝이 덮은 투입은 검게 덮었다가 시작 지점에서 밝힌다. */
    instead: fade => (snapshot, night, sounds, commit, ...rest) => show?.on ? show.leave(sounds, commit) : fade(snapshot, night, sounds, commit, ...rest),
    /** 뒤로 가기. */
    quit() { show?.quit(); },
    /** 투입하지 못했다. 덮고 있지 않으면 아무 일도 하지 않는다. */
    drop() { hurried = false; show?.drop(); },
    /** 문서를 떠날 때 오프닝 화면과 Blob URL을 거둔다. */
    dispose() {
      disposed = true;
      hurried = false;
      show?.dispose();
      show = getting = images = decoding = undefined;
    },
  };
}
