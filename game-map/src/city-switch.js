// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// The keys under the map title that open the map of the other city; the current city's key stays pressed.
// How the two cities join on one map is decided later, so each key opens its own map. The map code is left alone.
// Seoul has no course yet: its panel hides the course link and says so.

export const cities = [
  { id: 'gwangju', name: '광주시', query: { city: 'gwangju', view: '3d' } },
  { id: 'seoul', name: '서울시', query: { city: 'seoul', view: '3d' } },
];

/** The city the address names. An unknown or missing `city` is Gwangju, as every map address made before Seoul;
 * without `city`, a region of Seoul (`seoulRegions`) opens Seoul. */
export function cityOf(search, seoulRegions = []) {
  const address = new URLSearchParams(search), asked = address.get('city');
  if (!asked && seoulRegions.includes(address.get('region'))) return cities[1];
  return cities.find(city => city.id === asked) ?? cities[0];
}

export const cityAddress = (city, base = '/game-map/') => base + 'index.html?' + new URLSearchParams(city.query);

/** Puts the keys under the map title and, on a map of Seoul, the line that it has no course yet. */
export function showCities(page, here, base) {
  const keys = page.createElement('nav');
  page.documentElement.dataset.city = here.id;
  keys.className = 'cities';
  keys.setAttribute('aria-label', '도시 지도');
  for (const city of cities) {
    const key = page.createElement('a');
    key.href = cityAddress(city, base);
    key.textContent = city.name;
    if (city === here) key.setAttribute('aria-current', 'page');
    keys.append(key);
  }
  page.querySelector('.stage-title')?.append(keys);
  if (here.id !== 'seoul') return;
  const note = page.createElement('p');
  note.className = 'city-empty';
  note.textContent = '서울시에는 아직 코스가 없습니다.';
  page.getElementById('walk-status')?.after(note);
}

if (typeof document !== 'undefined') showCities(document, cityOf(location.search), import.meta.env.BASE_URL);
