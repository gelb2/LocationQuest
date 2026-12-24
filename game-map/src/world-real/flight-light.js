// 정본: [해의 길](../../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
import { Color } from 'three';
import { mix, seenSun, sunLight } from '../lighting.js';
import { sunAt } from '../sun-path.js';

const color = new Color(), other = new Color();
const blend = (a, b, t) => '#' + color.set(a).lerp(other.set(b), t).getHexString();
const smooth = (low, high, value) => { const t = Math.min(1, Math.max(0, (value - low) / (high - low))); return t * t * (3 - 2 * t); };

/** The flight's own evening while the sun is between 2° below and 6° above the horizon. By day and by night it flies through the light of the map seen from above. */
export function flightLight(clock) {
  const map = sunLight(clock, { above: true });
  const { altitude } = sunAt(clock.day, clock.minute);
  const twilight = Math.min(1, Math.max(0, (10 - altitude) / 14));
  const horizon = blend('#f7aa6a', '#e68557', twilight);
  // `lift` is the light the far ground gives off of itself in the evening; by night it would stand brighter than the tiles before it.
  // The map's sky meets the ground in the colour of its haze.
  const plain = { ...map, sky: { ...map.sky, flight: 1, lift: 0, horizon: map.fog } };
  const evening = {
    ...map,
    sky: {
      ...map.sky, flight: 1, lift: 1, horizon, color: '#739ddd', ground: '#777f9a', intensity: 1.22, reflect: .4,
      gradient: [blend('#315f9e', '#163770', twilight), '#95a5c6', horizon, '#4e4962'],
    },
    cloud: blend('#eed6bf', '#d19483', twilight),
    fog: blend('#98a7be', '#ad939d', twilight),
    sun: { ...map.sun, seen: map.sun.position, intensity: map.sun.intensity * .76 },
    exposure: 1.07,
  };
  // Its sky is its own, so the map draws the sky it mirrors again when the flight begins and when it ends.
  return { ...mix(plain, evening, smooth(-6, -2, altitude) * (1 - smooth(6, 18, altitude))), key: 'flight:' + map.key };
}

/** The light on the way down from the flight: the flight's at 0, that of the map or the battle it lands in at 1. It keeps the flight's mirrored sky until the camera is handed over. */
export function landingLight(flight, landed, part) {
  return { ...mix(flight, { ...landed, sun: { ...landed.sun, seen: seenSun(landed) }, sky: { flight: 0, lift: 0, horizon: landed.fog, ...landed.sky } }, part), key: flight.key };
}
