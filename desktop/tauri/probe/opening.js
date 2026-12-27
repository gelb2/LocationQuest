// 여는 시간만 본다.
__probe.run(async probe => {
  await probe.tell('speed', { speed: +probe.speed().toFixed(3) });
  await probe.ask('frame');
  await probe.enter();
  await probe.ask('frame');
  await probe.tell('inside', { inside: [innerWidth, innerHeight] });
  await probe.wait(1000);
});
