import starts from './starts.json' with { type: 'json' };
import seoulRegions from '../../geodata/cities/seoul/regions.json' with { type: 'json' };

const spots = { gyeongan: { at: [-3, -120], yaw: Math.PI }, ...starts };

export function battleStart(frame, { region, city, center }) {
  const at = id => {
    const [dx, dz] = frame.shift(id), { at: [x, z], yaw } = spots[id];
    return { at: [x + dx, z + dz], yaw };
  };
  if (!center || city.id === 'gwangju') return at(city.id === 'gwangju' ? 'gyeongan' : region);
  let best, distance = Infinity;
  for (const { id } of seoulRegions) {
    const spot = at(id), away = Math.hypot(spot.at[0] - center[0], spot.at[1] - center[1]);
    if (away < distance) { best = spot; distance = away; }
  }
  return best;
}
