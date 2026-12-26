// 전투에서 자리를 옮기고, 모든 부포를 끼우고, 다음 회차로 다시 출격한다. 화면이 다시 열리면 이어서 돈다.
__probe.run(async probe => {
  const { tell, until, wait } = probe, key = 'probe-moves', again = sessionStorage.getItem(key);
  const cheat = await until('치트 창구', () => window.__lqCheat?.state().clock > 1 && document.querySelector('#overlay').hidden && window.__lqCheat, 120);
  await tell(again ? 'resortie' : 'battle', { clock: cheat.state().clock, saved: again });
  const { places, weapons } = cheat.catalog();
  const fight = async name => {
    const from = cheat.state().clock, draws = probe.draws;
    await until(name + ' 전투', () => cheat.state().clock > from + 8, 40);
    const { position, wave, alive, errors, loadout } = cheat.state();
    await tell('moved', { name, position, wave, alive, loadout, errors, drawn: probe.draws - draws });
    if (errors.length || probe.draws === draws) throw new Error(name + '에서 전투가 서지 않음 ' + errors[0]);
  };
  if (again) {
    await fight('다시 출격');
    const run = JSON.parse(__battle?.records?.getItem?.('lq-battle-argos') ?? localStorage.getItem('lq-battle-argos') ?? 'null');
    await tell('round', { count: run?.count });
    if (cheat.state().scrap < 1e6) throw new Error('다시 연 뒤 치트 조건이 이어지지 않음');
    return;
  }
  await cheat.start({ cheats: { arsenal: true, scrap: true, gauge: true, harmless: true } });
  const slots = Object.keys(cheat.state().loadout), secondary = Object.keys(cheat.state().owned), picked = Array.from({ length: Math.min(5, places.length) }, (_, i) => places[Math.floor(i * places.length / Math.min(5, places.length))]);
  await tell('unlocked', { owned: cheat.state().owned, weapons: weapons.length, places: places.length, slots });
  for (const [i, place] of picked.entries()) {
    await cheat.start({ place, hour: [13, 19, 23, 6, 13][i], cheats: { arsenal: true, scrap: true, gauge: true, harmless: true }, loadout: Object.fromEntries(slots.map((slot, k) => [slot, secondary[(i * slots.length + k) % secondary.length]])) });
    await fight(place);
    await probe.ask('snapshot/moves-' + i);
  }
  sessionStorage.setItem(key, String(cheat.state().clock));
  await cheat.start({ round: 2, cheats: { arsenal: true, scrap: true } });
  await new Promise(() => {}); // 화면이 다시 열린다
});
