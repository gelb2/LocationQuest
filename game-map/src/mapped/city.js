// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import cities from '../../geodata/cities.json' with { type: 'json' };
import gwangju from '../../geodata/regions.json' with { type: 'json' };
import seoul from '../../geodata/cities/seoul/regions.json' with { type: 'json' };

/** Each city's course regions, as geodata/cities.json lists their files. */
const regionLists = { gwangju, seoul };

/** The city the address opens: `city=<id>`, else the city one of whose regions `region` names, else the default city.
 * Its files lie under `path` of the map's base, and its regions are its own. */
export function cityFor(configuration) {
  const asked = configuration.get('city'), region = configuration.get('region');
  const id = Object.hasOwn(cities.cities, asked) ? asked
    : Object.keys(regionLists).find(key => regionLists[key].some(item => item.id === region)) ?? cities.default;
  return { id, ...cities.cities[id], regions: regionLists[id] };
}

export { cities };
