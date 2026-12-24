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
  return { ...profile, waterDusk: Number(time === 'dusk'), ...namedLamps(time), full: Number(time === 'day'), ...(own.exposure && { exposure: own.exposure }), sun, sky: { ...profile.sky, ...own.sky } };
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

/** Where the sun or the moon stands in the sky. A light named without a clock has one direction for both. */
export const seenSun = ({ sun }) => sun.seen ?? sun.position;

/** Mixes two light profiles: numbers and #rrggbb colours by `t`, anything else from the nearer one. */
export function mix(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a * (1 - t) + b * t;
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

/** How far the lamps and the lit windows are up (0 to 1) and how far their light reaches over the ground. They come up as the evening sun
 * falls from 9° to 6° and go out as the morning light grows between 4° below the horizon and the horizon. */
export function lampLight(altitude, morning) {
  const glow = 1 - (morning ? smooth(-4, 0, altitude) : smooth(6, 9, altitude));
  return { glow, pools: glow * (1 - .69 * smooth(-6, 2, altitude)) };
}

/** The same for a light named without a clock. */
export const namedLamps = name => name === 'night' ? { glow: 1, pools: 1 } : name === 'dusk' ? { glow: 1, pools: .31 } : { glow: 0, pools: 0 };

/** How far the signs, the print and the glass of a tile are lit: the lamps, or a share of them by day where the sun does not reach the shot. */
export const indoors = ({ glow, lit = 1 }, share = .55) => Math.max(glow, share * (1 - smooth(.375, .5, lit)));

/** How much of the sun's or the moon's light is there: the sun's ends at 4° below the horizon and the moon's begins. */
const lightLeft = altitude => altitude < -4 ? smooth(-4, -5.5, altitude) : smooth(-4, -2, altitude);
/** That light's colour: it fades to black. */
const faded = (color, altitude) => mix('#000000', color, lightLeft(altitude));
const luminance = hex => {
  const code = Number.parseInt(hex.slice(1), 16);
  return [.2126, .7152, .0722].reduce((sum, share, i) => {
    const value = ((code >> (16 - i * 8)) & 255) / 255;
    return sum + share * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  }, 0);
};
/** Brightness of level ground half in the sun and half in shade, where shade keeps half of the direct light, through the lens. */
function groundLight({ sky, sun, exposure }, altitude) {
  const rise = Math.sin((altitude < -4 ? moon.altitude : Math.max(10, altitude)) * Math.PI / 180);
  return (luminance(sky.color) * sky.intensity + luminance(faded(sun.color, altitude)) * sun.intensity * rise * .75) * exposure;
}
const twilight = { from: 2, to: -4 }, ends = {};
/** What the sky adds while neither the sun nor the moon lights the ground: just enough that the ground goes one way, from its brightness with
 * the sun at 2° to that of the night. A dusk brighter than the night falls by itself and is only held at the night's brightness. */
function twilightSky(profile, altitude, kind, mixed) {
  if (altitude >= twilight.from) return 0;
  const { start, night } = ends[kind] ??= { start: groundLight(mixed(twilight.from), twilight.from), night: groundLight(mixed(-90), -90) };
  const target = start < night ? start + (night - start) * smooth(twilight.from, twilight.to, altitude) : night;
  return Math.max(0, target - groundLight(profile, altitude)) / (luminance(profile.sky.color) * profile.exposure);
}

/** Light of the map at a minute of a day over Seoul. The sun stands where it stands in the sky, the same for every camera.
 * The four times of day are the colours at the sun's height: night up to 6° below the horizon, dawn or dusk near it, day from 22° up.
 * Shadows never fall from lower than 10°, so a setting sun does not throw them across the whole map. */
export function sunLight(clock, { above = false } = {}) {
  const { altitude, azimuth, morning } = sunAt(clock.day, clock.minute);
  const preset = name => { const profile = profiles.region[name], own = profile.above; return above ? { ...profile, ...(own.exposure && { exposure: own.exposure }), sun: { ...profile.sun, ...own.sun }, sky: { ...profile.sky, ...own.sky } } : profile; };
  const low = morning ? 'dawn' : 'dusk', mark = morning ? 6 : 4;
  const mixed = height => height < mark ? mix(preset('night'), preset(low), smooth(-6, mark, height)) : mix(preset(low), preset('day'), smooth(mark, 22, height));
  const profile = mixed(altitude);
  // The last light goes down to nothing at 4° below the horizon, and the moon's comes up from there: no shadow swings across the sky from one to the other.
  const position = altitude < -4 ? sceneDirection(moon.azimuth, moon.altitude) : sceneDirection(azimuth, Math.max(10, altitude));
  // The sky, the haze and the river show the sun where it is, down to the horizon.
  const seen = altitude < -4 ? position : sceneDirection(azimuth, altitude);
  const sun = { ...profile.sun, position, seen, color: faded(profile.sun.color, altitude) };
  sun.height = Math.asin(sun.position[1]) * 180 / Math.PI;
  sun.turn = Math.atan2(sun.position[2], sun.position[0]);
  const name = dayTimeOf(clock), sky = { ...profile.sky, intensity: profile.sky.intensity + twilightSky(profile, altitude, (above ? 'above:' : 'eye:') + low, mixed) };
  // Polished surfaces mirror a sky drawn again for each half degree of the sun's height and 2° of its bearing (world-real/lighting.js).
  // Shade under trees and buildings keeps the sky's light: by day the shadow takes 62% of the sun; a low sun throws long shadows over nearly everything, so near the horizon and under the moon 50%.
  const shadow = altitude < mark ? .5 : .5 + .12 * smooth(mark, 22, altitude);
  // The river's evening goes by the sun's height alone. The names change at 8° and -3°, where it is still strong.
  const waterDusk = morning ? 0 : smooth(-6, 0, altitude) * (1 - smooth(7, 16, altitude));
  const duskBalance = !morning ? smooth(-3, 0, altitude) * (1 - smooth(5, 8, altitude)) : 0;
  return { ...profile, sun, sky, shadow, waterDusk, duskBalance, lamps: name === 'dusk' || name === 'night', ...lampLight(altitude, morning), full: morning ? smooth(16, 20, altitude) : smooth(6, 10, altitude), name, clock, key: `${above ? 'above' : 'eye'}:${altitude < -6 ? 'moon' : Math.round(altitude * 2) + ':' + Math.round(azimuth / 2)}` };
}

export function balanceMapDusk(profile) {
  const weight = profile.duskBalance;
  if (!weight) return;
  profile.sun.color = mix(profile.sun.color, '#ffe7cd', .38 * weight);
  profile.sky.intensity += .18 * weight;
}
