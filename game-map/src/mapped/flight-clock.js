// 정본: [해의 길](../../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
import { clockFor, clockNow, readDay, readMinute } from '../sun-path.js';
import { dayTimes } from './day-time.js';

export const flightClock = Object.freeze({ day: 225, minute: 1150 });

export function openingLight(address, today) {
  const minute = readMinute(address.get('clock')), day = readDay(address.get('date')), light = address.get('light');
  if (minute !== undefined) return { clock: { day: day ?? (today ?? clockNow()).day, minute } };
  if (Object.hasOwn(dayTimes, light)) return { clock: clockFor(light, day ?? (today ?? clockNow()).day), named: light };
  return { clock: { day: day ?? flightClock.day, minute: flightClock.minute } };
}
