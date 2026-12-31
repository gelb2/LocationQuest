import { cityFor } from '../mapped/city.js';
import { withClock } from '../mapped/flight-clock.js';
import { modeHistory } from '../mapped/mode-history.js';
import { acrossAddress } from '../mapped/opening/across.js';
import { regionFor } from '../mapped/regions.js';
import { goHome, openCity, standaloneMode } from '../shared/entry-pass.js';
import { buttonStep } from '../world-real/camera/explore-zoom.js';

function addressAcross(map, city, clock, pin) {
  const { renderer } = map.view(), at = renderer?.wide && renderer.looking(), id = at && renderer.cityAt(at);
  if (!id || id === city.id) return;
  const center = map.coords(at), [latitude, longitude] = center;
  const there = cityFor(new URLSearchParams({ city: id })), region = regionFor(null, { latitude, longitude }, there.regions);
  return acrossAddress(withClock(location.search, clock), id, region.id, center, renderer.selectedPin(), pin);
}

export function exploreNavigation({ map, explore, city, day, chrome, trail, homeKey, rename, close, signal }) {
  const visits = modeHistory(() => Boolean(map.loading), params => {
    const next = params.get('view');
    if (next === '2d' || next === '3d') return map.choose(next);
  }, console.error, explore.rested);
  const listen = (target, type, callback) => target.addEventListener(type, callback, { signal });
  listen(window, 'lq:language', rename);
  if (chrome) {
    trail.querySelector('.place-close').hidden = false;
    homeKey.hidden = standaloneMode() === 'explore';
    if (!homeKey.hidden) listen(homeKey, 'click', () => { close(); void goHome(); });
    listen(window, 'popstate', () => visits.visit(new URLSearchParams(location.search)));
    listen(trail, 'click', event => {
      const link = event.target.closest('.cities a');
      if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!map.loading) openCity(link.href);
    });
  }
  listen(document, 'click', event => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    const next = button.dataset.mode;
    const across = next === '3d' && !map.loading && addressAcross(map, city, day.now, explore.nearPin());
    if (across) openCity(across);
    else void map.choose(next);
  });
  const controls = {
    'zoom-in': view => view.zoom(buttonStep), 'zoom-out': view => view.zoom(1 / buttonStep),
    reset: view => view.reset(), 'close-view': view => view.detailView(),
  };
  for (const [id, press] of Object.entries(controls)) {
    listen(document.getElementById(id), 'click', () => { if (map.renderer) press(map.renderer); });
  }
  return visits;
}
