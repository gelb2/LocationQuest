// 앱 샌드박스는 외부 대본이나 시험 폴더에 접근하지 않는다. 이 대본과 공통 대본은 검증판에만 넣는다.
// 측정판에는 검사 손잡이가 없다. 전투는 화면에 적힌 것과 앱이 저장한 기록으로 확인한다.
__probe.run(async probe => {
  const look = selector => document.querySelector(selector);
  const stored = async name => {
    const response = await fetch('/__desktop/progress/' + name);
    if (response.status === 204) return null;
    if (response.status !== 200) throw new Error(name + ' 기록 응답 ' + response.status);
    return response.json();
  };
  /** 전투 화면의 목적지 줄. 전차가 가면 남은 거리나 지금 있는 곳이 바뀐다. */
  const place = () => {
    const row = look('#battle-destination');
    if (!row || row.hidden) return '';
    const text = name => row.querySelector('.battle-' + name).textContent;
    return [text('here'), row.querySelector('.battle-scan').hidden ? '' : '스캔', text('goal'), text('range')].join('|');
  };
  try {
    const chosen = await probe.enter();
    const canvas = probe.canvas(), from = (await stored('story'))?.driven ?? 0;
    const first = await probe.until('목적지 표시', place, 45);
    const began = performance.now(), before = probe.draws;
    let moved;
    await probe.until('샌드박스에서 전투 8초', () => {
      const now = performance.now();
      if (place() !== first) moved ??= now;
      // 저장한 주행 거리는 처음 움직인 뒤 얼마를 더 가야 늘어난다.
      return moved && now - moved > 3000 && now - began > 8000;
    }, 60);
    await probe.ask('frame');
    const draws = probe.draws - before;
    await probe.tell('sandbox', { first, place: place(), draws, errors: probe.errors, size: [canvas.width, canvas.height] });
    if (!draws || probe.errors.length || probe.lost || canvas.getContext('webgl2').isContextLost()) throw new Error('샌드박스 전투를 그리지 못했습니다.');
    // 그린 직후의 버퍼에서 읽는다. 임시 서명에 사용자 폴더 쓰기 권한을 주지 않는다.
    const png = await new Promise(done => {
      probe.drawn = () => { probe.drawn = undefined; done(canvas.toDataURL('image/png').split(',')[1]); };
    });
    if (!png?.length) throw new Error('샌드박스 그림이 비었습니다.');
    // 멈추면 게임이 그 자리에서 기록을 앱에 다 적는다.
    (await probe.until('일시정지', () => look('#battle-pause:enabled'), 10)).click();
    await probe.until('멈춤', () => look('#battle-command[data-paused]:not([hidden])'), 10);
    const [plan, argos, story] = [await stored('operation'), await stored('argos'), await stored('story')];
    await probe.tell('saved', { version: plan?.version, plan: plan?.plan, chosen, argos: Boolean(argos), from, driven: story?.driven });
    if (!plan?.plan || plan.plan !== chosen || !argos || !(story?.driven > from)) throw new Error('샌드박스에서 전투 기록을 저장하지 못했습니다.');
    for (let offset = 0; offset < png.length; offset += 49152) await probe.tell('pixels', { offset, data: png.slice(offset, offset + 49152) });
    await probe.tell('picture', { length: png.length });
  } finally {
    await probe.ask('finish');
  }
});
