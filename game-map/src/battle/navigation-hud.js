import { argosPlans, nextPlan, withFinal } from './argos-plans.js';
import { argosLaps, argosRun } from './argos-run.js';
import { dongTracker, loadDongs, nextDong } from './navigation-dongs.js';
import { locationLabel } from './navigation-label.js';
import { gwangjuPresets, destinationQuery } from './navigation-stops.js';
import { largeMap, smallMap } from './navigation-maps.js';
import { mapPlaces, mapRoads } from './navigation-map-places.js';

export function mountNavigation(field, { index, city, base }, frame, starts, tank, query, contacts) {
  const nav = field.navigation, argos = city.id === 'seoul' ? argosPlans(frame) : null;
  const presets = argos?.candidates ?? gwangjuPresets(frame, starts);
  const contains = (x, z) => Object.hasOwn(index.tiles, frame.at(x, z));
  const controller = new AbortController(), { position } = tank;
  let areas, track, here = 0, goal, there = 0, activePlan;
  const name = (x, z) => areas?.name(areas.at(x, z)) ?? '';
  const nameStops = stops => { if (areas) for (const stop of stops) stop.name ||= name(...stop.at); };
  function set(stops, plan) {
    activePlan = plan;
    const order = argos ? withFinal(stops, argos.final) : stops;
    nameStops(order); nav.set(order);
  }
  const follow = plan => set(plan.stops, plan.id);
  const address = destinationQuery(query.get('to'), frame, contains, name);
  if (argos) {
    const emit = (type, detail) => window.dispatchEvent(new CustomEvent('lq:argos-' + type, { detail }));
    let storage;
    try { storage = localStorage; } catch {}
    const run = argosRun(presets, storage, emit);
    const laps = argosLaps(run, argos.final, () => {
      const plan = nextPlan(argos.plans, run.progress.visits, activePlan);
      activePlan = plan.id;
      return plan.stops;
    }, emit, nav.set);
    nav.onArrival = laps.arrived;
    nav.hasScanned = run.scanned;
    nav.onReplan = deviation => emit('route', { deviation });
    let waterAt = -Infinity;
    nav.onStep = (stop, reached, stopped) => {
      run.update(position.x, position.z, field.clock * 1000, stop, reached, stopped);
      if (field.clock < waterAt) return;
      waterAt = field.clock + .12;
      const deck = field.deckAt(position.x, position.z, position.y + .3);
      const bridge = deck?.lasting ? deck.bridge.deck?.name ?? deck.bridge.strip?.name : undefined;
      run.water(!deck && field.ford.wet && field.hanAt(position.x, position.z), bridge);
    };
    window.addEventListener('lq:argos-reboot', () => laps.reboot(nav.stops[0]), { signal: controller.signal });
    if (address.length) {
      set(address.map(stop => presets.find(place => Math.hypot(place.at[0] - stop.at[0], place.at[1] - stop.at[1]) < 15) ?? stop));
    } else if (!document.body.hasAttribute('data-battle-lab')) follow(argos.plans[1]);
  } else if (address.length) set(address);

  const mini = smallMap(field, frame, contacts, argos?.final);
  const large = largeMap(nav, mini.button, name, contains, set, contacts, mapPlaces(city, frame, nav.grid), presets, argos);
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
    get plans() { return argos?.plans; },
    get activePlan() { return activePlan; },
    follow, open: () => mini.button.click(),
    draw(now) {
      if (track) {
        const current = track(position.x, position.z, now);
        if (current !== here) { here = current; large.current(here, areas.name(here)); }
        const stop = nav.stops[0];
        if (stop !== goal) { goal = stop; there = goal ? areas.at(...goal.at) : 0; }
        const next = nextDong(here, there, nav.paths.length > 0);
        const target = argos ? stop?.name || areas.name(there) : areas.name(next);
        show(areas.name(here), target ?? '', target ? Math.round(nav.remaining / 100) : -1, argos && !stop?.final ? argos.final.name : '');
      }
      mini.draw(now); large.draw(now);
    },
    dispose() {
      controller.abort();
      nav.onArrival = nav.onStep = nav.onReplan = nav.hasScanned = undefined;
      large.dispose(); mini.dispose();
    },
  };
}
