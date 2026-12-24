import { Color } from 'three';
import { mix, sunLight } from '../lighting.js';
import { sunAt } from '../sun-path.js';

const color = new Color(), other = new Color();
const blend = (a, b, t) => '#' + color.set(a).lerp(other.set(b), t).getHexString();

export function flightLight(clock) {
  const light = sunLight(clock, { above: true });
  const { altitude } = sunAt(clock.day, clock.minute);
  const twilight = Math.min(1, Math.max(0, (10 - altitude) / 14));
  const horizon = blend('#f7aa6a', '#e68557', twilight);
  light.sky = {
    ...light.sky, flight: 1, horizon, color: '#739ddd', ground: '#777f9a', intensity: 1.22, reflect: .4,
    gradient: [blend('#315f9e', '#163770', twilight), '#95a5c6', horizon, '#4e4962'],
  };
  light.cloud = blend('#eed6bf', '#d19483', twilight);
  light.fog = blend('#98a7be', '#ad939d', twilight);
  light.sun.intensity *= .76;
  light.exposure = 1.07;
  // Its sky is its own, so the map draws the sky it mirrors again when the flight begins and when it ends.
  light.key = 'flight:' + light.key;
  return light;
}

/** The light on the way down from the flight: the flight's at 0, that of the map or the battle it lands in at 1. It keeps the flight's mirrored sky until the camera is handed over. */
export function landingLight(flight, landed, part) {
  return { ...mix(flight, { ...landed, sky: { flight: 0, horizon: landed.fog, ...landed.sky } }, part), key: flight.key };
}
