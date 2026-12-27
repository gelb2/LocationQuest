// 첫 화면과 전투가 각각 창 안쪽을 다 채우는지 본다.
__probe.run(async probe => {
  const rect = element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height];
  };
  const home = rect(await probe.until('첫 화면', () => document.querySelector('#boot:not([hidden]):not([data-loading])'), 120));
  await probe.ask('snapshot/home');
  await probe.enter();
  await probe.wait(1000);
  await probe.ask('frame');
  await probe.tell('viewport', { inside: [innerWidth, innerHeight], home, canvas: rect(__battle.renderer.domElement), scale: devicePixelRatio });
  await probe.ask('snapshot/viewport');
});
