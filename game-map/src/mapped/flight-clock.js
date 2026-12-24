// 정본: [타임랩스 시작 시각](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
import { clockFor, clockNow, readDay, readMinute } from '../sun-path.js';
import { dayTimes } from './day-time.js';

export const flightClock = Object.freeze({ day: 225, minute: 1150 });

/** The address with the time of day the map shows now, for a page that opens again. */
export function withClock(address, { day, minute }) {
  const query = new URLSearchParams(address), date = new Date(Date.UTC(2026, 0, day)), whole = Math.floor(minute);
  query.set('clock', [whole / 60, whole % 60].map(part => String(Math.floor(part)).padStart(2, '0')).join(':'));
  query.set('date', date.getUTCMonth() + 1 + '-' + date.getUTCDate());
  return query;
}

export function openingLight(address, today) {
  const minute = readMinute(address.get('clock')), day = readDay(address.get('date')), light = address.get('light');
  if (minute !== undefined) return { clock: { day: day ?? (today ?? clockNow()).day, minute } };
  if (Object.hasOwn(dayTimes, light)) return { clock: clockFor(light, day ?? (today ?? clockNow()).day), named: light };
  return { clock: { day: day ?? flightClock.day, minute: flightClock.minute } };
}
