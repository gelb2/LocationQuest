import { loadTileAreas } from '../mapped/load-tiles.js';
import { areaNamer } from '../mapped/tile-index.js';
import { destinationLoop, destinationPresets, destinationQuery } from './navigation-stops.js';
import { largeMap, smallMap } from './navigation-maps.js';

export function mountNavigation(field, { index, city, base }, frame, starts, tank, query, contacts) {
  const nav = field.navigation, presets = destinationPresets(city.id, frame, starts);
  const contains = (x, z) => Object.hasOwn(index.tiles, frame.at(x, z));
  const nearest = (x, z) => {
    let least = Infinity, best;
    for (const { name, at } of presets) {
      const gap = Math.hypot(x - at[0], z - at[1]);
      if (gap < least) { least = gap; best = name; }
    }
    return best;
  };
  let named, loop;
  const name = (x, z) => named?.(x, z) || nearest(x, z);
  function set(stops) { loop = undefined; nav.set(stops); }
  const address = destinationQuery(query.get('to'), frame, contains, name);
  loadTileAreas(base).then(areas => {
    if (!areas) return;
    named = areaNamer(areas, frame);
    for (const stop of address) stop.name = name(...stop.at);
  });
  if (address.length) set(address);
  else if (city.id === 'seoul' && !document.body.hasAttribute('data-battle-lab')) {
    loop = destinationLoop(presets, tank.position.x, tank.position.z);
    nav.set([loop()]);
    nav.onArrival = () => { if (loop) nav.stops.push(loop()); };
  }
  const mini = smallMap(field, frame, contacts), large = largeMap(nav, mini.button, name, contains, set, contacts);
  nav.showMap();
  const label = document.getElementById('battle-destination');
  let shown, tenth, destination;
  return {
    presets, set,
    draw(now) {
      mini.draw(now); large.draw(now);
      const stop = nav.stops[0], km = Math.round(nav.remaining / 100);
      if (stop?.name === destination && km === tenth) return;
      destination = stop?.name; tenth = km;
      const text = stop ? destination + ' ' + (km / 10).toFixed(1) + 'km' : '';
      if (text !== shown) label.textContent = shown = text;
    },
    dispose() { large.dispose(); mini.dispose(); },
  };
}
