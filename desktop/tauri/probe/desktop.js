// 첫 화면, 창 크기, 진행 기록과 곡 목록. 검사 폴더의 파일만 읽는다. 같은 기록을 새로 연 앱에서도 확인한다.
__probe.run(async probe => {
  const { until, tell, wait, ask } = probe, find = selector => document.querySelector(selector);
  const shown = selector => {
    const key = find(selector);
    return key?.getClientRects().length && !key.disabled && key;
  };
  const press = async selector => {
    const target = await until(selector, () => shown(selector), 18);
    await wait(420);
    target.click();
    return target;
  };
  async function stored(key) {
    const response = await fetch('/__desktop/progress/' + key);
    if (response.status === 204) return;
    if (!response.ok) throw new Error(key + ' 기록을 읽지 못했습니다.');
    return response.json();
  }
  const drawer = '#boot:not([hidden]):not([data-loading])', go = drawer + ' [data-entry=battle]';
  await until('첫 화면', () => shown(go), 120);
  const loaded = probe.loading();
  await tell('ready', loaded);
  const turn = shown(drawer + ' .boot-turn');
  if (!shown(drawer + ' [data-entry=explore]') || !turn || turn.dataset.city !== 'seoul' ||
    !find('#boot .boot-reel [data-name=seoul]') || !find('#boot .boot-reel [data-name=gwangju]') ||
    !/광주|gwangju/i.test(find('#boot .boot-description')?.textContent ?? '')) throw new Error('도시 선택과 설명을 확인하세요.');
  const prior = await stored('armory'), progress = await stored('argos'), plan = await stored('operation');
  await tell('prior', { mode: prior?.roe.main, visits: progress?.visits, count: progress?.count, plan: plan?.plan });
  const size = () => [innerWidth, innerHeight];
  async function frame(name, key) {
    if (key) {
      const before = size().join(',');
      window.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: key === 'Enter', bubbles: true, cancelable: true }));
      await until('전체 화면 전환', () => before !== size().join(','), 12);
      await wait(1200);
    }
    await ask('frame');
    await tell('desktop', { name, size: size(), scale: devicePixelRatio });
    await ask('snapshot/' + name);
    return size().join(',');
  }
  const own = await frame('start');
  await frame('switch', 'F11');
  if (await frame('original', 'Enter') !== own) throw new Error('원래 창 크기로 돌아오지 않았습니다.');

  turn.click();
  if (turn.dataset.city !== 'gwangju') throw new Error('도시 선택이 경기도 광주시로 바뀌지 않았습니다.');
  turn.click();
  if (turn.dataset.city !== 'seoul') throw new Error('도시 선택이 서울로 돌아오지 않았습니다.');
  await press(go);
  const operation = '.argos-operation[open] ';
  const tab = await until('작전 경로', () => shown(operation + '[data-armory-tab]'), 18);
  // 실제 탭을 만질 때처럼 자동 출발 초읽기를 멈추고 이전 기록이 작전 지도에 보이는지 확인한다.
  tab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
  const resume = Boolean(shown(operation + '[data-resume]'));
  await tell('route', { resume });
  if (Boolean(plan) !== resume) throw new Error('마지막 경로와 이어서 단추가 다릅니다.');
  await press(operation + '[data-armory-tab]');
  await press('.armory[open] .armory-fixed button');
  const setting = () => find('.armory[open] [data-roe][aria-pressed=true]')?.dataset.roe;
  const previous = setting();
  if (!previous || prior && previous !== prior.roe.main) throw new Error('저장한 설정과 무장고가 다릅니다.');
  if (!prior) {
    await press('.armory[open] [data-roe][aria-pressed=false]');
    await until('설정 변경', () => setting() && setting() !== previous, 5);
  }
  const saved = await stored('armory');
  await tell('armory', { previous, chosen: setting(), saved: saved?.roe.main, revision: saved?.revision });
  if (saved?.roe.main !== setting()) throw new Error('설정을 파일에 쓰지 못했습니다.');
  await ask('snapshot/armory');
  await press('.armory[open] [data-route]');
  await press(operation + '[data-go]');
  await until('전투', () => document.body.hasAttribute('data-battle') && window.__battle?.field.ready && find('#overlay')?.hidden, 70);
  const from = __battle.field.clock;
  await tell('battle', { from });
  await until('전투 8초', () => __battle.field.clock >= from + 8, 30);
  if (find('.music-player').hidden) await press('.music-key');
  if (!shown('.music-add-file')) await press('.music-player [data-do=list]');
  await until('곡 목록', () => shown('.music-add-file'), 8);
  const list = [...document.querySelectorAll('.music-list > li:not(.music-add)')];
  const external = find('.music-list a, .music-add-video, .music-address, .music-player iframe, .music-list [data-video]');
  await tell('player', { rows: list.length, tracks: list.map(row => row.querySelector('button')?.textContent), external: Boolean(external), file: Boolean(find('.music-file[type=file]')) });
  if (!list.length || external || !find('.music-file[type=file]')) throw new Error('곡 목록이나 파일 추가가 다릅니다.');
  await ask('snapshot/music');
  await press('.music-key');
  await press('#battle-pause');
  await until('멈춤', () => find('#battle-command[data-paused]'), 10);
  const { records, clock, stats } = __battle.field;
  const names = { argos: 'lq-battle-argos', story: 'lq:argos', journal: 'lq:argos-journal', operation: 'lq:argos-operation', gauge: 'lq:breach' };
  const files = {}, mismatch = [];
  for (const [key, label] of Object.entries(names)) {
    const value = await stored(key), expected = records.getItem(label);
    files[key] = Boolean(value);
    if (JSON.stringify(value ?? null) !== JSON.stringify(JSON.parse(expected))) mismatch.push(key);
  }
  await tell('checkpoint', { clock, errors: stats.errors, pending: records.pending, files, mismatch });
  await ask('snapshot/saved');
  if (!files.argos || !files.operation || mismatch.length || stats.errors.length || records.pending) throw new Error('전투 기록이 다릅니다.');
});
