// 정본: [타임랩스 시작 시각](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
import { clockFor, clockNow, readDay, readMinute } from '../sun-path.js';
import { dayTimes } from './day-time.js';

export const flightClock = Object.freeze({ day: 225, minute: 1150 });

export function openingLight(address, today) {
  const minute = readMinute(address.get('clock')), day = readDay(address.get('date')), light = address.get('light');
  if (minute !== undefined) return { clock: { day: day ?? (today ?? clockNow()).day, minute } };
  if (Object.hasOwn(dayTimes, light)) return { clock: clockFor(light, day ?? (today ?? clockNow()).day), named: light };
  return { clock: { day: day ?? flightClock.day, minute: flightClock.minute } };
}
