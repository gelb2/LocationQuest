// 여는 시간, 1분 주행, 시선 돌리기, 그림 두 장. 게임의 FPS 표시를 켠 채로만 잰다.
localStorage.setItem('lq-battle-fps', '1');
__probe.run(async probe => {
  const { tell, wait } = probe, metered = when => { if (document.querySelector('#battle-meter')?.hidden !== false) throw new Error('FPS 표시가 꺼져 있음: ' + when); };
  const yaw = () => { const { elements } = __battle.camera.matrixWorld; return Math.atan2(elements[8], elements[10]); };
  await probe.enter();
  await wait(9000);
  metered('재기 전');
  probe.frames = []; probe.mark = '주행';
  await tell('minute-start', { clock: __battle.field.clock });
  await wait(60000);
  await tell('minute-end', { clock: __battle.field.clock });
  probe.mark = '시선';
  const turned = await probe.swing(9, 0, yaw);
  probe.mark = '멀리';
  const far = await probe.swing(9, -innerHeight * .24, yaw);
  probe.mark = '';
  metered('재는 동안');
  await tell('frames', { rows: ['주행', '시선', '멀리'].map(probe.summary), turned, far, facts: probe.facts(), battle: { clock: __battle.field.clock, waves: __battle.field.waves.number, errors: __battle.field.stats.errors } });
});
