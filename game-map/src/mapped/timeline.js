// 정본: [타임랩스](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
// A clock at the foot of the 3D map and a time-lapse through the day: play and pause, the time and the part of the day, a line over
// the 24 hours that is brighter while the sun is up, and the speed. Only the clock is kept here; the light of it is the map's (sun-path.js, lighting.js).
/*! The bar follows timeofday.js of lqm-viewer (https://lqm.magpielabs.co.kr/) by fifteenmania, Magpie Labs, changed for this map.

MIT License

Copyright (c) 2026 fifteenmania

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { clockAfter, clockText, partOfDay, sunAt } from '../sun-path.js';
import { say } from '../battle/copy/index.js';
import './timeline.css';
import { boxOf } from '../../../game-mode/src/landscape.js';

/** Minutes of the day in a second, and what the key says. */
export const speeds = [[1, '1분/초'], [10, '10분/초'], [60, '1시간/초'], [240, '4시간/초']];
const kept = 'lq-time-speed';
const share = minute => (minute / 14.4).toFixed(3) + '%';
const icon = path => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
const icons = { play: icon('M3 1.8v8.4L10 6z'), pause: icon('M3 2h2v8H3zM7 2h2v8H7z') };

/** Mounts the bar in `home`. `change` hears the clock ({ day, minute }) each time it is moved or runs on.
 * In the battle the space bar stays with the main gun, and on a phone the bar folds into a key that shows the time. */
export function mountTimeline(home, { battle, clock: first, change }) {
  let clock = first, playing = false, last, ticket, written = -1, dayDrawn, speed = 1;
  try { speed = Math.max(0, speeds.findIndex(([minutes]) => String(minutes) === (localStorage.getItem(kept) ?? '10'))); } catch { /* 저장소를 못 쓰면 10분/초로 시작한다 */ }
  // 지도는 한국어로, 전투는 고른 언어로 적는다.
  const word = (text, values) => battle ? say(text, values) : text.replace(/\{([A-Z]+)\}/g, (_, key) => values[key]);
  const bar = document.createElement('div');
  bar.id = 'timeline'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '지도의 시각');
  bar.innerHTML = `<button type="button" class="time-play"></button>
    <button type="button" class="time-now" aria-expanded="false"><span></span><small></small></button>
    <div class="time-line"><i></i><i></i><div class="time-hours">${[0, 6, 12, 18, 24].map(hour => `<span>${String(hour).padStart(2, '0')}</span>`).join('')}</div>
      <input type="range" min="0" max="1439" step="1" aria-label="시각"><b></b></div>
    <button type="button" class="time-speed"></button>`;
  const at = selector => bar.querySelector(selector), play = at('.time-play'), now = at('.time-now'), [digits, part] = now.children;
  const line = at('.time-line'), daylight = line.children[1], slider = at('input'), knob = at('b'), pace = at('.time-speed');
  [...at('.time-hours').children].forEach((label, index) => { label.style.left = index * 25 + '%'; });
  function setMode(on) {
    battle = on;
    bar.toggleAttribute('data-battle', on);
    slider.tabIndex = on ? -1 : 0;
    speech();
  }
  home.append(bar);

  function draw() {
    knob.style.left = share(clock.minute);
    if (dayDrawn !== clock.day) {
      dayDrawn = clock.day;
      const { rise, set } = sunAt(clock.day, 720);
      daylight.style.left = share(rise); daylight.style.width = share(set - rise);
      line.title = word('해 뜨는 시각 {RISE} · 해 지는 시각 {SET}', { RISE: clockText(rise), SET: clockText(set) });
    }
    const minute = Math.floor(clock.minute + 1e-6);
    if (minute === written) return;
    written = minute;
    digits.textContent = clockText(minute);
    part.textContent = word(partOfDay(clock));
    slider.value = minute;
    slider.setAttribute('aria-valuetext', digits.textContent + ' ' + part.textContent);
  }
  function move(next) { clock = next; draw(); change(clock); }
  function frame(time) {
    ticket = undefined;
    if (!playing) return;
    if (last !== undefined) move(clockAfter(clock, Math.min(.25, (time - last) / 1000) * speeds[speed][0]));
    last = time;
    ticket = requestAnimationFrame(frame);
  }
  function run(on) {
    playing = on; last = undefined;
    if (ticket !== undefined) cancelAnimationFrame(ticket);
    ticket = on ? requestAnimationFrame(frame) : undefined;
    play.innerHTML = on ? icons.pause : icons.play;
    bar.dataset.playing = String(on);
    nameKeys();
  }
  function nameKeys() {
    play.title = word(playing ? '멈춤' : '시간 흐르게 하기'); play.setAttribute('aria-label', play.title);
    pace.textContent = word(speeds[speed][1]); pace.title = word('시간이 흐르는 속도');
    pace.setAttribute('aria-label', pace.title + ' ' + pace.textContent);
  }
  function speech() {
    bar.setAttribute('aria-label', word('지도의 시각')); slider.setAttribute('aria-label', word('시각'));
    dayDrawn = undefined; written = -1;
    nameKeys(); draw();
  }

  play.addEventListener('click', () => run(!playing));
  pace.addEventListener('click', () => { speed = (speed + 1) % speeds.length; nameKeys(); try { localStorage.setItem(kept, speeds[speed][0]); } catch { /* 기억하지 못해도 속도는 바뀐다 */ } });
  // Only the folded key of a phone in the battle opens and closes; elsewhere it is the clock's face (timeline.css).
  now.addEventListener('click', () => { now.setAttribute('aria-expanded', String(bar.toggleAttribute('data-open'))); });
  slider.addEventListener('input', () => move({ ...clock, minute: Number(slider.value) }));
  const scrub = event => { const box = boxOf(line); move({ ...clock, minute: Math.min(1439, Math.max(0, Math.round((event.clientX - box.left) / box.width * 1440))) }); };
  line.addEventListener('pointerdown', event => { line.setPointerCapture(event.pointerId); event.preventDefault(); if (!battle) slider.focus({ preventScroll: true }); scrub(event); });
  line.addEventListener('pointermove', event => { if (line.hasPointerCapture(event.pointerId)) scrub(event); });
  // The map and the guns hear nothing of a hand on the bar.
  for (const type of ['pointerdown', 'wheel', 'dblclick', 'contextmenu', 'touchstart']) bar.addEventListener(type, event => event.stopPropagation(), { passive: true });
  addEventListener('keydown', event => {
    const { target } = event;
    if (battle || document.body.hasAttribute('data-boot') || event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || bar.hidden) return;
    // A field being written in and a key reached with Tab keep their own space bar.
    if (target.isContentEditable || target.matches?.('textarea, select, input:not([type=range]), :is(button, a, summary):focus-visible')) return;
    event.preventDefault();
    if (!event.repeat) run(!playing);
  });
  addEventListener('lq:language', speech);
  setMode(battle); run(false);

  return {
    /** The clock moved elsewhere: by the light button of the 2D map. */
    set(next) { clock = next; draw(); },
    setMode,
    show(on) { bar.hidden = !on; if (!on) run(false); },
  };
}
