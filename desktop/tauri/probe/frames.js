// 여는 시간, 1분 주행, 시선 돌리기, 그림 두 장.
__probe.run(async probe => {
  const { tell, wait } = probe;
  await probe.enter();
  await wait(9000);
  probe.frames = []; probe.mark = '주행';
  await tell('minute-start', { clock: __battle.field.clock });
  await wait(60000);
  await tell('minute-end', { clock: __battle.field.clock });
  probe.mark = '시선';
  const turned = await probe.swing(9);
  probe.mark = '멀리';
  const far = await probe.swing(9, -innerHeight * .24);
  probe.mark = '';
  await tell('frames', { rows: ['주행', '시선', '멀리'].map(probe.summary), turned, far, facts: probe.facts(), battle: { clock: __battle.field.clock, waves: __battle.field.waves.number, errors: __battle.field.stats.errors } });
});
