// 치트판의 모두 돌리기. 무기와 돌파 기술을 모두 열어 하나씩 쏘고, 가장 무거운 전투까지 돌린다.
__probe.run(async probe => {
  const { tell, until, wait } = probe, cheat = await until('치트 창구', () => window.__lqCheat?.state().clock > 1 && document.querySelector('#overlay').hidden && window.__lqCheat, 120);
  await tell('battle', { catalog: cheat.catalog() });
  await wait(1500);
  const idle = cheat.state();
  if (Object.values(idle.cheats).some(Boolean) || Object.values(idle.helped).some(Boolean)) throw new Error('치트를 끈 동안 치트가 움직임 ' + JSON.stringify(idle.helped));
  cheat.options.breakdown = false;
  let told = 0;
  const follow = setInterval(() => { for (const { rows } = cheat.report ?? { rows: [] }; told < rows.length; told++) { const { id, name, verdict, steps, errors, note, frame } = rows[told]; void tell('item', { id, name, verdict, steps, errors, note, frame }); } }, 500);
  const result = await cheat.run();
  await wait(1000); clearInterval(follow);
  await tell('arsenal', { complete: result.complete, stopped: result.stopped, passed: result.passed, count: result.count, base: result.base?.frame, errors: cheat.state().errors });
  await probe.ask('snapshot/arsenal');
  if (!result.complete || result.stopped) throw new Error('모두 돌리기가 끝나지 않음');
});
