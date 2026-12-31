// 정본: [탐색과 전투 전환](../../../../design/UI-CANON.md#화면-배치)
export function mountModeFade() {
  const veil = document.createElement('div');
  veil.id = 'mode-fade';
  veil.setAttribute('aria-hidden', 'true');
  // 바꾸는 동안에만 화면을 덮는다.
  veil.hidden = true;
  document.body.append(veil);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.4,0,.2,1)';
  const round = () => new Promise(requestAnimationFrame);
  /** 새 화면을 여는 일을 단계마다 한 장씩 나눠 한다. 한 장에 몰면 0.1초 넘게 멈춘다. */
  async function run(commit) {
    const steps = commit();
    while (steps?.next && !steps.next().done) await round();
  }
  return async (...given) => {
    veil.hidden = false;
    try { return await change(...given); } finally { veil.hidden = true; }
  };
  /** `ready` 는 메뉴 뒤에 세워 둔 지도로 바로 들어가는 전환이다. 준비할 것이 없으니 밝아지고 걷히는 시간을 줄인다. */
  async function change(snapshot, night, sound, commit, landing = false, ready = false) {
    if (reduced.matches) {
      const image = snapshot();
      const previous = image instanceof HTMLImageElement ? image.cloneNode() : document.createElement('canvas');
      if (image instanceof HTMLCanvasElement) {
        previous.width = image.width; previous.height = image.height;
        previous.getContext('2d').drawImage(image, 0, 0);
      }
      previous.className = 'mode-previous';
      if (image) veil.append(previous);
      veil.style.opacity = image ? '1' : '0';
      try {
        sound(.3);
        await run(commit);
        await round();
        await veil.animate([{ opacity: image ? 1 : 0 }, { opacity: 0 }], { duration: 300, easing: ease }).finished;
      } finally {
        previous.remove();
        veil.style.opacity = '0';
      }
      return;
    }
    const opacity = night ? .85 : 1, [rise, fall] = ready ? [200, 400] : [350, 700];
    performance.mark('모드 전환 밝아짐');
    sound((rise + fall) / 1000);
    const up = veil.animate([{ opacity: 0 }, { opacity }], { duration: rise, easing: landing ? 'ease-in' : ease, fill: 'forwards' });
    let down;
    try {
      await up.finished;
      performance.mark('모드 전환 가장 밝음');
      await run(commit);
      // 새 화면의 첫 그림을 그린 다음에 걷는다. 한 번은 그리고, 한 번은 그 그림이 나온 것을 기다린다.
      await round();
      await round();
      down = veil.animate([{ opacity }, { opacity: 0 }], { duration: fall, easing: landing ? 'ease-out' : ease, fill: 'forwards' });
      performance.mark('모드 전환 걷힘');
      up.cancel();
      await down.finished;
    } finally {
      up.cancel();
      down?.cancel();
    }
  }
}
