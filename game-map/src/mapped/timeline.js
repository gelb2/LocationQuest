// 정본: [타임랩스](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
// 지도 아래의 회중시계와 하루의 타임랩스: 꼭지(흐르게 하기/멈춤), 시각과 때, 돌리는 다이얼, 속도. 시계만 여기서 맡고 빛은 지도가 만든다(sun-path.js, lighting.js).
/*! The running of the clock and the speeds follow timeofday.js of lqm-viewer (https://lqm.magpielabs.co.kr/) by fifteenmania, Magpie Labs, changed for this map.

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
import { say } from '../shared/copy/index.js';
import { ownIcon } from '../shared/icons.js';
import { boxOf } from '../../../game-mode/src/landscape.js';
import { dialGrip, hourTurn, minuteTurn, sunSpan } from './clock-dial.js';
import { movableClock } from './clock-place.js';
import './timeline.css';

/** 1초에 흐르는 분과 단추에 적는 말. */
export const speeds = [[1, '1분/초'], [10, '10분/초'], [60, '1시간/초'], [240, '4시간/초']];
const kept = 'lq-time-speed';
const mapLayout = {
  positionKey: 'lq-clock-position',
  blockers: '#go-home, .stage-title, .tools, .modes, .trail-panel, #course-now',
  watched: '.trail-panel',
  attributes: ['data-boot', 'data-places-open', 'data-course-open'],
};
const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }, hours = { PageUp: 60, PageDown: -60 };
const icons = { play: ownIcon('resume'), pause: ownIcon('pause') };
const ticks = Array.from({ length: 12 }, (_, hour) => `<path d="M60 10v${hour % 3 ? 3 : 6}" transform="rotate(${hour * 30} 60 60)"/>`).join('');

/** 시계를 `home` 에 단다. 시각({ day, minute })을 옮기거나 흐를 때마다 `change` 가 받는다.
 * 전투에서는 스페이스가 주포이고, 손가락으로 하는 전투에서는 작은 시계로 접는다(battle.css). */
