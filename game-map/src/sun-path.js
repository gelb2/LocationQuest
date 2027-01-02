// 정본: [광원과 효과](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
/** The sun over the open city (Seoul unless `skyOver` says otherwise) by the minute: where it stands on a day of the year at a minute of Korean standard time.
 * Declination and equation of time are the NOAA (Spencer 1971) series; a minute of clock moves the sun about a quarter degree. */
const radians = Math.PI / 180;
export const seoul = { latitude: 37.551, longitude: 126.988 };
/** 도시마다 해를 보는 자리. */
export const skies = { seoul, gwangju: { latitude: 37.41, longitude: 127.26 } };
let here = seoul;
/** 여는 도시의 하늘을 고른다. 시계와 빛을 만들기 전에 부른다. 모르는 도시는 서울이다. */
export function skyOver(city) { here = skies[city] ?? seoul; }

/** `day` counts from 1 on 1 January; `minute` from midnight KST (0–1439). Degrees: azimuth clockwise from north, altitude above the horizon. */
export function sunAt(day, minute, { latitude, longitude } = here) {
  const g = 2 * Math.PI * (day - 1) / 365, lat = latitude * radians;
  const tilt = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const lag = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  // KST runs on the 135° meridian, so noon over Seoul comes about half an hour after 12:00.
  const noon = 720 + 4 * (135 - longitude) - lag, hour = (minute - noon) / 4 * radians;
  const altitude = Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hour));
  const azimuth = Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(lat) - Math.tan(tilt) * Math.cos(lat)) + Math.PI;
  const half = Math.acos(Math.min(1, Math.max(-1, (Math.sin(-.83 * radians) - Math.sin(lat) * Math.sin(tilt)) / (Math.cos(lat) * Math.cos(tilt))))) / radians * 4;
  return { azimuth: azimuth / radians, altitude: altitude / radians, noon, rise: noon - half, set: noon + half, morning: minute < noon };
}

/** A direction in the scene (x east, y up, z south) for an azimuth and altitude in degrees. */
export function sceneDirection(azimuth, altitude) {
  const a = azimuth * radians, h = altitude * radians;
  return [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
}

/** The four names the map's light button and captions use, from how high the sun stands: the same lines as the earlier clock. */
export function dayTimeOf({ day, minute }) {
  const { altitude, morning } = sunAt(day, minute);
  return altitude < -3 ? 'night' : morning && altitude < 18 ? 'dawn' : !morning && altitude < 8 ? 'dusk' : 'day';
}

/** The minute that shows a named light on a day: the morning sun 6° up, 13:51, the evening sun 4° up, 21:00. */
export function clockFor(name, day) {
  if (name === 'day') return { day, minute: 13 * 60 + 51 };
  if (name === 'night') return { day, minute: 21 * 60 };
  const { noon } = sunAt(day, 720), height = name === 'dawn' ? 6 : 4, side = name === 'dawn' ? -1 : 1;
  let minute = noon;
  while (Math.abs(minute - noon) < 720 && sunAt(day, minute).altitude > height) minute += side;
  return { day, minute: Math.round(minute) };
}

/** The clock `minutes` later. Past midnight the day after begins, and after the last day of the year its first. `out` takes the answer. */
export function clockAfter({ day, minute }, minutes, out = {}) {
  const at = minute + minutes, days = Math.floor(at / 1440);
  out.day = ((day - 1 + days) % 365 + 365) % 365 + 1; out.minute = at - days * 1440;
  return out;
}

/** The part of the day as one says it: by sunrise, the two hours either side of the highest sun, and sunset. */
export function partOfDay(clock) {
  const { altitude, noon, rise, set } = sunAt(clock.day, clock.minute), { minute } = clock;
  if (altitude < -6) return minute >= 240 && minute < noon ? '새벽' : '밤';
  if (minute < rise) return '새벽';
  if (minute > set - 40) return '저녁';
  return minute < noon - 120 ? '아침' : minute < noon + 120 ? '낮' : '오후';
}

/** `06:05` for a minute of the day. */
export const clockText = minute => { const whole = Math.floor(minute + 1e-6) % 1440; return [Math.floor(whole / 60), whole % 60].map(part => String(part).padStart(2, '0')).join(':'); };

/** Day of the year and minute in Korean time now. */
export function clockNow(date = new Date()) {
  const korea = new Date(date.getTime() + 9 * 36e5);
  const day = Math.floor((korea - Date.UTC(korea.getUTCFullYear(), 0, 1)) / 864e5) + 1;
  return { day, minute: korea.getUTCHours() * 60 + korea.getUTCMinutes() };
}

/** `13:51` or `1351` as a minute of the day; `12-13` as a day of the year. Anything else gives undefined. */
export function readMinute(text) {
  const found = /^(\d{1,2}):?(\d{2})$/.exec(text ?? '');
  return found && +found[1] < 24 && +found[2] < 60 ? +found[1] * 60 + +found[2] : undefined;
}
export function readDay(text) {
  const found = /^(\d{1,2})-(\d{1,2})$/.exec(text ?? '');
  if (!found || +found[1] < 1 || +found[1] > 12) return undefined;
  return Math.floor((Date.UTC(2026, +found[1] - 1, +found[2]) - Date.UTC(2026, 0, 1)) / 864e5) + 1;
}
