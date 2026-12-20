const seoul = [
  ['을지로 3가', 37.5663, 126.9910], ['홍대·대흥', 37.5572, 126.9245],
  ['신림동', 37.4842, 126.9297], ['한강공원', 37.5284, 126.9329],
];
const gwangju = [['송정동', 'songjeong'], ['태전동', 'taejeon'], ['초월읍', 'chowol'], ['곤지암읍', 'gonjiam']];

export function destinationPresets(city, frame, starts) {
  return city === 'seoul' ? seoul.map(([name, lat, lon]) => ({ name, at: frame.point(lon, lat) })) : gwangju.map(([name, id]) => {
    const [x, z] = frame.shift(id);
    return { name, at: [x + starts[id].at[0], z + starts[id].at[1]] };
  });
}

export function destinationQuery(value, frame, exists, name) {
  if (!value) return [];
  const stops = [];
  for (const pair of value.split(';')) {
    const parts = pair.split(',');
    if (parts.length !== 2 || parts.some(part => !part.trim())) continue;
    const [lat, lon] = parts.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const at = frame.point(lon, lat);
    if (exists(...at)) stops.push({ at, name: name(...at) });
  }
  return stops;
}

export function destinationLoop(presets, x, z) {
  const cycle = [presets[0], presets[1], presets[3], presets[2]];
  let i = 0;
  for (let k = 1; k < cycle.length; k++) {
    if (Math.hypot(cycle[k].at[0] - x, cycle[k].at[1] - z) < Math.hypot(cycle[i].at[0] - x, cycle[i].at[1] - z)) i = k;
  }
  return () => { const stop = cycle[i]; i = (i + 1) % cycle.length; return stop; };
}

export const visitOrder = pins => pins.length ? [...pins.slice(1), pins[0]] : [];

export const handsOff = 3;

export function manualSteering(locked) {
  let touched = -Infinity;
  return {
    get locked() { return locked; },
    lock(on, clock) {
      if (locked === on) return;
      locked = on;
      if (!on) touched = clock;
    },
    active(clock, hand) {
      if (hand) touched = clock;
      return locked || clock - touched < handsOff;
    },
  };
}
