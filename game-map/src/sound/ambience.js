// 정본: [소리와 진동](../../../design/UI-CANON.md#소리와-진동)
// Sound on the game map. It reads what the map shows from the page (open or not, time of day, region)
// and leaves the map code alone. The first tap unlocks playback.
import { deviceChanges, gameAudioContext, reviveAudio, watchAudioClock } from '../../../game-mode/src/audio/context.js';
import { exploreSound as soundOn, mixChanges, setExploreSound, soundLevel } from '../../../game-mode/src/audio/mix.js';
import { ambience, tap } from './ambience-synth.js';
import { say } from '../shared/copy/index.js';

export function mountAmbience(signal) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let context, outlet, effects, playing, timer, connecting;
  const listen = (target, type, run, capture = false) => target.addEventListener(type, run, { signal, capture });
  listen(mixChanges, 'change', () => effects?.gain.setTargetAtTime(soundLevel('sfx'), context.currentTime, .05));
  const told = detail => window.dispatchEvent(new CustomEvent('lq:cue', { detail }));

  function wake() {
    if (!soundOn() || document.body.hasAttribute('data-boot')) return;
    if (!context && !open()) return;
    reviveAudio(context);
    prepare();
  }

  function open() {
    context = gameAudioContext();
    if (!context) return false;
    // 하강 중에는 장치만 공유하고 지도 음향은 prepare에서 하강이 끝난 뒤 연결한다.
    effects = context.createGain(); effects.gain.value = soundLevel('sfx'); effects.connect(context.destination);
    return true;
  }

  // 장치를 새로 만들면 배경음을 새 장치에 다시 잇는다.
  listen(deviceChanges, 'replaced', () => {
    if (!context) return;
    playing?.scene.stop();
    clearInterval(timer);
    clearTimeout(connecting);
    playing = connecting = outlet = undefined;
    if (open()) prepare();
  });

  function prepare() {
    if (!context || document.body.hasAttribute('data-boot') || !soundOn() || document.hidden) return;
    if (outlet) { update(); return; }
    // 누른 화면을 먼저 그리고 연결한다.
    connecting ??= setTimeout(() => {
      connecting = undefined;
      outlet = context.createGain();
      outlet.gain.value = 1;
      outlet.connect(effects);
      update();
    });
  }

  /** What the map shows now: a renderer is open, the light it draws, and the region. */
  function shown() {
    return {
      open: Boolean(document.getElementById('scene')?.dataset.mode),
      time: document.getElementById('light')?.dataset.time,
      region: document.getElementById('scene')?.dataset.region,
      water: document.getElementById('scene')?.dataset.water,
      sky: document.getElementById('scene')?.dataset.sky,
    };
  }

  function update() {
    const now = shown(), wanted = !document.body.hasAttribute('data-boot') && soundOn() && outlet && !calm.matches && !document.hidden && now.open && now.time;
    const id = wanted ? [now.time, now.region, now.water, now.sky].join(' ') : '';
    if ((playing?.id ?? '') === id) return;
    playing?.scene.stop();
    clearInterval(timer);
    playing = undefined;
    if (!id) return;
    const scene = ambience(context, outlet, now);
    playing = { id, scene };
    scene.schedule(context.currentTime + 3);
    timer = setInterval(() => { watchAudioClock(); scene.schedule(context.currentTime + 3); }, 1000);
    told({ cue: 'ambience', time: now.time, region: now.region, played: true });
  }

  function drawing(rows) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 12 12'); svg.setAttribute('width', '24'); svg.setAttribute('height', '24'); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map(run => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join(''));
    svg.append(path);
    return svg;
  }
  // The same pixel drawings as the speaker in the rest of the game.
  const icons = {
    on: drawing(['............', '....##...#..', '...###....#.', '..####.#..#.', '######..#..#', '######..#..#', '######..#..#', '######..#..#', '..####.#..#.', '...###....#.', '....##...#..', '............']),
    off: drawing(['............', '....##......', '...###......', '..####......', '######.#..#.', '######..##..', '######..##..', '######.#..#.', '..####......', '...###......', '....##......', '............']),
  };

  const button = document.createElement('button');
  button.type = 'button'; button.className = 'sound'; button.dataset.sayLabel = '소리'; button.setAttribute('aria-label', say('소리'));
  function paint() {
    button.setAttribute('aria-pressed', String(soundOn()));
    button.replaceChildren(icons[soundOn() ? 'on' : 'off'].cloneNode(true));
  }
  listen(button, 'click', () => {
    setExploreSound(!soundOn());
    if (soundOn() && context?.state === 'running') tap(context, effects);
  });
  // 소리 설정을 바꾸면 준비 중인 지도에도 반영한다.
  listen(mixChanges, 'explore', () => {
    paint();
    wake();
    update();
  });
  paint();
  document.querySelector('.bar nav')?.append(button);

  for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) listen(window, type, wake, true);
  // Map buttons tick like the rest of the game, once the sounds have arrived.
  listen(window, 'click', event => {
    if (event.target.closest?.('button:not(:disabled), .button') && event.target.closest('button') !== button && outlet && soundOn() && context.state === 'running') tap(context, effects);
  }, true);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) context?.suspend();
    else if (soundOn()) { context?.resume(); prepare(); }
    update();
  });
  listen(calm, 'change', update);
  listen(window, 'storage', () => { paint(); prepare(); update(); });
  const watch = new MutationObserver(update);
  const loading = new MutationObserver(() => { prepare(); update(); });
  loading.observe(document.body, { attributes: true, attributeFilter: ['data-boot'] });
  for (const [id, attributes] of [['scene', ['data-mode', 'data-region', 'data-water', 'data-sky']], ['light', ['data-time']]]) {
    const target = document.getElementById(id);
    if (target) watch.observe(target, { attributes: true, attributeFilter: attributes });
  }

  const close = () => {
    watch.disconnect();
    loading.disconnect();
    clearInterval(timer);
    clearTimeout(connecting);
    playing?.scene.stop();
    outlet?.disconnect();
    effects?.disconnect();
    button.remove();
    context = outlet = effects = playing = connecting = undefined;
  };
  signal?.addEventListener('abort', close, { once: true });
  return close;
}
