// 게임의 모두 돌리기를 그대로 쓴다. 한 항목이라도 빠지거나 소리를 재지 못하면 실패한다.
__probe.run(async probe => {
  const { tell, until, wait } = probe;
  const cheat = await until('치트 창구', () => window.__lqCheat?.state().clock > 1 && document.querySelector('#overlay')?.hidden && window.__lqCheat, 120);
  const catalog = cheat.catalog();
  await tell('battle', { catalog });
  await wait(1500);
  const idle = cheat.state();
  if (Object.values(idle.cheats).some(Boolean) || Object.values(idle.helped).some(Boolean)) throw new Error('치트를 끈 동안 치트가 움직임 ' + JSON.stringify(idle.helped));
  await probe.ask('snapshot/battle');
  let told = 0, sent = Promise.resolve();
  const drain = () => {
    const rows = cheat.report?.rows ?? [];
    for (; told < rows.length; told++) {
      const row = rows[told];
      sent = sent.then(() => tell('item', row));
    }
  };
  const follow = setInterval(drain, 500);
  let result;
  try { result = await cheat.run({ breakdown: false }); }
  finally { clearInterval(follow); drain(); await sent; }
  const { complete, stopped, passed, count, missing, unheard, audio, rows } = result, { errors } = cheat.state();
  await tell('arsenal', { complete, stopped, passed, count, missing, unheard, audio, base: result.base?.frame, errors });
  if (document.querySelector('.cheat-body').hidden) document.querySelector('.cheat-open').click();
  await wait(400);
  await probe.ask('snapshot/arsenal');
  const expected = [...catalog.weapons, ...catalog.strikes, 'heaviest'];
  if (!complete || stopped || !passed || errors.length || missing.length || unheard || rows.length !== expected.length ||
    !expected.every(id => rows.some(row => row.id === id && row.verdict === '통과' && row.calls?.most > 0))) {
    throw new Error('모두 돌리기 실패 ' + JSON.stringify({ stopped, count, missing, unheard, errors }));
  }
});
