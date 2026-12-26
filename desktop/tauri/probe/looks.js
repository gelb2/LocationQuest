// 그림, 저장, 소리, 창을 내렸다 올린 뒤.
__probe.run(async probe => {
  const { tell, wait } = probe;
  await tell('facts', probe.facts());
  await probe.enter();
  await probe.until('전투 3초', () => __battle.field.clock >= 3);
  __battle.rate = -1; // 0 은 1 로 읽힌다. 음수면 전투가 서고 그림만 그린다.
  await wait(1500);
  await probe.picture('start');
  await probe.ask('snapshot/start');
  await wait(1500);
  __battle.rate = 1;
  await wait(3000);
  const seen = () => ({ frame: __battle.renderer.info.render.frame, clock: __battle.field.clock, hidden: document.hidden, lost: __battle.renderer.getContext().isContextLost() });
  const before = seen();
  await probe.ask('hide');
  await wait(8000);
  const away = seen();
  await probe.ask('show');
  await wait(4000);
  await tell('returned', { before, away, after: seen() });
  localStorage.setItem('probe', 'kept');
  const base = await new Promise((done, fail) => { const open = indexedDB.open('probe', 1); open.onupgradeneeded = () => open.result.createObjectStore('a'); open.onsuccess = () => done(open.result); open.onerror = () => fail(open.error); });
  await tell('storage', { local: localStorage.getItem('probe'), database: base.objectStoreNames.contains('a'), estimate: await navigator.storage?.estimate?.().catch(() => null) });
  base.close();
});
