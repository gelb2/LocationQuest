// 전투 시계로 10분. 게임의 배속 4로 돌려 앱을 5분 안에 닫는다.
__probe.run(async probe => {
  const { tell, wait } = probe;
  await probe.enter();
  await wait(5000);
  await tell('fight');
  __battle.rate = 4;
  await probe.until('전투 10분', () => __battle.field.clock >= 600, 200);
  __battle.rate = 1;
  await wait(8000);
  await tell('aged', { clock: __battle.field.clock, waves: __battle.field.waves.number, errors: __battle.field.stats.errors, memory: __battle.renderer.info.memory });
  await wait(6000);
});
