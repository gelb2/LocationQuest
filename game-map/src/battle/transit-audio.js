// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
export function transitAudio(library) {
  const splashAt = { at: null };
  let wet = false, loop, opening = false;
  function pause() {
    loop?.stop();
    loop = undefined;
  }
  return {
    radio(open) {
      opening = open && !library.play('RadioSquelch_open');
      if (!open) library.play('RadioSquelch_close');
    },
    step(inWater) {
      // 첫 뉴스가 파일 해독보다 먼저 시작하면 같은 방송 안에서만 재시도한다.
      if (opening && library.play('RadioSquelch_open')) opening = false;
      if (wet !== inWater) {
        wet = inWater;
        if (!wet) pause();
        library.play(wet ? 'WaterEnter' : 'WaterExit');
      }
      // 소리 장치를 새로 만들면 걸어 둔 반복음이 거둬진다.
      if (wet && (!loop || loop.ended?.())) loop = library.loop('WaterWade');
    },
    /** 호위전차가 물에 들고 나는 소리. 파일의 소리를 그 자리에서 한 번 낸다. */
    splash(inWater, at) { splashAt.at = at; library.play(inWater ? 'WaterEnter' : 'WaterExit', splashAt); },
    pause,
    stop() { pause(); opening = wet = false; },
  };
}
