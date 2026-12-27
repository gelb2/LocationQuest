// 서울시청 첫 화면 → 전투 → 멈춤 → 메인화면으로 나가기 → 재투입. 소리는 공통 대본에서 끈다.
__probe.run(async probe => {
  const { wait, until, tell } = probe;
  const menu = () => document.querySelector('#boot:not([hidden]):not([data-loading]) [data-entry=battle]');
  const map = () => document.querySelector('#scene canvas');
  const marks = name => performance.getEntriesByName(name, 'mark');
  const board = () => document.querySelector('#boot');
  const shown = selector => {
    const key = document.querySelector(selector);
    return key?.getClientRects().length && !key.disabled && key;
  };
  const press = async selector => {
    const key = await until(selector, () => shown(selector), 15);
    await wait(410);
    key.click();
  };
  const files = [], fetch = window.fetch;
  window.fetch = function (target, ...args) {
    const path = new URL(target?.url ?? target, location.href).pathname;
    if (!path.startsWith('/__probe') && !path.startsWith('/__desktop/') && !path.startsWith('/api/')) files.push(path);
    return fetch.call(this, target, ...args);
  };
  await until('첫 화면', menu, 120);
  const first = map(), prepared = probe.loading(), before = probe.draws;
  if (!first || !board().hasAttribute('data-live')) throw new Error('첫 화면에 지도가 없습니다.');
  const ids = marks('서울 진입 준비 완료').at(-1)?.detail?.tiles, firstFiles = files.length;
  if (!ids?.length) throw new Error('첫 화면의 검사 정보가 없습니다.');
  await tell('home', { ...prepared, inside: [innerWidth, innerHeight], tiles: ids });
  await probe.ask('snapshot/city');
  await wait(3000);
  if (probe.draws === before) throw new Error('첫 화면이 멈췄습니다.');
  // measure=1은 음악 재생기를 열지 않는다. 비행 구도와 실제 전투 복귀는 각기 다른 창에서 확인한다.
  if (new URL(location.href).searchParams.get('measure') === '1') {
    // 여섯 구도를 저마다 가운데에서 본다(구도마다 40초). 같은 지도의 본래 검사 함수로 카메라만 고정한다.
    try {
      for (const second of [20, 60, 100, 140, 180, 220]) {
        const prior = probe.draws;
        __flightPose(second);
        await until('첫 화면 ' + second + '초', () => probe.draws > prior, 8);
        await wait(450);
        const { tiles, built, made } = __view(), missing = ids.filter(id => made[id]?.state !== 'built');
        await tell('pose', { second, tiles, built, missing, extraLinks: probe.links - prepared.links, extraFiles: files.length - firstFiles });
        await probe.ask('snapshot/view-' + second);
        if (missing.length) throw new Error('서지 않은 첫 화면 조각 ' + missing.join(', '));
      }
    } finally { __flightPose(null); }
    return;
  }
  await probe.enter();
  const battle = __battle;
  await until('전투가 보임', () => battle.field.clock >= 4 && document.querySelector('#overlay').hidden, 45);
  const after = probe.loading();
  await tell('entry', { same: map() === first, extraLinks: after.links - prepared.links, fetched: files.slice(firstFiles) });
  if (map() !== first) throw new Error('투입할 때 지도를 교체했습니다.');

  const playing = () => document.querySelector('.music-player')?.dataset.playing === 'true';
  if (!playing()) {
    if (document.querySelector('.music-player').hidden) await press('.music-key');
    const firstSong = document.querySelector('.music-list > li:first-child');
    if (!firstSong || firstSong.querySelector('a')) throw new Error('기기에 들어 있는 첫 곡을 찾지 못했습니다.');
    if (!shown('.music-list > li:first-child > button')) await press('.music-player [data-do=list]');
    await press('.music-list > li:first-child > button');
    await until('기기 곡 재생', playing, 20);
  }
  const started = battle.audioInventory();
  if (!document.querySelector('.music-player').hidden) await press('.music-key');
  await probe.ask('snapshot/fight');
  await press('#battle-pause');
  await press('#battle-command[data-paused] [data-exit=home]');
  await until('결산 판', () => shown('#battle-debrief[open] .debrief-go'), 10);
  await probe.ask('snapshot/leaving');
  let left = 0;
  addEventListener('lq:home', () => left++);
  const closing = await until('메인화면으로 나가기', () => shown('#battle-debrief[open] .debrief-go'), 12);
  await wait(410);
  let covered = board().hasAttribute('data-loading');
  const curtain = new MutationObserver(changes => {
    covered ||= board().hasAttribute('data-loading') || changes.some(change => change.oldValue !== null);
  });
  curtain.observe(board(), { attributes: true, attributeFilter: ['data-loading'], attributeOldValue: true });
  const links = probe.links, count = files.length, from = performance.now();
  closing.click();
  await until('메인화면 복귀', () => menu() && !document.body.hasAttribute('data-battle'), 45);
  const shownAt = performance.now(), rest = board().hasAttribute('data-rest');
  await wait(1800);
  // 메뉴 뒤에서 세워 둔 지도가 다시 움직인다.
  await until('돌아온 지도', () => board().hasAttribute('data-live'), 15);
  const drawn = probe.draws;
  await wait(500);
  const moving = probe.draws > drawn;
  curtain.disconnect();
  const ended = battle.audioInventory(), same = map() === first;
  const state = { same, rest, left, covered, moving, elapsed: shownAt - from, extraLinks: probe.links - links, fetched: files.slice(count),
    playing: playing(), before: { peak: started.peak, played: started.played }, after: ended.active, preparations: marks('첫 화면 준비 시작').length };
  await tell('returned', state);
  await probe.ask('snapshot/returned');
  if (!same || !rest || !left || covered || !moving || state.playing || !started.played || state.after || state.preparations !== 1 ||
    state.extraLinks || state.fetched.length) throw new Error('복귀할 때 지도, 소리 또는 로딩 상태가 다릅니다.');
  await press('#boot [data-entry=battle]');
  await press('.argos-operation[open] [data-go]:enabled');
  await until('재투입', () => document.body.hasAttribute('data-battle') && window.__battle?.field.ready && document.querySelector('#overlay').hidden, 60);
  const clock = __battle.field.clock;
  await until('재투입 후 전투', () => __battle.field.clock >= clock + 5, 25);
  await tell('reentered', { same: first === map(), clock: __battle.field.clock, errors: __battle.field.stats.errors });
  await probe.ask('snapshot/back');
  if (map() !== first || __battle.field.stats.errors.length) throw new Error('메인화면에서 재투입하지 못했습니다.');
});
