import profiles from './lighting-profile.json' with { type:'json' };
import { dayTimeOf, sceneDirection, sunAt } from './sun-path.js';

export { profiles };

/** Light of the surveyed region at one time of day. The sun stands up and to the left of a camera that looks along [x, z].
 * Seen from above, the whole map has a higher sun and lighter shadows. */
export function regionLight(time, { along: [x, z] = [-.67, -.74], shift = 0, raise = 0, above = false } = {}) {
  const profile = profiles.region[time], own = above ? profile.above : {};
  const sun = { ...profile.sun, ...own.sun }, height = (sun.height + raise) * Math.PI / 180;
  sun.turn = Math.atan2(z, x) - (sun.side + shift) * Math.PI / 180;
  sun.position = [Math.cos(sun.turn) * Math.cos(height), Math.sin(height), Math.sin(sun.turn) * Math.cos(height)];
  return { ...profile, ...(own.exposure && { exposure: own.exposure }), sun, sky: { ...profile.sky, ...own.sky } };
}

export function projectShadow(x,z,height,[sunX,sunY,sunZ]){
  return [x-height*sunX/sunY,z-height*sunZ/sunY];
}

export function pixelFace(color,dot,dusk){
  const hex=Number.parseInt(color.slice(1),16);
  const direct=Math.max(0,dot);
  const scale=(dusk?.85:.76)+direct*(dusk?.33:.47);
  const warmth=dusk?[10,3,-2]:[6,4,0];
  return '#'+[16,8,0].map((bits,index)=>{
    const value=Math.round(((hex>>bits)&255)*scale+warmth[index]*direct);
    return Math.min(255,Math.max(0,value)).toString(16).padStart(2,'0');
  }).join('');
}

/** Mixes two light profiles: numbers and #rrggbb colours by `t`, anything else from the nearer one. */
function mix(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (typeof a === 'string' && typeof b === 'string' && /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b)) {
    const x = Number.parseInt(a.slice(1), 16), y = Number.parseInt(b.slice(1), 16);
    return '#' + [16, 8, 0].map(bits => Math.round(((x >> bits) & 255) + (((y >> bits) & 255) - ((x >> bits) & 255)) * t).toString(16).padStart(2, '0')).join('');
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.map((value, index) => mix(value, b[index], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.fromEntries(Object.keys(a).map(key => [key, key in b ? mix(a[key], b[key], t) : a[key]]));
  return t < .5 ? a : b;
}
const smooth = (low, high, value) => { const t = Math.min(1, Math.max(0, (value - low) / (high - low))); return t * t * (3 - 2 * t); };
// At night the light is the moon's, standing still in the south-south-east.
const moon = { azimuth: 150, altitude: 38 };

/** Light of the map at a minute of a day over Seoul. The sun stands where it stands in the sky, the same for every camera.
 * The four times of day are the colours at the sun's height: night up to 6° below the horizon, dawn or dusk near it, day from 22° up.
 * Shadows never fall from lower than 10°, so a setting sun does not throw them across the whole map. */
export function sunLight(clock, { above = false } = {}) {
  const { altitude, azimuth, morning } = sunAt(clock.day, clock.minute);
  const preset = name => { const profile = profiles.region[name], own = profile.above; return above ? { ...profile, ...(own.exposure && { exposure: own.exposure }), sun: { ...profile.sun, ...own.sun }, sky: { ...profile.sky, ...own.sky } } : profile; };
  const low = morning ? 'dawn' : 'dusk', mark = morning ? 6 : 4;
  const profile = altitude < mark ? mix(preset('night'), preset(low), smooth(-6, mark, altitude)) : mix(preset(low), preset('day'), smooth(mark, 22, altitude));
  const night = 1 - smooth(-6, 0, altitude);
  const [sx, sy, sz] = sceneDirection(azimuth, Math.max(10, altitude)), [mx, my, mz] = sceneDirection(moon.azimuth, moon.altitude);
  const position = [sx + (mx - sx) * night, sy + (my - sy) * night, sz + (mz - sz) * night], length = Math.hypot(...position);
  const sun = { ...profile.sun, position: position.map(value => value / length) };
  sun.height = Math.asin(sun.position[1]) * 180 / Math.PI;
  sun.turn = Math.atan2(sun.position[2], sun.position[0]);
  const name = dayTimeOf(clock);
  // Polished surfaces mirror a sky drawn for each 2° of sun height; between those the light is mixed but the mirrored sky is kept.
  // Shade under trees and buildings keeps the sky's light: by day the shadow takes 62% of the sun, near the horizon 75%, under the moon 50%.
  const shadow = altitude < -6 ? .5 : altitude < mark ? .5 + .25 * smooth(-6, mark, altitude) : .75 - .13 * smooth(mark, 22, altitude);
  return { ...profile, sun, shadow, lamps: name === 'dusk' || name === 'night', name, clock, key: `${above ? 'above' : 'eye'}:${morning ? 'am' : 'pm'}:${Math.round(altitude / 2)}` };
}
