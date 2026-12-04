/** Times of day the map can show, with the name on the button that switches to each. */
export const dayTimes = { dawn: '아침', day: '한낮', dusk: '노을', night: '밤' };
export const isDark = time => time === 'dusk' || time === 'night';

/** The time of day over Gwangju, from how high the sun stands. */
export function dayTimeNow(date = new Date()) {
  const radians = Math.PI / 180, latitude = 37.41 * radians;
  const day = (date - Date.UTC(date.getUTCFullYear(), 0)) / 864e5;
  const tilt = -23.44 * radians * Math.cos(2 * Math.PI * (day + 10) / 365.25);
  const hour = ((day % 1) * 24 + 127.26 / 15 + 24) % 24 - 12;
  const height = Math.asin(Math.sin(latitude) * Math.sin(tilt) + Math.cos(latitude) * Math.cos(tilt) * Math.cos(hour * 15 * radians)) / radians;
  return height < -3 ? 'night' : hour < 0 && height < 18 ? 'dawn' : hour > 0 && height < 8 ? 'dusk' : 'day';
}
