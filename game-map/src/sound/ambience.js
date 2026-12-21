// 정본: [소리와 진동](../../../design/UI-CANON.md#소리와-진동)
// Sound on the game map. It reads what the map shows from the page (open or not, time of day, region)
// and leaves the map code alone. The sounds themselves arrive with the first tap.
import { mixChanges, soundLevel } from '../../../game-mode/src/audio/mix.js';

const setting = 'lq-sound';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const times = { 아침: 'dawn', 한낮: 'day', 노을: 'dusk', 밤: 'night' };
let context, outlet, effects, underMusic = false, synth, ready, playing, timer, connecting, silent = false;
mixChanges.addEventListener('change', () => effects?.gain.setTargetAtTime(soundLevel('sfx'), context.currentTime, .05));

const soundOn = () => {
  try { return localStorage.getItem(setting) !== 'off'; } catch { return true; }
};
const told = detail => window.dispatchEvent(new CustomEvent('lq:cue', { detail }));

// 전투를 켠 지도는 전투의 소리만 낸다(battle/index.js).
let battle = new URLSearchParams(location.search).has('battle');
addEventListener('lq:mode-sound', ({ detail: { next, seconds } }) => {
  battle = next;
  if (outlet) {
    const now = context.currentTime, gain = outlet.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(battle ? 0 : underMusic ? .2 : 1, now + seconds);
  }
  if (!battle) wake();
  else setTimeout(update, seconds * 1000);
});

function load() {
  return synth ??= import('./ambience-synth.js').then(module => ready = module);
}

function wake(event) {
  if (battle || !soundOn()) return;
  const boot = document.body.hasAttribute('data-boot');
  if (boot && (event?.type !== 'click' || !event.target.closest?.('[data-entry]'))) return;
  if (!context) {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    // Leave the native output closed while the camera comes down.
    silent = boot && 'setSinkId' in Audio.prototype;
    context = new Audio(silent ? { sinkId: { type: 'none' }, sampleRate: 48000 } : { latencyHint: 'interactive' });
    effects = context.createGain(); effects.gain.value = soundLevel('sfx'); effects.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  prepare();
}

function prepare() {
  if (!context || battle || document.body.hasAttribute('data-boot') || !soundOn() || document.hidden) return;
  if (outlet) { update(); return; }
  connecting ??= load().then(() => new Promise(resolve => setTimeout(resolve, 0))).then(async () => {
    if (silent) {
      await context.setSinkId('');
      silent = false;
    }
    outlet = context.createGain();
    outlet.gain.value = battle ? 0 : underMusic ? .2 : 1;
    outlet.connect(effects);
    update();
  }).catch(() => {}).finally(() => { connecting = undefined; });
}

/** What the map shows now: a renderer is open, the light it draws, and the region. */
function shown() {
  const label = document.getElementById('light')?.getAttribute('aria-label') ?? '';
  return {
    open: Boolean(document.getElementById('scene')?.dataset.mode),
    time: times[label.match(/지금은 (\S+) 풍경/)?.[1]],
    region: document.querySelector('.stage-title select')?.value ?? new URLSearchParams(location.search).get('region') ?? 'gyeongan',
  };
}

// 음악 플레이어가 곡을 트는 동안 배경 소리를 14dB 낮춘다(게임 효과음도 같다, game-mode/src/audio/index.js).
addEventListener('lq:music-playing', ({ detail }) => { underMusic = detail; outlet?.gain.setTargetAtTime(battle ? 0 : detail ? .2 : 1, context.currentTime, .15); });

function update() {
  const now = shown(), wanted = !battle && !document.body.hasAttribute('data-boot') && soundOn() && outlet && !calm.matches && !document.hidden && now.open && now.time;
  const id = wanted ? now.time + ' ' + now.region : '';
  if ((playing?.id ?? '') === id) return;
  playing?.scene.stop();
  clearInterval(timer);
  playing = undefined;
  if (!id) return;
  const scene = ready.ambience(context, outlet, now);
  playing = { id, scene };
  scene.schedule(context.currentTime + 3);
  timer = setInterval(() => scene.schedule(context.currentTime + 3), 1000);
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
button.type = 'button'; button.className = 'sound'; button.setAttribute('aria-label', '소리');
function paint() {
  button.setAttribute('aria-pressed', String(soundOn()));
  button.replaceChildren(icons[soundOn() ? 'on' : 'off'].cloneNode(true));
}
button.addEventListener('click', () => {
  const on = !soundOn();
  try { localStorage.setItem(setting, on ? 'on' : 'off'); } catch {}
  paint();
  if (on) {
    wake();
    if (context) load().then(module => { if (soundOn() && context.state === 'running') module.tap(context, effects); });
  } else {
    context?.suspend();
    update();
  }
});
paint();
document.querySelector('.bar nav')?.append(button);

for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(type, wake, true);
// Map buttons tick like the rest of the game, once the sounds have arrived.
window.addEventListener('click', event => {
  if (event.target.closest?.('button:not(:disabled), .button') && event.target.closest('button') !== button && outlet && soundOn() && context.state === 'running') ready.tap(context, effects);
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) context?.suspend();
  else if (soundOn() && !battle) { context?.resume(); prepare(); }
  update();
});
calm.addEventListener('change', update);
window.addEventListener('storage', () => { paint(); prepare(); update(); });
const watch = new MutationObserver(update);
new MutationObserver(prepare).observe(document.body, { attributes: true, attributeFilter: ['data-boot'] });
if (soundOn()) addEventListener('load', () => load().catch(() => {}), { once: true });
for (const [id, attributes] of [['scene', ['data-mode']], ['light', ['aria-label']]]) {
  const target = document.getElementById(id);
  if (target) watch.observe(target, { attributes: true, attributeFilter: attributes });
}