export function mountTimeline(home, { battle, clock: first, change, storageKey = kept, layout = mapLayout, spaceToPlay = !battle }) {
  let clock = first, playing = false, last, ticket, written = -1, dayDrawn, halfDrawn, speed = 1;
  try { speed = Math.max(0, speeds.findIndex(([minutes]) => String(minutes) === (localStorage.getItem(storageKey) ?? '10'))); } catch { /* 저장소를 못 쓰면 10분/초로 시작한다 */ }
  const watch = document.createElement('div');
  watch.id = 'timeline'; watch.hidden = true; watch.setAttribute('role', 'group');
  watch.innerHTML = `<button type="button" class="time-play"></button>
    <div class="time-dial" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="1439">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="time-rim" cx="60" cy="60" r="54"/><circle class="time-sun" cx="60" cy="60" r="54" pathLength="720"/>${ticks}<circle class="time-hub" cx="60" cy="60" r="29"/></svg>
      <i class="time-hour"></i><i class="time-minute"></i>
      <div class="time-now"><span></span><small></small></div>
    </div>
    <button type="button" class="time-speed"></button>
    <button type="button" class="time-key" aria-expanded="false"></button>`;
  const at = selector => watch.querySelector(selector), play = at('.time-play'), dial = at('.time-dial'), pace = at('.time-speed'), key = at('.time-key');
  const digits = at('.time-now span'), part = at('.time-now small'), sun = at('.time-sun'), hourHand = at('.time-hour'), minuteHand = at('.time-minute');
  const grip = dialGrip(), { dataset } = document.body;
  const folds = () => battle && (dataset.input === 'touch' || dataset.device === 'phone');
  function setMode(on) {
    battle = on;
    watch.toggleAttribute('data-battle', on);
    speech();
    mover.later();
  }
  home.append(watch);
  // 접힌 시계(.time-key)와 편 시계의 꼭지(.time-play)를 끌어 옮긴다. 아래 누르기보다 먼저 들어야 끌고 난 누름을 막는다.
  const mover = movableClock(watch, [key, play], layout);

  function draw() {
    const { day, minute: now } = clock, minute = Math.floor(now + 1e-6);
    hourHand.style.transform = `rotate(${hourTurn(now)}deg)`;
    minuteHand.style.transform = `rotate(${minuteTurn(now)}deg)`;
    if (dayDrawn !== day || halfDrawn !== now < 720) {
      const { rise, set } = sunAt(day, 720), [from, length] = sunSpan(now, rise, set);
      if (dayDrawn !== day) dial.setAttribute('aria-description', say('해 뜨는 시각 {RISE} · 해 지는 시각 {SET}', { RISE: clockText(rise), SET: clockText(set) }));
      dayDrawn = day; halfDrawn = now < 720;
      sun.setAttribute('stroke-dasharray', `${length} 720`);
      sun.setAttribute('transform', `rotate(${from / 2 - 90} 60 60)`);
    }
    if (minute === written) return;
    written = minute;
    digits.textContent = clockText(minute);
    part.textContent = say(partOfDay(clock));
    const read = digits.textContent + ' ' + part.textContent;
    dial.setAttribute('aria-valuenow', minute); dial.setAttribute('aria-valuetext', read);
    key.setAttribute('aria-label', say('시각') + ' ' + read);
  }
  function move(next) { clock = next; draw(); change(clock); }
  const turn = minutes => move(clockAfter(clock, minutes));
  const flow = [{}, {}];
  let beat = 0;
  function frame(time) {
    ticket = undefined;
    if (!playing) return;
    // 돌리는 동안에는 흐르던 시간이 기다린다. 시각 객체 둘을 번갈아 쓴다.
    if (last !== undefined && !grip.held) move(clockAfter(clock, Math.min(.25, (time - last) / 1000) * speeds[speed][0], flow[beat ^= 1]));
    last = time;
    ticket = requestAnimationFrame(frame);
  }
  function run(on) {
    playing = on; last = undefined;
    if (ticket !== undefined) cancelAnimationFrame(ticket);
    ticket = on ? requestAnimationFrame(frame) : undefined;
    play.innerHTML = on ? icons.pause : icons.play;
    watch.dataset.playing = String(on);
    nameKeys();
  }
  function nameKeys() {
    play.setAttribute('aria-label', say(playing ? '멈춤' : '시간 흐르게 하기'));
    pace.textContent = say(speeds[speed][1]);
    pace.setAttribute('aria-label', say('시간이 흐르는 속도') + ' ' + pace.textContent);
  }
  function speech() {
    watch.setAttribute('aria-label', say('지도의 시각')); dial.setAttribute('aria-label', say('시각'));
    dayDrawn = undefined; written = -1;
    nameKeys(); draw();
  }
  function open(on) {
    watch.toggleAttribute('data-open', on);
    document.body.toggleAttribute('data-clock-open', on);
    key.setAttribute('aria-expanded', String(on));
    mover.settle();
  }

  play.addEventListener('click', () => run(!playing));
  pace.addEventListener('click', () => { speed = (speed + 1) % speeds.length; nameKeys(); try { localStorage.setItem(storageKey, speeds[speed][0]); } catch { /* 기억하지 못해도 속도는 바뀐다 */ } });
  key.addEventListener('click', event => { open(true); if (!event.detail) dial.focus({ preventScroll: true }); });
  // 전투에서 누른 단추에 초점이 남으면 다음 스페이스가 주포 대신 그 단추를 누른다.
  watch.addEventListener('click', event => { if (battle && event.detail) document.activeElement?.blur?.(); });

  const spot = { x: 0, y: 0, radius: 1 };
  function place(event) {
    const box = boxOf(dial);
    spot.radius = box.width / 2; spot.x = event.clientX - box.left - spot.radius; spot.y = event.clientY - box.top - spot.radius;
  }
  dial.addEventListener('pointerdown', event => {
    if (event.button) return;
    event.preventDefault();
    place(event);
    if (!grip.take(event.pointerId, spot.x, spot.y, spot.radius)) return;
    dial.setPointerCapture(event.pointerId);
    if (!battle) dial.focus({ preventScroll: true });
  });
  dial.addEventListener('pointermove', event => {
    if (!grip.holds(event.pointerId)) return;
    place(event);
    const minutes = grip.move(spot.x, spot.y, spot.radius);
    if (minutes) turn(minutes);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) dial.addEventListener(type, event => {
    if (!grip.holds(event.pointerId)) return;
    const tapped = grip.drop();
    last = undefined;
    if (type === 'pointerup' && tapped && folds()) open(false);
  });
  let rolled = 0;
  watch.addEventListener('wheel', event => {
    event.preventDefault(); event.stopPropagation();
    if (event.ctrlKey) return;
    rolled -= event.deltaY * (event.deltaMode ? 33 : 1) / 10; // 휠 한 칸(100px, 세 줄)이 10분이다.
    const minutes = Math.trunc(rolled);
    rolled -= minutes;
    if (minutes) turn(minutes);
  }, { passive: false });
  watch.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { code } = event;
    if (code === 'Escape' && folds() && watch.hasAttribute('data-open')) { open(false); key.focus({ preventScroll: true }); }
    else if (event.target !== dial) return;
    else if (steps[code]) turn(steps[code] * (event.shiftKey ? 10 : 1));
    else if (hours[code]) turn(hours[code]);
    else if (code === 'Home' || code === 'End') move({ day: clock.day, minute: code === 'Home' ? 0 : 1439 });
    else return;
    event.preventDefault(); event.stopPropagation();
  });
  // 시계를 다루는 손은 지도와 포에 닿지 않는다.
  for (const type of ['pointerdown', 'dblclick', 'contextmenu', 'touchstart']) watch.addEventListener(type, event => event.stopPropagation(), { passive: true });

  // 지도를 눌렀다 떼면 접는다. 지도를 끄는 조준과 스틱·조작 단추는 편 채로 쓴다.
  const life = new AbortController(), { signal } = life;
  const outside = { id: undefined, x: 0, y: 0 };
  addEventListener('pointerdown', event => {
    if (!folds() || grip.held || mover.dragging || !watch.hasAttribute('data-open')) return;
    outside.id = event.target.closest?.('#timeline, #touch-ui, button, a') ? undefined : event.pointerId;
    outside.x = event.clientX; outside.y = event.clientY;
  }, { capture: true, passive: true, signal });
  addEventListener('pointerup', event => {
    if (event.pointerId !== outside.id) return;
    outside.id = undefined;
    if (!grip.held && !mover.dragging && Math.hypot(event.clientX - outside.x, event.clientY - outside.y) < 8) open(false);
  }, { capture: true, passive: true, signal });
  addEventListener('keydown', event => {
    const { target } = event;
    if (!spaceToPlay || document.body.hasAttribute('data-boot') || event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || watch.hidden) return;
    // 글을 쓰는 칸과 Tab 으로 고른 단추는 제 스페이스를 쓴다.
    if (target.isContentEditable || target.matches?.('textarea, select, input:not([type=range]), :is(button, a, summary):focus-visible')) return;
    event.preventDefault();
    if (!event.repeat) run(!playing);
  }, { signal });
  addEventListener('lq:language', speech, { signal });
  setMode(battle); run(false);

  return {
    /** 다른 곳(2D 지도의 빛 단추)에서 시각을 옮겼다. */
    set(next) { clock = next; draw(); },
    setMode,
    close() { life.abort(); run(false); mover.close(); watch.remove(); },
    show(on) { watch.hidden = !on; if (!on) run(false); else mover.later(); },
  };
}
