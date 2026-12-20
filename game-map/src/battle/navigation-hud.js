import { dongTracker, loadDongs, nextDong } from './navigation-dongs.js';
import { locationLabel } from './navigation-label.js';
import { destinationLoop, destinationPresets, destinationQuery } from './navigation-stops.js';
import { largeMap, smallMap } from './navigation-maps.js';
import { mapPlaces, mapRoads } from './navigation-map-places.js';

export function mountNavigation(field, { index, city, base }, frame, starts, tank, query, contacts) {
  const nav = field.navigation, presets = destinationPresets(city.id, frame, starts);
  const contains = (x, z) => Object.hasOwn(index.tiles, frame.at(x, z));
  const controller = new AbortController(), { position } = tank;
  let areas, track, here = 0, goal, there = 0, loop;
  const name = (x, z) => areas?.name(areas.at(x, z)) ?? '';
  const nameStops = stops => { if (areas) for (const stop of stops) stop.name ||= name(...stop.at); };
  function set(stops) { loop = undefined; nameStops(stops); nav.set(stops); }
  const address = destinationQuery(query.get('to'), frame, contains, name);
  if (address.length) set(address);
  else if (city.id === 'seoul' && !document.body.hasAttribute('data-battle-lab')) {
    loop = destinationLoop(presets, tank.position.x, tank.position.z);
    nav.set([loop()]);
    nav.onArrival = () => { if (loop) nav.stops.push(loop()); };
  }
  const mini = smallMap(field, frame, contacts);
  const large = largeMap(nav, mini.button, name, contains, set, contacts, mapPlaces(city, frame, nav.grid), presets);
  mini.button.addEventListener('click', () => {
    mapRoads(base, nav.grid, controller.signal).then(data => {
      if (!controller.signal.aborted) large.roads(data);
    }).catch(() => {});
  }, { once: true });
  nav.showMap();
  const show = locationLabel(document.getElementById('battle-destination'));
  loadDongs(base, nav.grid, controller.signal).then(value => {
    if (!value || controller.signal.aborted) return;
    areas = value;
    nameStops(nav.stops);
    track = dongTracker(areas);
    large.dongs(areas.labels);
  });
  return {
    presets, set,
    draw(now) {
      if (track) {
        const current = track(position.x, position.z, now);
        if (current !== here) { here = current; large.current(here, areas.name(here)); }
        const stop = nav.stops[0];
        if (stop !== goal) { goal = stop; there = goal ? areas.at(...goal.at) : 0; }
        const next = nextDong(here, there, nav.paths.length > 0);
        show(areas.name(here), areas.name(next), next ? Math.round(nav.remaining / 100) : -1);
      }
      mini.draw(now); large.draw(now);
    },
    dispose() { controller.abort(); large.dispose(); mini.dispose(); },
  };
}
