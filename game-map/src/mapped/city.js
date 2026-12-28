// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import cities from '../../geodata/cities.json' with { type: 'json' };
import gwangju from '../../geodata/regions.json' with { type: 'json' };
import seoul from '../../geodata/cities/seoul/regions.json' with { type: 'json' };
import seoulDistricts from '../../geodata/cities/seoul/zone-names.json' with { type: 'json' };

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

/** 그 도시 말고 지도가 있는 도시들. 2D 지도가 이어 그린다. */
export const citiesBeside = id => Object.keys(regionLists).filter(key => key !== id).map(key => ({ id: key, ...cities.cities[key], regions: regionLists[key] }));

/** The two ways Seoul's regions are listed: its well-known places in the order of the region list, and its 25 districts (zone-names.json) by name.
 * A city without districts has one list, named nothing. */
export function regionViews({ id, regions }) {
  if (id !== 'seoul') return [{ id: 'all', regions }];
  const district = region => Object.hasOwn(seoulDistricts, region.id);
  return [{ id: 'places', title: '주요 관광지', regions: regions.filter(region => !district(region)) },
    { id: 'districts', title: '구 단위', regions: regions.filter(district).sort((a, b) => a.title.localeCompare(b.title, 'ko')) }];
}

export { cities };
