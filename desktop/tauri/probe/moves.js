// 치트 전투에서 다섯 곳을 돌고 회차를 바꾼 다음, 결산 판의 재출격으로 을지로3가에 돌아온다.
__probe.run(async probe => {
  const { tell, until, wait } = probe, key = 'probe-moves';
  const active = () => window.__lqCheat?.state().clock > 1 && document.querySelector('#overlay')?.hidden && window.__lqCheat;
  const cheat = await until('치트 창구', active, 120);
  // wall.js가 저장 이름을 나눈 뒤에 읽는다. 문서를 열자마자 읽으면 다시 연 것을 알아보지 못한다.
  const again = sessionStorage.getItem(key);
  await tell(again ? 'reloaded' : 'battle', { clock: cheat.state().clock, saved: again });
  const { places, weapons } = cheat.catalog();
  const secondary = weapons.filter(id => id !== 'main' && id !== 'pod');
  const checkArsenal = () => {
    const { owned, cheats, scrap } = cheat.state();
    if (!cheats.arsenal || !cheats.scrap || scrap < 1e7 || !secondary.length || secondary.some(id => owned[id] !== 5)) {
      throw new Error('부포나 잔해가 모두 열리지 않았습니다.');
    }
  };
  async function fight(name, expected = {}) {
    const game = await until(name + ' 투입', active, 40), from = game.state().clock, draws = probe.draws;
    await until(name + ' 전투', () => game.state().clock > from + 8, 40);
    const { clock, position, wave, alive, errors, loadout } = game.state();
    await tell('moved', { name, position, wave, alive, loadout, errors, from, clock, drawn: probe.draws - draws });
    if (errors.length || probe.draws === draws) throw new Error(name + ' 전투 오류 ' + errors.join(', '));
    for (const [slot, id] of Object.entries(expected)) if (loadout[slot] !== id) throw new Error(name + ' 장착 실패 ' + slot);
    return position;
  }
  if (again) {
    sessionStorage.removeItem(key);
    const run = JSON.parse(localStorage.getItem('lq-battle-argos') ?? 'null');
    await tell('round', { count: run?.count, scrap: cheat.state().scrap, cheats: cheat.state().cheats });
    if (run?.count !== 2) throw new Error('다시 연 뒤 완료 회차가 다릅니다.');
    checkArsenal();
    await fight('회차 변경');
    await probe.ask('snapshot/round');

    // 다시 열기와 실제 메뉴에서 재출격하기를 나눠 본다. 연속 누름 방지 시간(350ms)을 지킨다.
    const press = async (name, selector) => {
      const button = await until(name, () => {
        const target = document.querySelector(selector);
        return target?.getClientRects().length && !target.disabled && target;
      }, 12);
      await wait(400);
      button.click();
    };
    await press('멈춤', '#battle-pause');
    await press('재출격', '#battle-command[data-paused] [data-exit=resortie]');
    await until('결산 판', () => document.querySelector('#battle-debrief[open]'), 10);
    await probe.ask('snapshot/debrief');
    let operation;
    addEventListener('lq:argos-resortie', event => { operation = event.detail.operation; }, { once: true });
    await press('결산 판의 재출격', '#battle-debrief[open] .debrief-go');
    await until('을지로3가 재출격', () => operation && document.body.hasAttribute('data-battle') &&
      !document.querySelector('#battle-debrief[open], #battle-command[data-paused]') && active(), 60);
    const { resortie, origin, plan } = operation;
    await tell('resortie', { resortie, origin, plan });
    if (!resortie || origin.id !== 'euljiro_3ga') throw new Error('재출격 출발지가 다릅니다.');
    await fight('재출격');
    await probe.ask('snapshot/resortie');
    return;
  }

  const cheats = { arsenal: true, scrap: true, gauge: true, harmless: true };
  await cheat.start({ cheats });
  await until('잔해 지급', () => cheat.state().scrap >= 1e7, 5);
  checkArsenal();
  const slots = Object.keys(cheat.state().loadout), picked = Array.from({ length: 5 }, (_, i) => places[Math.floor(i * places.length / 5)]);
  await tell('unlocked', { owned: cheat.state().owned, weapons, places: places.length, slots });
  if (slots.length !== 5 || new Set(picked).size !== 5) throw new Error('부포 자리나 이동할 곳이 부족합니다.');
  const used = new Set(), visited = new Set();
  for (const [i, place] of picked.entries()) {
    const loadout = Object.fromEntries(slots.map((slot, k) => [slot, secondary[(i * slots.length + k) % secondary.length]]));
    await cheat.start({ place, hour: [13, 19, 23, 6, 13][i], cheats, loadout });
    const position = await fight(place, loadout);
    for (const id of Object.values(loadout)) used.add(id);
    visited.add(position.join(','));
    await probe.ask('snapshot/moves-' + i);
  }
  if (used.size !== secondary.length || visited.size !== 5) throw new Error('장착하지 않은 부포나 이동하지 않은 곳이 있습니다.');
  if (probe.errors.length || probe.lost) throw new Error('회차 변경 전 화면 오류 ' + JSON.stringify({ errors: probe.errors, lost: probe.lost }));
  sessionStorage.setItem(key, String(cheat.state().clock));
  await cheat.start({ round: 2, cheats: { arsenal: true, scrap: true } });
  await wait(10000);
  throw new Error('회차를 바꾼 뒤 화면을 다시 열지 못했습니다.');
});
