import { billboards } from '../ads/register-3d.js';
import { pageLifetime } from '../shared/page-entry.js';
import { flightClock } from './flight-clock.js';
import { cityFor } from './city.js';
import { mapShelf } from './map-shelf.js';
import { regionFiles } from './region-files.js';
import { mapOpening } from './opening/index.js';
import { makeMappedWorld } from '../world-real/map.js';

export async function homeFlight(boot) {
  const city = cityFor(new URLSearchParams({ city: 'seoul' }));
  const base = import.meta.env.BASE_URL + city.path, shelf = mapShelf(), files = regionFiles(base, shelf);
  const map = mapOpening({
    host: document.getElementById('scene'), files, onBoot: () => true,
    page: {
      region: () => 'yongsan', sun: () => flightClock, modules: () => ({ makeMappedWorld }),
      needsTiles: () => '서울 지도 조각 목록을 열지 못했습니다.',
      make(module, mount, { data, signal, index, opened }) {
        return module.makeMappedWorld(mount, data, undefined, signal, flightClock, undefined, {
          index, region: opened, base, city, flyover: true, shelf, received: amount => boot.phase('tiles', amount),
        }, { billboards });
      },
      prepare: (scene, { signal }) => scene.prepareFlightEntry(boot.phase).then(() => signal.throwIfAborted()),
      flying: scene => boot.ready(scene),
      failed: (_next, failure, error) => { console.error(error); boot.failed(failure); },
      handOver: () => {},
    },
  });
  const lifetime = pageLifetime(() => map.leave(), () => shelf.clear?.());
  await map.choose('3d');
  return lifetime.close;
}
