// 앱 샌드박스는 외부 대본이나 시험 폴더에 접근하지 않는다. 이 대본과 공통 대본은 검증판에만 넣는다.
__probe.run(async probe => {
  try {
    await probe.enter();
    const start = __battle.field.clock, before = probe.draws, canvas = __battle.renderer.domElement;
    await probe.until('샌드박스에서 전투 8초', () => __battle.field.clock > start + 8, 45);
    await probe.ask('frame');
    const { clock, waves, stats, records } = __battle.field, draws = probe.draws - before;
    await probe.tell('sandbox', { start, clock, wave: waves.number, draws, errors: stats.errors, size: [canvas.width, canvas.height] });
    if (!draws || stats.errors.length || __battle.renderer.getContext().isContextLost()) throw new Error('샌드박스 전투를 그리지 못했습니다.');
    // 그린 직후의 버퍼에서 읽는다. 임시 서명에 사용자 폴더 쓰기 권한을 주지 않는다.
    const png = await new Promise(done => {
      probe.drawn = () => { probe.drawn = undefined; done(canvas.toDataURL('image/png').split(',')[1]); };
    });
    if (!png?.length) throw new Error('샌드박스 그림이 비었습니다.');
    const pause = await probe.until('일시정지', () => document.querySelector('#battle-pause:enabled'), 10);
    pause.click();
    await probe.until('기록 저장', () => document.querySelector('#battle-command[data-paused]') && !records.pending, 10);
    const answer = await fetch('/__desktop/progress/operation');
    const plan = answer.status === 200 && await answer.json();
    if (!plan?.plan || JSON.stringify(plan) !== JSON.stringify(JSON.parse(records.getItem('lq:argos-operation')))) {
      throw new Error('샌드박스에서 작전 기록을 저장하지 못했습니다.');
    }
    await probe.tell('saved', { version: plan.version, plan: plan.plan, pending: records.pending });
    for (let offset = 0; offset < png.length; offset += 49152) await probe.tell('pixels', { offset, data: png.slice(offset, offset + 49152) });
    await probe.tell('picture', { length: png.length });
  } finally {
    await probe.ask('finish');
  }
});
