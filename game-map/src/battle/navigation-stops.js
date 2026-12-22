// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
const gwangju = [['송정동', 'songjeong'], ['태전동', 'taejeon'], ['초월읍', 'chowol'], ['곤지암읍', 'gonjiam']];

export function gwangjuPresets(frame, starts) {
  return gwangju.map(([name, id]) => {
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

export const visitOrder = pins => pins.length ? [...pins.slice(1), pins[0]] : [];

export const handsOff = 3;

export function manualSteering(locked) {
  let touched = -Infinity;
  return {
    get locked() { return locked; },
    startAutomatic() {
      locked = false;
      touched = -Infinity;
    },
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
