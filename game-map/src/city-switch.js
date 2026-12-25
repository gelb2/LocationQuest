// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// The keys under the map title that open the map of the other city; the current city's key stays pressed.
// The pressed key follows the city the map opens: `city=`, else the city whose region `region` names.
// How the two cities join on one map is decided later, so each key opens its own map. The map code is left alone.
// Seoul has no mission course: its panel hides the course link and says so. Its sightseeing courses are in explore/courses.

import { cities as config, cityFor } from './mapped/city.js';
import { placeName, say, written } from './shared/copy/index.js';

/** Each city in the order of its key, named as geodata/cities.json names it, with the address that opens it in 3D. */
export const cities = Object.entries(config.cities).map(([id, { title }]) => ({ id, name: title, query: { city: id, view: '3d' } }));

/** The city the map opens for this address, as the map itself decides it (mapped/city.js). */
export const cityOf = search => cities.find(city => city.id === cityFor(new URLSearchParams(search)).id);

export const cityAddress = (city, base = '/game-map/') => base + 'index.html?' + new URLSearchParams(city.query);

/** Puts the keys under the map title and, on a map of Seoul, the line that it has no mission course. */
export function showCities(page, here, base) {
  const keys = page.createElement('nav');
  page.documentElement.dataset.city = here.id;
  keys.className = 'cities';
  keys.dataset.sayLabel = '도시 지도';
  keys.setAttribute('aria-label', say('도시 지도'));
  for (const city of cities) {
    const key = page.createElement('a');
    key.href = cityAddress(city, base);
    written(key, at => { at.textContent = placeName(city.name); });
    if (city === here) key.setAttribute('aria-current', 'page');
    keys.append(key);
  }
  // The city comes first; the keys of its region lists (mapped/explorer.js) stay under it.
  const title = page.querySelector('body[data-explore] .area-picker') ?? page.querySelector('.stage-title');
  title?.insertBefore(keys, title.querySelector?.('.region-views') ?? null);
  // The top bar's 지도 is this page: it opens the city on screen.
  const map = page.querySelector('.bar nav a[aria-current=page]');
  if (map) map.href = cityAddress(here, base);
  if (here.id !== 'seoul' || page.body.hasAttribute('data-explore')) return;
  const note = page.createElement('p');
  note.className = 'city-empty';
  note.dataset.say = '서울시에는 미션 코스가 없습니다.';
  note.textContent = say(note.dataset.say);
  page.getElementById('walk-status')?.after(note);
}

/** The header of the paused site (src/shared/service.ts on the web): the two cities and 내 코스, as every other page has it. */
export function showService(page, here, base, next) {
  if (!next.service) return;
  page.documentElement.dataset.service = '';
  if (next.href) page.documentElement.dataset.course = '';
  const nav = page.querySelector('.bar nav');
  if (!nav) return;
  const link = (href, text, current) => {
    const item = page.createElement('a');
    item.href = href;
    written(item, at => { at.textContent = placeName(text); });
    if (current) item.setAttribute('aria-current', 'page');
    return item;
  };
  // The sound key (sound/ambience.js) stays at the end.
  nav.replaceChildren(...cities.map(city => link(cityAddress(city, base), city.name, city === here)), link('/account', '내 코스'), ...nav.querySelectorAll('.sound'));
}

if (typeof document !== 'undefined') {
  const here = cityOf(document.getElementById('boot') ? '?city=seoul' : location.search), base = import.meta.env.BASE_URL;
  // The explorer moves the same city links into its place panel.
  showCities(document, here, base);
  // The same answer the panel's course link reads (mapped/next-step.js); without a game server the page stays as it is.
  const run = new URLSearchParams(location.search).get('run');
  fetch('/api/me/next' + (run ? '?run=' + encodeURIComponent(run) : ''), { signal: AbortSignal.timeout(2500) })
    .then(answer => answer.ok ? answer.json() : {}).then(next => showService(document, here, base, next), () => undefined);
}
