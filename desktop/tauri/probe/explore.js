// 첫 화면에서 탐색으로 들어가 동네 단추로 다섯 곳을 옮긴다. verification/check-explore-move.mjs 의 조건과 같다.
__probe.run(async probe => {
  const { tell, until, wait } = probe, places = [['places', '홍대'], ['places', '남산'], ['places', '잠실'], ['places', '강남역·신논현'], ['districts', '노원구']], bad = [];
  (await until('탐색 단추', () => {
    if (document.querySelector('#boot[data-error]')) throw new Error('첫 화면이 열리지 않았습니다.');
    return document.querySelector('#boot:not([data-loading]) [data-entry=explore]');
  }, 120)).click();
  await until('탐색 화면', () => !document.body.hasAttribute('data-boot') && window.__view && window.__scene && document.querySelector('#overlay')?.hidden, 60);
  await tell('explore');
  await wait(2000);
  const look = () => {
    const view = window.__view(), [x, , z] = view.target;
    let hidden = 0, boxes = 0;
    window.__scene.traverse(object => {
      const { held } = object.userData;
      if (held?.size && !(held.size === 1 && held.has('far'))) hidden++;
      if (object.name !== 'Far buildings' || !object.visible) return;
      const at = object.geometry.attributes.farBox.array;
      for (let i = 0; i < object.geometry.instanceCount; i++) if (Math.hypot(at[i * 4] - x, at[i * 4 + 1] - z) < 700) boxes++;
    });
    return { name: document.querySelector('.place-name').textContent, target: [Math.round(x), Math.round(z)], tiles: view.tiles, built: view.built, hidden, boxes };
  };
  const shown = target => Boolean(target?.getClientRects().length);
  let last = look().target, closed = 0;
  for (const [i, [view, title]] of places.entries()) {
    for (let tap = 0; tap < 4 && !shown(document.querySelector('.region-views')); tap++) { document.querySelector('.place-name').click(); await wait(500); }
    document.querySelector(`.region-views [data-view=${view}]`).click();
    const find = () => [...document.querySelectorAll('.region-list [role=option]')].find(row => row.textContent.includes(title));
    await wait(300);
    if (!shown(find())) { document.querySelector('.region-list .pick-now')?.click(); await wait(300); }
    const row = await until(title + ' 줄', () => shown(find()) && find(), 10);
    row.scrollIntoView({ block: 'nearest' });
    row.click();
    const from = Date.now(), close = document.querySelector('.place-close');
    if (shown(close)) {
      const panel = close.closest('.trail-panel');
      panel.scrollTop = panel.scrollHeight;
      const box = close.getBoundingClientRect(), frame = panel.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      const inside = box.top >= frame.top && box.bottom <= frame.bottom && close.contains(hit);
      await tell('close', { title, scrolled: Math.round(panel.scrollTop), inside });
      if (!inside) throw new Error(title + ' 목록에서 닫기 단추를 누르지 못합니다.');
      close.click();
      closed++;
    }
    const clear = () => document.querySelector('#overlay')?.hidden;
    let seen, ready, bare = [];
    do {
      await wait(500);
      seen = look();
      // 조각을 다 지은 뒤에도 GPU에 올리는 동안 로딩 판이 남는다. 걷힌 장면에서만 지면을 판정한다.
      ready = clear() && Math.hypot(seen.target[0] - last[0], seen.target[1] - last[1]) > 700 && seen.name === title && seen.built > 0 && seen.built === seen.tiles && !seen.hidden && !seen.boxes;
      if (ready) {
        bare = probe.bareGround();
        ready = !bare.length;
      }
    } while (!ready && Date.now() - from < 20000);
    last = seen.target;
    const moveSeconds = (Date.now() - from) / 1000;
    await wait(300);
    const covered = !clear();
    ready = ready && !covered && moveSeconds <= 20;
    await tell('place', { title, ready, moveSeconds, covered, bare, ...seen });
    await probe.ask('snapshot/explore-' + i);
    if (!ready) bad.push(title);
  }
  if (!closed) throw new Error('닫기 단추를 확인하지 못했습니다.');
  if (bad.length) throw new Error('다 서지 않은 동네 ' + bad.join(', '));
});
