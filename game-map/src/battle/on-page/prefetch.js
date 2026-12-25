// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
/** 전투가 쓰는 모듈의 목록을 읽어 브라우저가 한가할 때 미리 받게 한다. */
export function battlePrefetch(allowed) {
  let done = false;
  return {
    /** 첫 화면이 이미 모두 받았다. */
    done() { done = true; },
    run() {
      if (done || !allowed || navigator.connection?.saveData) return;
      done = true;
      (window.requestIdleCallback ?? setTimeout)(async () => {
        try {
          const answer = await fetch(import.meta.env.BASE_URL + 'battle-prefetch.json');
          if (!answer.ok) return;
          for (const path of await answer.json()) {
            const link = document.createElement('link');
            link.rel = 'modulepreload'; link.href = import.meta.env.BASE_URL + path;
            document.head.append(link);
          }
        } catch { done = false; }
      });
    },
  };
}
