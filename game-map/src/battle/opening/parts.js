// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 화면의 칸을 채우는 함수. 배경의 배율과 흔들림은 오프닝 v9의 값 그대로다.
const shots = ['pentagon', 'na-thermal', 'niagara', 'ard-frankfurt', 'ard-ramstein', 'bbc-london', 'bbc-fleet', 'bbc-fighters', 'bbc-tanks', 'seoul'];

/** `root` 는 오프닝을 담은 칸, `text` 는 고른 언어의 글(copy.js), `pictures` 는 받아 둔 배경 그림 열 장이다. `still` 은 동작 줄이기를 켠 화면이다. 배경을 멈춰 둔다. */
export function openingParts(root, text, pictures, still) {
  const $ = id => root.querySelector('#' + id);
  const backdrops = Object.fromEntries(shots.map((name, i) => {
    const el = $('bg-' + name);
    el.style.backgroundImage = `url("${pictures[i].src}")`;
    return [name, el];
  }));
  const hudTop = $('hud-top'), hudCh = $('hud-ch'), hudCoords = $('hud-coords'), panel = $('node-panel'), head = $('np-head'), rows = $('np-rows');
  const sam = $('samaritan'), samWord = $('sam-word'), samSub = $('sam-sub');
  const ticker = $('ticker-wrap'), tag = $('tk-tag'), station = $('tk-ch'), body = $('tk-body');
  const smpte = $('smpte'), markers = $('seoul-markers'), marks = [...markers.querySelectorAll('.marker')], endCard = $('end-card'), prog = $('prog');
  let activeShot = null, shotShown = false, coming = shots[0], lastProgress = '';
  const shown = new WeakMap();
  const seen = (el, on) => {
    const flag = Boolean(on);
    if (shown.get(el) === flag) return;
    shown.set(el, flag);
    el.classList.toggle('visible', flag);
  };
  marks.forEach((mark, i) => { mark.querySelector('.marker-label').textContent = text.markers[i]; });
  return {
    marks,
    progress(share) {
      const next = `scaleX(${Math.min(1, Math.max(0, share)).toFixed(4)})`;
      if (next !== lastProgress) prog.style.transform = lastProgress = next;
    },
    /** 배경은 보이는 한 장과 다음 한 장만 화면에 올린다. 열 장을 모두 올려 두면 휴대폰에서 그래픽 메모리를 그만큼 쓴다. */
    backdrop(name, local = 0, z0 = 1.03, z1 = 1.13, shake = 0) {
      if (!shotShown || name !== activeShot) {
        shotShown = true;
        activeShot = name;
        if (name) coming = shots[shots.indexOf(name) + 1];
        for (const key of shots) {
          backdrops[key].classList.toggle('active', key === name);
          backdrops[key].classList.toggle('coming', key === coming);
        }
      }
      if (!name || still) return;
      const z = z0 + (z1 - z0) * Math.min(1, Math.max(0, local));
      const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
      backdrops[name].style.transform = `scale(${z.toFixed(4)}) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    },
    samaritan(mode, word, sub = '') {
      const classes = mode ? 'visible ' + mode : '';
      if (sam.className !== classes) sam.className = classes;
      if (!mode) return;
      if (samWord.textContent !== word) samWord.textContent = word;
      if (samSub.textContent !== sub) samSub.textContent = sub;
    },
    ticker(key, tone = '') {
      if (!key) { seen(ticker, false); return; }
      tag.textContent = text.tags[key];
      tag.className = 'ticker-tag' + (tone ? ' ' + tone : '');
      station.textContent = key.toUpperCase();
      body.textContent = text.ticker[key];
      seen(ticker, true);
    },
    channel(name, where, state) {
      hudCh.textContent = name;
      hudCoords.replaceChildren(where, document.createElement('br'), state);
    },
    nodes(list, title) {
      if (title) head.textContent = title;
      rows.innerHTML = list.map(([name, state, tone]) => `<div class="np-row"><span>${name}</span><span class="${tone}">${state}</span></div>`).join('');
    },
    hud: on => seen(hudTop, on),
    panel: on => seen(panel, on),
    lost: on => seen(smpte, on),
    seoul(on) {
      const flag = Boolean(on);
      if (shown.get(markers) === flag) return;
      seen(markers, flag);
      for (const mark of marks) mark.classList.remove('locked');
    },
    end: on => seen(endCard, on),
  };
}
