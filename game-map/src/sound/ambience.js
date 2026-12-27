// 정본: [소리와 진동](../../../design/UI-CANON.md#소리와-진동)
// Sound on the game map. It reads what the map shows from the page (open or not, time of day, region)
// and leaves the map code alone. The first tap unlocks playback.
import { deviceChanges, gameAudioContext, reviveAudio, watchAudioClock } from '../../../game-mode/src/audio/context.js';
import { exploreSound as soundOn, mixChanges, setExploreSound, soundLevel } from '../../../game-mode/src/audio/mix.js';
import { ambience, prepareAmbience, tap } from './ambience-synth.js';
import { say } from '../shared/copy/index.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let context, outlet, effects, playing, timer, connecting;
mixChanges.addEventListener('change', () => effects?.gain.setTargetAtTime(soundLevel('sfx'), context.currentTime, .05));

const told = detail => window.dispatchEvent(new CustomEvent('lq:cue', { detail }));

// 전투를 켠 지도는 전투의 소리만 낸다(battle/index.js).
let battle = new URLSearchParams(location.search).has('battle');
addEventListener('lq:mode-sound', ({ detail: { next, seconds } }) => {
  battle = next;
  if (outlet) {
    const now = context.currentTime, gain = outlet.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(battle ? 0 : 1, now + seconds);
  }
  if (!battle) wake();
  else setTimeout(update, seconds * 1000);
});

// 투입하는 로딩 화면에는 그 화면의 소리만 낸다. 투입하지 못하면 탐색의 소리로 돌아온다.
addEventListener('lq:opening', ({ detail }) => { outlet?.gain.setTargetAtTime(detail.on || battle ? 0 : 1, context.currentTime, .05); });

function wake(event) {
  if (battle || !soundOn()) return;
  const boot = document.body.hasAttribute('data-boot');
  if (boot && (event?.type !== 'click' || !event.target.closest?.('[data-entry]'))) return;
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
deviceChanges.addEventListener('replaced', () => {
  if (!context) return;
  playing?.scene.stop();
  clearInterval(timer);
  clearTimeout(connecting);
  playing = connecting = outlet = undefined;
  if (open()) prepare();
});

function prepare() {
  if (!context || battle || document.body.hasAttribute('data-boot') || !soundOn() || document.hidden) return;
  if (outlet) { update(); return; }
  // 누른 화면을 먼저 그리고 연결한다.
  connecting ??= setTimeout(() => {
    connecting = undefined;
    outlet = context.createGain();
    outlet.gain.value = battle ? 0 : 1;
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
  };
}

function update() {
  const now = shown(), wanted = !battle && !document.body.hasAttribute('data-boot') && soundOn() && outlet && !calm.matches && !document.hidden && now.open && now.time;
  const id = wanted ? now.time + ' ' + now.region : '';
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
button.addEventListener('click', () => {
  setExploreSound(!soundOn());
  if (soundOn() && context?.state === 'running') tap(context, effects);
});
// 탐색 소리만 켜고 끈다. 공유 장치를 멈추면 전투의 소리까지 끊긴다.
mixChanges.addEventListener('explore', () => {
  paint();
  wake();
  update();
});
paint();
document.querySelector('.bar nav')?.append(button);

for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(type, wake, true);
// Map buttons tick like the rest of the game, once the sounds have arrived.
window.addEventListener('click', event => {
  if (!battle && event.target.closest?.('button:not(:disabled), .button') && event.target.closest('button') !== button && outlet && soundOn() && context.state === 'running') tap(context, effects);
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) context?.suspend();
  else if (soundOn() && !battle) { context?.resume(); prepare(); }
  update();
});
calm.addEventListener('change', update);
window.addEventListener('storage', () => { paint(); prepare(); update(); });
const watch = new MutationObserver(update);
// 첫 화면이 걷히면 소리를 잇고, 첫 화면으로 돌아오면 멈춘다. 지도는 닫지 않으므로 여기서 멈추지 않으면 메뉴에서도 이어진다.
new MutationObserver(() => { prepare(); update(); }).observe(document.body, { attributes: true, attributeFilter: ['data-boot'] });
// 바람의 표본은 처음 누르기 전에 만들어 둔다.
addEventListener('load', () => setTimeout(prepareAmbience), { once: true });
for (const [id, attributes] of [['scene', ['data-mode', 'data-region']], ['light', ['data-time']]]) {
  const target = document.getElementById(id);
  if (target) watch.observe(target, { attributes: true, attributeFilter: attributes });
}
